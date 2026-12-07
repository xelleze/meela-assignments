import { CircleCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";

import { useReadyIntake } from "@/components/intake-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { paths } from "@/lib/routes";

/** Confirmation, shown only for a submission the backend has completed. */
export function SubmittedPage() {
  const { submission } = useReadyIntake();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  const submittedAt =
    submission.completed_at &&
    new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short" }).format(
      new Date(submission.completed_at),
    );

  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-4">
        <p className="flex items-center gap-2 text-eyebrow text-brand uppercase">
          <CircleCheck aria-hidden className="size-4" />
          Intake submitted
        </p>
        <h1 ref={headingRef} tabIndex={-1} className="text-heading">
          Thank you.
        </h1>
        <p className="text-lead">
          We’ve received your answers. There’s nothing more you need to do here.
        </p>
        <p className="text-hint text-muted-foreground">
          {submittedAt && `Submitted ${submittedAt}. `}Submitted answers can no longer be changed.
        </p>
        <Button asChild variant="outline" className="mt-4 h-12 px-6">
          <Link to={paths.welcome}>Start a new intake</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
