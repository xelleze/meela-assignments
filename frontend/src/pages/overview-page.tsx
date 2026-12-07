import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { useReadyIntake } from "@/components/intake-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { resumeStep } from "@/lib/intake";
import { clearResumeId } from "@/lib/resume";
import { paths } from "@/lib/routes";

/**
 * Placeholder for the shared overview. Resume mode greets returning users; review mode
 * follows the last question. Section details, editing and submission come later.
 */
export function OverviewPage({ mode }: { mode: "resume" | "review" }) {
  const { steps, answers, submission, progress } = useReadyIntake();
  const navigate = useNavigate();
  const next = resumeStep(steps, answers, submission.current_section_id);
  const last = steps.at(-1);

  function startOver() {
    clearResumeId();
    navigate(paths.welcome);
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-eyebrow text-brand uppercase">Your intake</p>
        <h1 className="text-heading">
          {mode === "resume" ? "Welcome back." : "Let’s review your answers."}
        </h1>
        <p className="text-lead">
          You’ve answered {progress.answered} of {progress.total} questions.
        </p>
        <p className="text-hint text-muted-foreground">
          A summary of each section, with editing and submission, will appear here.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          {mode === "resume" ? (
            <Button asChild className="h-12 px-6">
              <Link
                to={
                  next
                    ? paths.question(submission.id, next.question.id)
                    : paths.review(submission.id)
                }
              >
                {next ? "Continue where I left off" : "Review your answers"}
                <ArrowRight />
              </Link>
            </Button>
          ) : (
            last && (
              <Button asChild variant="outline" className="h-12 px-6">
                <Link to={paths.question(submission.id, last.question.id)}>Back to questions</Link>
              </Button>
            )
          )}
          {mode === "resume" && (
            <Button variant="ghost" className="h-12 px-4" onClick={startOver}>
              Start a new intake
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
