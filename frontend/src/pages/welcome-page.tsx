import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router";

import { BambooTrack } from "@/components/brand/bamboo-progress";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { getResumeId, setResumeId } from "@/lib/resume";
import { paths } from "@/lib/routes";

export function WelcomePage() {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);

  // Returning users go straight to the overview of their saved intake.
  const resumeId = getResumeId();
  if (resumeId) return <Navigate replace to={paths.overview(resumeId)} />;

  async function begin() {
    setStarting(true);
    setFailed(false);
    try {
      const [form] = await api.listForms();
      if (!form) throw new Error("No intake form is available");
      const submission = await api.createSubmission(form.id);
      setResumeId(submission.id);
      navigate(paths.continue(submission.id));
    } catch {
      setFailed(true);
      setStarting(false);
    }
  }

  return (
    <>
      {/* Phones: the bamboo the intake progress will follow, with the panda at the start. */}
      <BambooTrack value={0} className="mb-10 md:hidden" />
      <p className="mb-4 text-eyebrow text-brand uppercase md:mb-6">A space for you</p>
      <h1 className="mb-5 text-display md:mb-6">Let’s start with you.</h1>
      <p className="mb-6 max-w-150 text-lead md:mb-8">
        A few questions to help us understand you and your needs.
      </p>
      <Button
        size="lg"
        className="h-14 w-full justify-between rounded-lg px-6 text-[clamp(1rem,0.85rem+0.6vw,1.5rem)] font-semibold has-[>svg]:px-6"
        onClick={begin}
        disabled={starting}
      >
        {starting ? "Starting…" : "Let’s begin"}
        <ArrowRight className="size-5" strokeWidth={1.8} />
      </Button>
      {failed ? (
        <p role="alert" className="mt-4 text-hint text-destructive">
          We couldn’t start your intake. Check your connection and try again.
        </p>
      ) : (
        <p className="mt-4 text-hint text-muted-foreground">One question at a time.</p>
      )}
    </>
  );
}
