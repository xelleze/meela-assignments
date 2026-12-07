// Save queue for one submission. Plain TypeScript so it can be tested without React.

import {
  ApiError,
  type AnswerPatch,
  type Submission,
  type SubmissionPatch,
  type Uuid,
} from "@/lib/api";

export type SaveStatus = "idle" | "pending" | "saving" | "retrying" | "saved" | "offline" | "error";

export interface SaveState {
  status: SaveStatus;
  /** Changes exist that the server has not confirmed yet. */
  unsaved: boolean;
}

export interface Network {
  isOnline: () => boolean;
  /** Dispatches "online" and "offline" events, like `window`. */
  events: EventTarget;
}

export interface AutosaverOptions {
  save: (patch: SubmissionPatch) => Promise<Submission>;
  /** The section the server already holds, so it is only sent when it changes. */
  sectionId: Uuid;
  onChange?: (state: SaveState) => void;
  onSaved?: (submission: Submission) => void;
  retryBaseMs?: number;
  retryMaxMs?: number;
  /** Automatic retries before giving up and waiting for a manual retry. */
  maxRetries?: number;
  network?: Network;
}

/** `flush()` cannot finish while the browser is offline. */
export class OfflineError extends Error {
  constructor() {
    super("You are offline");
    this.name = "OfflineError";
  }
}

/** Unreachable server, timeouts, rate limits and server errors may pass; anything else won't. */
export function isTransient(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500)
  );
}

type Timer = ReturnType<typeof setTimeout>;

/**
 * Holds answer changes until `flush()` (Continue or Back) and sends them with the current
 * section, one request at a time. Each request carries the latest value of every pending
 * answer, so an older change can never overwrite a newer one, and the state only reads as
 * saved once the newest changes are confirmed. Transient failures retry with exponential
 * backoff (or the server's Retry-After); permanent ones wait for a manual retry.
 */
export class Autosaver {
  readonly #options: AutosaverOptions;
  readonly #network: Network;
  readonly #answers = new Map<Uuid, AnswerPatch>();
  #section: Uuid;
  #savedSection: Uuid;
  #sending = false;
  #retry: Timer | undefined;
  #retries = 0;
  #failed = false;
  #everSaved = false;
  #disposed = false;
  #waiters: { resolve: () => void; reject: (error: unknown) => void }[] = [];
  #reported: SaveState;

  constructor(options: AutosaverOptions) {
    this.#options = options;
    this.#network = options.network ?? {
      isOnline: () => navigator.onLine,
      events: window,
    };
    this.#section = this.#savedSection = options.sectionId;
    this.#reported = this.state;
    this.#network.events.addEventListener("online", this.#onNetwork);
    this.#network.events.addEventListener("offline", this.#onNetwork);
  }

  get state(): SaveState {
    const unsaved = this.#answers.size > 0 || this.#section !== this.#savedSection || this.#sending;
    const status: SaveStatus = this.#failed
      ? "error"
      : !this.#network.isOnline()
        ? "offline"
        : this.#retry
          ? "retrying"
          : this.#sending
            ? "saving"
            : unsaved
              ? "pending"
              : this.#everSaved
                ? "saved"
                : "idle";
    return { status, unsaved };
  }

  /**
   * Records an answer without sending it. It goes with the next `flush()`, or with any request
   * that goes out before then (a section change, a retry), which only ever sends newer data.
   */
  change(answer: AnswerPatch) {
    this.#answers.set(answer.question_id, answer);
    this.#emit();
  }

  /** Records the section the user is in, which is where a resumed intake picks up. */
  setSection(sectionId: Uuid) {
    this.#section = sectionId;
    this.#pump();
  }

  /**
   * Sends anything pending now and resolves once the server has confirmed every change.
   * Rejects with the error if saving fails for good, or with `OfflineError` while offline.
   * After a failure this is also the manual retry.
   */
  flush(): Promise<void> {
    if (!this.state.unsaved) return Promise.resolve();
    if (!this.#network.isOnline()) return Promise.reject(new OfflineError());
    if (this.#failed) {
      this.#failed = false;
      this.#retries = 0;
    }
    const done = new Promise<void>((resolve, reject) => this.#waiters.push({ resolve, reject }));
    this.#pump();
    return done;
  }

  /** Stops timers and listeners; anything still pending gets one last attempt. */
  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    clearTimeout(this.#retry);
    this.#network.events.removeEventListener("online", this.#onNetwork);
    this.#network.events.removeEventListener("offline", this.#onNetwork);
    // A request in flight sends the rest when it settles, so the two can't race.
    if (!this.#sending) this.#finalSave();
  }

  #finalSave() {
    const patch = this.#takePatch();
    if (patch) void this.#options.save(patch).catch(() => {});
  }

  #onNetwork = () => {
    if (this.#network.isOnline()) {
      // Back online: try again now rather than waiting out the backoff.
      clearTimeout(this.#retry);
      this.#retry = undefined;
      this.#pump();
    } else {
      this.#reject(new OfflineError());
      this.#emit();
    }
  };

  #takePatch(): SubmissionPatch | null {
    const answers = [...this.#answers.values()];
    const section = this.#section !== this.#savedSection ? this.#section : undefined;
    if (!answers.length && !section) return null;
    this.#answers.clear();
    return {
      ...(answers.length > 0 && { answers }),
      ...(section && { current_section_id: section }),
    };
  }

  #pump() {
    if (this.#disposed) {
      if (!this.#sending) this.#finalSave();
      return;
    }
    const waiting = this.#sending || this.#retry || this.#failed;
    if (waiting || !this.#network.isOnline()) return this.#emit();
    const patch = this.#takePatch();
    if (!patch) {
      for (const waiter of this.#waiters.splice(0)) waiter.resolve();
      return this.#emit();
    }
    this.#sending = true;
    this.#emit();
    this.#options.save(patch).then(
      (submission) => {
        this.#sending = false;
        this.#retries = 0;
        this.#everSaved = true;
        if (patch.current_section_id) this.#savedSection = patch.current_section_id;
        if (!this.#disposed) this.#options.onSaved?.(submission);
        this.#pump();
      },
      (error: unknown) => {
        this.#sending = false;
        // Put the answers back, unless the user has changed them again in the meantime.
        for (const answer of patch.answers ?? []) {
          if (!this.#answers.has(answer.question_id)) this.#answers.set(answer.question_id, answer);
        }
        this.#fail(error);
      },
    );
  }

  #fail(error: unknown) {
    if (this.#disposed) return;
    if (!this.#network.isOnline()) {
      // The "online" event resumes saving.
      this.#reject(new OfflineError());
    } else if (isTransient(error) && this.#retries < (this.#options.maxRetries ?? 4)) {
      const backoff = Math.min(
        this.#options.retryMaxMs ?? 30_000,
        (this.#options.retryBaseMs ?? 500) * 2 ** this.#retries,
      );
      this.#retries += 1;
      this.#retry = setTimeout(
        () => {
          this.#retry = undefined;
          this.#pump();
        },
        Math.max(backoff, error.retryAfter ?? 0),
      );
    } else {
      this.#failed = true;
      this.#reject(error);
    }
    this.#emit();
  }

  #reject(error: unknown) {
    for (const waiter of this.#waiters.splice(0)) waiter.reject(error);
  }

  #emit() {
    if (this.#disposed) return;
    const state = this.state;
    if (state.status === this.#reported.status && state.unsaved === this.#reported.unsaved) return;
    this.#reported = state;
    this.#options.onChange?.(state);
  }
}
