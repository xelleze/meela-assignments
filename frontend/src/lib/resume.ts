// Only the resume UUID and the popup dismissal live in the browser; answers never do.
// Storage can be unavailable (private mode), so every call is best-effort.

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

export function forgetIntake(id: string) {
  if (getResumeId() === id) clearResumeId();
  try {
    localStorage.removeItem(promptKey(id));
  } catch {}
}

export function clearResumeId() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
