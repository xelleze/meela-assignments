// Pure intake logic: question order, answers, progress and the resume position.

import type { AnswerPatch, Question, Questionnaire, SavedAnswer, Section, Uuid } from "@/lib/api";

/** One page of the intake: a single question within its section. */
export interface Step {
  section: Section;
  question: Question;
}

export interface Answer {
  selected: Uuid[];
  text: string;
}

export type Answers = Record<Uuid, Answer>;

export const emptyAnswer: Answer = { selected: [], text: "" };

/** Questions in order; the API already sorts sections, questions and options by position. */
export function stepsOf(form: Questionnaire): Step[] {
  return form.sections.flatMap((section) =>
    section.questions.map((question) => ({ section, question })),
  );
}

export function answersFrom(saved: SavedAnswer[]): Answers {
  return Object.fromEntries(
    saved.map((answer) => [
      answer.question_id,
      { selected: answer.selected_option_ids, text: answer.free_text ?? "" },
    ]),
  );
}

export function toPatch(questionId: Uuid, answer: Answer): AnswerPatch {
  const text = answer.text.trim();
  return { question_id: questionId, selected_option_ids: answer.selected, free_text: text || null };
}

/**
 * Whether `answer` is a valid answer to `question`, matching the API's rules: only the
 * question's own options, custom text only where allowed, and for single-select exactly
 * one option or one custom response.
 */
export function isAnswered(question: Question, answer: Answer | undefined): boolean {
  if (!answer) return false;
  const options = new Set(question.options.map((option) => option.id));
  if (!answer.selected.every((id) => options.has(id))) return false;
  const hasText = answer.text.trim() !== "";
  if (hasText && !question.allow_free_text) return false;
  const parts = answer.selected.length + (hasText ? 1 : 0);
  return question.type === "single_select" ? parts === 1 : parts > 0;
}

const answeredIn = (steps: Step[], answers: Answers) =>
  steps.filter((step) => isAnswered(step.question, answers[step.question.id]));

/**
 * Progress counts required questions with a valid answer, not the position of the current
 * page, so skipping an optional question never holds it back.
 */
export function progressOf(steps: Step[], answers: Answers) {
  const required = steps.filter((step) => step.question.required);
  const answered = answeredIn(required, answers).length;
  return {
    answered,
    total: required.length,
    value: required.length ? answered / required.length : 1,
  };
}

/** The answer as shown on the overview: chosen option labels, then any custom text. */
export function describeAnswer(question: Question, answer: Answer | undefined): string {
  if (!answer) return "";
  const labels = question.options.filter((o) => answer.selected.includes(o.id)).map((o) => o.label);
  const text = answer.text.trim();
  return [...labels, ...(text ? [`“${text}”`] : [])].join(", ");
}

export type SectionStatus = "not_started" | "in_progress" | "complete";

export interface SectionProgress {
  section: Section;
  steps: Step[];
  answered: number;
  total: number;
  /** Required questions still without a valid answer; optional ones never block. */
  missing: Step[];
  status: SectionStatus;
}

/** Completion per section, in questionnaire order. */
export function sectionsOf(steps: Step[], answers: Answers): SectionProgress[] {
  const sections = new Map<Uuid, Step[]>();
  for (const step of steps) {
    sections.set(step.section.id, [...(sections.get(step.section.id) ?? []), step]);
  }
  return [...sections.values()].map((sectionSteps) => {
    const answered = answeredIn(sectionSteps, answers).length;
    const missing = sectionSteps.filter(
      (step) => step.question.required && !isAnswered(step.question, answers[step.question.id]),
    );
    const status: SectionStatus =
      answered === 0 ? "not_started" : missing.length ? "in_progress" : "complete";
    return {
      section: sectionSteps[0]!.section,
      steps: sectionSteps,
      answered,
      total: sectionSteps.length,
      missing,
      status,
    };
  });
}

/**
 * Where "Continue" should take a returning user: the first unanswered question in their
 * saved section, otherwise in the next incomplete section. `null` means everything after the
 * saved section is answered, so the user should go to review.
 */
export function resumeStep(steps: Step[], answers: Answers, sectionId: Uuid): Step | null {
  const start = Math.max(
    0,
    steps.findIndex((step) => step.section.id === sectionId),
  );
  return (
    steps.slice(start).find((step) => !isAnswered(step.question, answers[step.question.id])) ?? null
  );
}
