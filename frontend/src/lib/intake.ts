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

export function isAnswered(answer: Answer | undefined): boolean {
  return !!answer && (answer.selected.length > 0 || answer.text.trim() !== "");
}

/** Progress counts answered questions, not the position of the current page. */
export function progressOf(steps: Step[], answers: Answers) {
  const answered = steps.filter((step) => isAnswered(answers[step.question.id])).length;
  return { answered, total: steps.length, value: steps.length ? answered / steps.length : 0 };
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
  return steps.slice(start).find((step) => !isAnswered(answers[step.question.id])) ?? null;
}
