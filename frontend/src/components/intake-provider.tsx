import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ApiError, api, type Questionnaire, type Submission, type Uuid } from "@/lib/api";
import { Autosaver, type SaveState } from "@/lib/autosave";
import {
  answersFrom,
  progressOf,
  stepsOf,
  toPatch,
  type Answer,
  type Answers,
  type Step,
} from "@/lib/intake";
import { clearResumeId, forgetIntake, getResumeId, setResumeId } from "@/lib/resume";

interface Loaded {
  form: Questionnaire;
  submission: Submission;
  steps: Step[];
}

type Load =
  | { id: Uuid; status: "loading" }
  | { id: Uuid; status: "error"; notFound: boolean }
  | ({ id: Uuid; status: "ready" } & Loaded);

export interface ReadyIntake extends Loaded {
  status: "ready";
  answers: Answers;
  progress: ReturnType<typeof progressOf>;
  /** Updates an answer on screen; it is saved by the next `flush()`. */
  setAnswer: (questionId: Uuid, answer: Answer) => void;
  /** Records the section on screen as the resume position. */
  setSection: (sectionId: Uuid) => void;
  save: SaveState;
  /** Saves anything pending now; resolves once the server has confirmed every change. */
  flush: () => Promise<void>;
  /** Saves anything pending, then completes the submission; rejects on any failure. */
  submit: () => Promise<void>;
}

export type IntakeState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; notFound: boolean; retry: () => void }
  | ReadyIntake;

const IntakeContext = createContext<IntakeState>({ status: "idle" });

export const useIntake = () => use(IntakeContext);

/** For pages rendered inside `IntakeGate`, where the intake has loaded. */
export function useReadyIntake(): ReadyIntake {
  const intake = useIntake();
  if (intake.status !== "ready") throw new Error("The intake has not loaded");
  return intake;
}

const notSaving: SaveState = { status: "idle", unsaved: false };

/**
 * Loads the submission in the URL and its questionnaire, holds the answers and saves them
 * through a queue. Answers live only in React state and PostgreSQL, never in browser storage.
 */
export function IntakeProvider({
  submissionId,
  children,
}: {
  submissionId: Uuid | undefined;
  children: ReactNode;
}) {
  const [load, setLoad] = useState<Load | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [attempt, setAttempt] = useState(0);
  const [save, setSave] = useState<{ id: Uuid; state: SaveState } | null>(null);
  const saverRef = useRef<Autosaver | null>(null);

  useEffect(() => {
    if (!submissionId) return;
    const controller = new AbortController();
    const { signal } = controller;
    let saver: Autosaver | undefined;
    // Until this resolves, `load` belongs to another id (or is a retry), which reads as loading.
    void (async () => {
      try {
        const submission = await api.getSubmission(submissionId, { signal });
        const form = await api.getForm(submission.form_id, { signal });
        saver = saverRef.current = new Autosaver({
          save: (patch) => api.saveSubmission(submissionId, patch),
          sectionId: submission.current_section_id,
          onChange: (state) => setSave({ id: submissionId, state }),
          onSaved: (saved) =>
            setLoad((current) =>
              current?.status === "ready" && current.id === saved.id
                ? { ...current, submission: saved }
                : current,
            ),
        });
        setAnswers(answersFrom(submission.answers));
        setLoad({ id: submissionId, status: "ready", form, submission, steps: stepsOf(form) });
        // A completed intake can't be resumed, e.g. a stored id from a tab that submitted it.
        if (submission.status === "completed") forgetIntake(submissionId);
        else setResumeId(submissionId);
      } catch (error) {
        if (signal.aborted) return;
        // 400 is a malformed UUID; either way this link cannot be resumed.
        const notFound =
          error instanceof ApiError && (error.status === 404 || error.status === 400);
        if (notFound && getResumeId() === submissionId) clearResumeId();
        setLoad({ id: submissionId, status: "error", notFound });
      }
    })();
    return () => {
      controller.abort();
      // Leaving this intake: pending changes still get one last attempt.
      saver?.dispose();
      if (saverRef.current === saver) saverRef.current = null;
    };
  }, [submissionId, attempt]);

  // Closing or reloading the tab with unconfirmed changes asks first.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!saverRef.current?.state.unsaved) return;
      event.preventDefault();
      // Older browsers only show the prompt when returnValue is set.
      event.returnValue = "";
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  const setAnswer = useCallback((questionId: Uuid, answer: Answer) => {
    setAnswers((current) => ({ ...current, [questionId]: answer }));
    saverRef.current?.change(toPatch(questionId, answer));
  }, []);
  const setSection = useCallback((sectionId: Uuid) => saverRef.current?.setSection(sectionId), []);
  const flush = useCallback(() => saverRef.current?.flush() ?? Promise.resolve(), []);
  const submit = useCallback(async () => {
    if (!submissionId) return;
    await flush();
    const completed = await api.completeSubmission(submissionId);
    forgetIntake(submissionId);
    setLoad((current) =>
      current?.status === "ready" && current.id === completed.id
        ? { ...current, submission: completed }
        : current,
    );
  }, [submissionId, flush]);

  const value = useMemo<IntakeState>(() => {
    if (!submissionId) return { status: "idle" };
    if (!load || load.id !== submissionId || load.status === "loading")
      return { status: "loading" };
    if (load.status === "error") {
      const retry = () => {
        setLoad({ id: submissionId, status: "loading" });
        setAttempt((n) => n + 1);
      };
      return { status: "error", notFound: load.notFound, retry };
    }
    const { form, submission, steps } = load;
    return {
      status: "ready",
      form,
      submission,
      steps,
      answers,
      progress: progressOf(steps, answers),
      setAnswer,
      setSection,
      save: save?.id === submissionId ? save.state : notSaving,
      flush,
      submit,
    };
  }, [submissionId, load, answers, save, setAnswer, setSection, flush, submit]);

  return <IntakeContext value={value}>{children}</IntakeContext>;
}
