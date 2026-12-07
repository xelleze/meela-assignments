import { Link, Navigate, Outlet, useMatch } from "react-router";

import { useIntake, useReadyIntake } from "@/components/intake-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { resumeStep } from "@/lib/intake";
import { paths } from "@/lib/routes";

/** Route element for /intake/:submissionId: renders child pages once the intake has loaded. */
export function IntakeGate() {
  const intake = useIntake();
  const onConfirmation = useMatch("/intake/:submissionId/submitted") !== null;
  if (intake.status === "ready") {
    // A completed intake is read-only: every link to it shows the confirmation, and the
    // confirmation only exists once the backend has completed the submission.
    const { id, status } = intake.submission;
    const completed = status === "completed";
    if (completed !== onConfirmation) {
      return <Navigate replace to={completed ? paths.submitted(id) : paths.overview(id)} />;
    }
    return <Outlet />;
  }

  if (intake.status === "error") {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-4">
          <h1 className="text-heading">
            {intake.notFound ? "We couldn’t find this intake." : "We couldn’t load your intake."}
          </h1>
          <p className="text-muted-foreground">
            {intake.notFound
              ? "The link may be incomplete, or the intake may no longer exist."
              : "Check your connection and try again."}
          </p>
          {intake.notFound ? (
            <Button asChild className="h-12 px-6">
              <Link to={paths.welcome}>Start a new intake</Link>
            </Button>
          ) : (
            <Button className="h-12 px-6" onClick={intake.retry}>
              Try again
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <p role="status" className="text-lead text-muted-foreground">
      Loading your intake…
    </p>
  );
}

/** Sends the user to their first unanswered question, or to review when everything is done. */
export function ContinueRedirect() {
  const { steps, answers, submission } = useReadyIntake();
  const step = resumeStep(steps, answers, submission.current_section_id);
  return (
    <Navigate
      replace
      to={step ? paths.question(submission.id, step.question.id) : paths.review(submission.id)}
    />
  );
}
