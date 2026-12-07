import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { ApiError, api, type Questionnaire, type Submission, type Uuid } from "@/lib/api";
import {
  answersFrom,
  progressOf,
  stepsOf,
  toPatch,
  type Answer,
  type Answers,
  type Step,
} from "@/lib/intake";
import { clearResumeId, getResumeId, setResumeId } from "@/lib/resume";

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
  setAnswer: (questionId: Uuid, answer: Answer) => void;
  /** Persists one answer together with the section the user is moving to. */
  saveAnswer: (questionId: Uuid, answer: Answer, sectionId: Uuid) => Promise<void>;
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

/** Loads the submission in the URL and its questionnaire, and holds the answers. */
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

  useEffect(() => {
    if (!submissionId) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Until this resolves, `load` belongs to another id (or is a retry), which reads as loading.
    void (async () => {
      try {
        const submission = await api.getSubmission(submissionId, { signal });
        const form = await api.getForm(submission.form_id, { signal });
        setAnswers(answersFrom(submission.answers));
        setLoad({ id: submissionId, status: "ready", form, submission, steps: stepsOf(form) });
        setResumeId(submissionId);
      } catch (error) {
        if (signal.aborted) return;
        // 400 is a malformed UUID; either way this link cannot be resumed.
        const notFound =
          error instanceof ApiError && (error.status === 404 || error.status === 400);
        if (notFound && getResumeId() === submissionId) clearResumeId();
        setLoad({ id: submissionId, status: "error", notFound });
      }
    })();
    return () => controller.abort();
  }, [submissionId, attempt]);

  const setAnswer = useCallback((questionId: Uuid, answer: Answer) => {
    setAnswers((current) => ({ ...current, [questionId]: answer }));
  }, []);

  const saveAnswer = useCallback(
    async (questionId: Uuid, answer: Answer, sectionId: Uuid) => {
      if (!submissionId) return;
      const submission = await api.saveSubmission(submissionId, {
        current_section_id: sectionId,
        answers: [toPatch(questionId, answer)],
      });
      setLoad((current) =>
        current?.status === "ready" && current.id === submission.id
          ? { ...current, submission }
          : current,
      );
    },
    [submissionId],
  );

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
      saveAnswer,
    };
  }, [submissionId, load, answers, setAnswer, saveAnswer]);

  return <IntakeContext value={value}>{children}</IntakeContext>;
}
