// Only the resume UUID, and whether its save-and-resume popup was closed, is kept in the
// browser; answers live in React state and PostgreSQL.
// Storage can be unavailable (private mode, blocked cookies), so every call is best-effort.

const KEY = "along:resume-id";

export function getResumeId(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setResumeId(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Resuming still works through the /intake/<uuid> link.
  }
}

const promptKey = (id: string) => `along:resume-prompt:${id}`;

/** Whether the save-and-resume popup was already closed for this submission. */
export function isPromptDismissed(id: string): boolean {
  try {
    return localStorage.getItem(promptKey(id)) !== null;
  } catch {
    return false;
  }
}

export function dismissPrompt(id: string) {
  try {
    localStorage.setItem(promptKey(id), "1");
  } catch {
    // Without storage the popup may show again after a reload, which is harmless.
  }
}

/** After completion: the intake can't be resumed, so forget it and its popup preference. */
export function forgetIntake(id: string) {
  if (getResumeId() === id) clearResumeId();
  try {
    localStorage.removeItem(promptKey(id));
  } catch {
    // Nothing to clear.
  }
}

export function clearResumeId() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
