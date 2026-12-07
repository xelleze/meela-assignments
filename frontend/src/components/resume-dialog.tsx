import { Check, Copy, Link2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, api, type Uuid } from "@/lib/api";
import { dismissPrompt } from "@/lib/resume";
import { paths } from "@/lib/routes";

interface ResumeDialogProps {
  submissionId: Uuid;
  open: boolean;
  onClose: () => void;
  /** Where focus goes when the dialog closes. */
  onCloseAutoFocus?: (event: Event) => void;
}

/**
 * Optional save-and-resume popup: offers to email the resume link, then shows the link
 * itself. Email is never required, and answers are saved independently of it.
 */
export function ResumeDialog({ submissionId, open, onClose, onCloseAutoFocus }: ResumeDialogProps) {
  const [view, setView] = useState<"ask" | "link">("ask");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const linkRef = useRef<HTMLInputElement>(null);
  const ids = useId();
  const url = `${location.origin}${paths.resume(submissionId)}`;

  function close() {
    dismissPrompt(submissionId);
    onClose();
  }

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Enter a valid email address, or continue without one.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      await api.setSubmissionEmail(submissionId, address);
      setSentTo(address);
      setView("link");
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 422
          ? `${failure.message}.`
          : "We couldn’t save your email. Try again, or continue without it; your answers are saved either way.",
      );
    } finally {
      setSending(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopy("copied");
    } catch {
      // No clipboard access (permissions, insecure origin): leave the link ready to copy.
      linkRef.current?.select();
      setCopy("failed");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        className="gap-6 rounded-screen bg-card p-6 sm:max-w-md sm:p-8 md:max-w-2xl md:px-10"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {view === "ask" ? (
          <>
            <DialogHeader className="text-left">
              <p className="text-eyebrow text-brand uppercase">Section saved</p>
              <DialogTitle className="text-heading">Save your place?</DialogTitle>
              <DialogDescription className="text-base">
                Add your email and we’ll send you a link to continue later. It’s optional.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={sendLink} noValidate className="grid gap-6">
              <div className="grid gap-2">
                <Label htmlFor={`${ids}-email`} className="text-base">
                  Email
                </Label>
                <Input
                  id={`${ids}-email`}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="h-12"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${ids}-error` : undefined}
                />
                {error && (
                  <p id={`${ids}-error`} role="alert" className="font-medium text-destructive">
                    {error}
                  </p>
                )}
              </div>
              <DialogFooter className="gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 px-4"
                  onClick={() => setView("link")}
                >
                  Continue without email
                </Button>
                <Button type="submit" className="h-12 px-6" disabled={sending}>
                  {sending ? "Saving…" : "Email me the link"}
                </Button>
              </DialogFooter>
            </form>
          </>
        ) : (
          <>
            <DialogHeader className="text-left">
              <p className="text-eyebrow text-brand uppercase">Your resume link</p>
              <DialogTitle className="text-heading">
                {sentTo ? "Link ready" : "Keep this link"}
              </DialogTitle>
              <DialogDescription className="text-base">
                {sentTo ? (
                  <>
                    In the real service this link would be emailed to{" "}
                    <strong className="font-semibold text-foreground">{sentTo}</strong>. This demo
                    doesn’t send email, so copy it below.
                  </>
                ) : (
                  "Copy this link to come back to your answers later."
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor={`${ids}-link`} className="text-base">
                Resume link
              </Label>
              <div className="flex gap-2">
                <Input
                  ref={linkRef}
                  id={`${ids}-link`}
                  readOnly
                  value={url}
                  onFocus={(event) => event.target.select()}
                  className="h-12 font-mono text-sm"
                />
                <Button variant="outline" className="h-12 px-4" onClick={copyLink}>
                  {copy === "copied" ? <Check /> : <Copy />}
                  {copy === "copied" ? "Copied" : "Copy"}
                </Button>
              </div>
              <p role="status" className="text-hint text-muted-foreground">
                {copy === "failed" &&
                  "Couldn’t copy automatically. The link is selected, so press Ctrl+C (⌘C on a Mac)."}
              </p>
            </div>
            <p className="flex gap-2 rounded-lg bg-brand-subtle p-3 text-hint">
              <Link2 aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
              Anyone with this link can open and change your saved answers, so keep it private.
            </p>
            <DialogFooter>
              <Button className="h-12 px-6" onClick={close}>
                Continue
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
