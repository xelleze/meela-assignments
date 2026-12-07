import type { Uuid } from "@/lib/api";

/** App URLs. The submission UUID in the path is the resume link. */
export const paths = {
  welcome: "/",
  /** The shareable resume link; opens the overview. */
  resume: (id: Uuid) => `/intake/${id}`,
  overview: (id: Uuid) => `/intake/${id}/overview`,
  review: (id: Uuid) => `/intake/${id}/review`,
  /** Resolves to the next unanswered question, or review. */
  continue: (id: Uuid) => `/intake/${id}/continue`,
  question: (id: Uuid, questionId: Uuid) => `/intake/${id}/questions/${questionId}`,
  /** Confirmation; every link to a completed intake ends up here. */
  submitted: (id: Uuid) => `/intake/${id}/submitted`,
};
