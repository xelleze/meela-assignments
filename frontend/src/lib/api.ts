// Typed client for the Rust API. Types mirror backend/src/models.rs.
// Requests use the same-origin `/api` path; `bun run dev` proxies it to the backend.

export type Uuid = string;
/** RFC 3339 timestamp in UTC. */
export type Timestamp = string;

export interface FormSummary {
  id: Uuid;
  title: string;
  description: string;
}

export interface Questionnaire extends FormSummary {
  sections: Section[];
}

export interface Section {
  id: Uuid;
  title: string;
  position: number;
  questions: Question[];
}

export type QuestionType = "single_select" | "multi_select";

export interface Question {
  id: Uuid;
  label: string;
  type: QuestionType;
  required: boolean;
  allow_free_text: boolean;
  position: number;
  options: QuestionOption[];
}

export interface QuestionOption {
  id: Uuid;
  label: string;
  position: number;
}

export type SubmissionStatus = "draft" | "completed";

export interface Submission {
  id: Uuid;
  form_id: Uuid;
  user_id: Uuid | null;
  current_section_id: Uuid;
  status: SubmissionStatus;
  created_at: Timestamp;
  updated_at: Timestamp;
  completed_at: Timestamp | null;
  answers: SavedAnswer[];
}

export interface SavedAnswer {
  id: Uuid;
  question_id: Uuid;
  free_text: string | null;
  selected_option_ids: Uuid[];
}

export interface SubmissionPatch {
  current_section_id?: Uuid | null;
  answers?: AnswerPatch[];
}

/** Replaces the question's answer; no options and blank text clears it. */
export interface AnswerPatch {
  question_id: Uuid;
  free_text?: string | null;
  selected_option_ids?: Uuid[];
}

export interface ResumeSubmission {
  id: Uuid;
}

export interface HelloResponse {
  hello: string;
}

export interface ErrorResponse {
  error: string;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

/**
 * A failed API call. `status` is 0 when the server could not be reached. `retryAfter` is the
 * server's requested wait in milliseconds, from a Retry-After header.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly retryAfter: number | undefined;

  constructor(status: number, message: string, options?: ErrorOptions & { retryAfter?: number }) {
    super(message, options);
    this.name = "ApiError";
    this.status = status;
    this.retryAfter = options?.retryAfter;
  }
}

/** Retry-After is either a number of seconds or an HTTP date. */
function retryAfterMs(header: string | null): number | undefined {
  if (!header?.trim()) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

function isErrorResponse(value: unknown): value is ErrorResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Partial<ErrorResponse>).error === "string"
  );
}

// Aborts are rethrown unchanged (DOMException "AbortError"); every other failure is an ApiError.
async function request<T>(
  method: "GET" | "POST" | "PATCH",
  path: string,
  body: unknown,
  { signal }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    signal?.throwIfAborted();
    throw new ApiError(0, "Could not reach the server", { cause: error });
  }

  const data: unknown = await response.json().catch(() => undefined);
  signal?.throwIfAborted();
  if (!response.ok) {
    const message = isErrorResponse(data) ? data.error : response.statusText;
    throw new ApiError(response.status, message || "Request failed", {
      retryAfter: retryAfterMs(response.headers.get("Retry-After")),
    });
  }
  if (data === undefined) {
    throw new ApiError(response.status, "Unexpected response from the server");
  }
  return data as T;
}

const id = (value: Uuid) => encodeURIComponent(value);

export const api = {
  hello: (name: string, options?: RequestOptions) =>
    request<HelloResponse>("GET", `/hello/${encodeURIComponent(name)}`, undefined, options),

  listForms: (options?: RequestOptions) =>
    request<FormSummary[]>("GET", "/forms", undefined, options),

  getForm: (formId: Uuid, options?: RequestOptions) =>
    request<Questionnaire>("GET", `/forms/${id(formId)}`, undefined, options),

  createSubmission: (formId: Uuid, options?: RequestOptions) =>
    request<Submission>("POST", "/submissions", { form_id: formId }, options),

  getSubmission: (submissionId: Uuid, options?: RequestOptions) =>
    request<Submission>("GET", `/submissions/${id(submissionId)}`, undefined, options),

  saveSubmission: (submissionId: Uuid, patch: SubmissionPatch, options?: RequestOptions) =>
    request<Submission>("PATCH", `/submissions/${id(submissionId)}`, patch, options),

  /** `null` leaves the stored address unchanged. */
  setSubmissionEmail: (submissionId: Uuid, email: string | null, options?: RequestOptions) =>
    request<ResumeSubmission>(
      "PATCH",
      `/submissions/${id(submissionId)}/email`,
      { email },
      options,
    ),

  completeSubmission: (submissionId: Uuid, options?: RequestOptions) =>
    request<Submission>("POST", `/submissions/${id(submissionId)}/complete`, undefined, options),
};
