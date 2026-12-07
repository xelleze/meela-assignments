import {
  ApiError,
  type AnswerPatch,
  type Submission,
  type SubmissionPatch,
  type Uuid,
} from "@/lib/api";

export interface SaveState {
  status: "idle" | "saving" | "retrying" | "saved" | "offline" | "error";
  unsaved: boolean;
}

interface AutosaverOptions {
  save: (patch: SubmissionPatch) => Promise<Submission>;
  /** The section the server already holds, so it is only sent when it changes. */
  sectionId: Uuid;
  onChange: (state: SaveState) => void;
  onSaved: (submission: Submission) => void;
}

export class OfflineError extends Error {}

const MAX_RETRIES = 4;

// Unreachable server, timeouts, rate limits and server errors may pass; anything else won't.
const isTransient = (error: unknown): error is ApiError =>
  error instanceof ApiError &&
  (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500);

// One request at a time, each carrying the latest value of every pending answer, so an
// older change can never overwrite a newer one.
export class Autosaver {
  readonly #options: AutosaverOptions;
  readonly #answers = new Map<Uuid, AnswerPatch>();
  #section: Uuid;
  #savedSection: Uuid;
  #sending = false;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #retries = 0;
  #failed = false;
  #everSaved = false;
  #disposed = false;
  #waiters: { resolve: () => void; reject: (error: unknown) => void }[] = [];
  #reported = "";

  constructor(options: AutosaverOptions) {
    this.#options = options;
    this.#section = this.#savedSection = options.sectionId;
    addEventListener("online", this.#onNetwork);
    addEventListener("offline", this.#onNetwork);
  }

  get state(): SaveState {
    const unsaved = this.#answers.size > 0 || this.#section !== this.#savedSection || this.#sending;
    const status = this.#failed
      ? "error"
      : !navigator.onLine
        ? "offline"
        : this.#retry
          ? "retrying"
          : this.#sending
            ? "saving"
            : this.#everSaved && !unsaved
              ? "saved"
              : "idle";
    return { status, unsaved };
  }

  change(answer: AnswerPatch) {
    this.#answers.set(answer.question_id, answer);
    this.#emit();
  }

  setSection(sectionId: Uuid) {
    this.#section = sectionId;
    this.#pump();
  }

  flush(): Promise<void> {
    if (!this.state.unsaved) return Promise.resolve();
    if (!navigator.onLine) return Promise.reject(new OfflineError());
    this.#failed = false;
    const done = new Promise<void>((resolve, reject) => this.#waiters.push({ resolve, reject }));
    this.#pump();
    return done;
  }

  dispose() {
    this.#disposed = true;
    clearTimeout(this.#retry);
    removeEventListener("online", this.#onNetwork);
    removeEventListener("offline", this.#onNetwork);
  }

  #onNetwork = () => {
    if (navigator.onLine) {
      // Back online: try again now rather than waiting out the backoff.
      clearTimeout(this.#retry);
      this.#retry = undefined;
      this.#pump();
    } else {
      this.#reject(new OfflineError());
      this.#emit();
    }
  };

  #pump() {
    if (this.#disposed || this.#sending || this.#retry || this.#failed || !navigator.onLine) {
      return this.#emit();
    }
    const answers = [...this.#answers.values()];
    const section = this.#section !== this.#savedSection ? this.#section : undefined;
    if (!answers.length && !section) {
      for (const waiter of this.#waiters.splice(0)) waiter.resolve();
      return this.#emit();
    }
    this.#answers.clear();
    this.#sending = true;
    this.#emit();
    this.#options.save({ answers, current_section_id: section }).then(
      (submission) => {
        this.#sending = false;
        this.#retries = 0;
        this.#everSaved = true;
        if (section) this.#savedSection = section;
        if (!this.#disposed) this.#options.onSaved(submission);
        this.#pump();
      },
      (error: unknown) => {
        this.#sending = false;
        // Put the answers back, unless the user has changed them again in the meantime.
        for (const answer of answers) {
          if (!this.#answers.has(answer.question_id)) this.#answers.set(answer.question_id, answer);
        }
        this.#fail(error);
      },
    );
  }

  #fail(error: unknown) {
    if (!navigator.onLine) {
      this.#reject(new OfflineError()); // The "online" event resumes saving.
    } else if (isTransient(error) && this.#retries < MAX_RETRIES) {
      const backoff = Math.min(30_000, 500 * 2 ** this.#retries++);
      this.#retry = setTimeout(
        () => {
          this.#retry = undefined;
          this.#pump();
        },
        Math.max(backoff, error.retryAfter ?? 0),
      );
    } else {
      this.#failed = true;
      this.#retries = 0;
      this.#reject(error);
    }
    this.#emit();
  }

  #reject(error: unknown) {
    for (const waiter of this.#waiters.splice(0)) waiter.reject(error);
  }

  #emit() {
    const state = this.state;
    const key = `${state.status}:${state.unsaved}`;
    if (this.#disposed || key === this.#reported) return;
    this.#reported = key;
    this.#options.onChange(state);
  }
}
