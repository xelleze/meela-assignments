// Only the resume UUID is kept in the browser; answers live in React state and PostgreSQL.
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

export function clearResumeId() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
