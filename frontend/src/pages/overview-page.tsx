import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { useReadyIntake } from "@/components/intake-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { resumeStep, sectionsOf, type SectionStatus } from "@/lib/intake";
import { clearResumeId } from "@/lib/resume";
import { paths } from "@/lib/routes";

const statusLabel: Record<SectionStatus, string> = {
  complete: "Complete",
  in_progress: "In progress",
  not_started: "Not started",
};

/**
 * Placeholder for the shared overview. Resume mode greets returning users; review mode
 * follows the last question. Answer details, editing and submission come later.
 */
export function OverviewPage({ mode }: { mode: "resume" | "review" }) {
  const { steps, answers, submission, progress } = useReadyIntake();
  const navigate = useNavigate();
  const next = resumeStep(steps, answers, submission.current_section_id);
  const last = steps.at(-1);
  const sections = sectionsOf(steps, answers);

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
        <ul className="divide-y rounded-lg border">
          {sections.map(({ section, answered, total, status }) => (
            <li key={section.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="font-medium">{section.title}</span>
              <span className="text-right text-hint text-muted-foreground">
                <span className={status === "complete" ? "text-foreground" : undefined}>
                  {statusLabel[status]}
                </span>
                {" · "}
                {answered} of {total} answered
              </span>
            </li>
          ))}
        </ul>
        <p className="text-hint text-muted-foreground">
          Reviewing and editing individual answers, and submitting, will appear here.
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
