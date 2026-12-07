import { ArrowRight, CircleAlert } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { useReadyIntake } from "@/components/intake-provider";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  describeAnswer,
  isAnswered,
  resumeStep,
  sectionsOf,
  type SectionStatus,
  type Step,
} from "@/lib/intake";
import { clearResumeId } from "@/lib/resume";
import { paths } from "@/lib/routes";

const statusLabel: Record<SectionStatus, string> = {
  complete: "Complete",
  in_progress: "In progress",
  not_started: "Not started",
};

/**
 * Shared overview. Resume mode welcomes a returning user and continues where they left off;
 * review mode follows the last question. Both list every answer by section, flag missing
 * required answers and link to each question, which returns here after Continue.
 */
export function OverviewPage({ mode }: { mode: "resume" | "review" }) {
  const { steps, answers, submission, progress } = useReadyIntake();
  const navigate = useNavigate();
  const sections = sectionsOf(steps, answers);
  const missing = sections.flatMap((section) => section.missing);
  const next = resumeStep(steps, answers, submission.current_section_id);
  const here = mode === "resume" ? paths.overview(submission.id) : paths.review(submission.id);
  // Review opens the sections that still need something; resume starts collapsed.
  const [open, setOpen] = useState(() =>
    mode === "review" ? sections.filter((s) => s.missing.length).map((s) => s.section.id) : [],
  );

  const questionLink = (step: Step) => ({
    to: paths.question(submission.id, step.question.id),
    state: { returnTo: here },
  });

  function startOver() {
    clearResumeId();
    navigate(paths.welcome);
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="text-eyebrow text-brand uppercase">Your intake</p>
          <h1 className="text-heading">
            {mode === "resume" ? "Welcome back." : "Review your answers."}
          </h1>
          <p className="text-lead">
            {missing.length === 0
              ? "Every required question is answered. You can still change anything below."
              : `${progress.answered} of ${progress.total} required questions answered, ${missing.length} to go.`}
          </p>
        </div>

        <Accordion
          type="multiple"
          value={open}
          onValueChange={setOpen}
          className="rounded-lg border"
        >
          {sections.map((progressOfSection) => {
            const { section, steps: sectionSteps, answered, total, status } = progressOfSection;
            const missingHere = progressOfSection.missing.length;
            return (
              <AccordionItem key={section.id} value={section.id} className="px-4">
                <AccordionTrigger className="items-center py-4 text-base hover:no-underline">
                  <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="font-semibold">{section.title}</span>
                    <span className="text-hint font-normal text-muted-foreground">
                      <span className={status === "complete" ? "text-foreground" : undefined}>
                        {statusLabel[status]}
                      </span>
                      {` · ${answered} of ${total} answered`}
                      {missingHere > 0 && (
                        <span className="text-destructive">{` · ${missingHere} missing`}</span>
                      )}
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <ul className="grid gap-2">
                    {sectionSteps.map((step) => {
                      const { question } = step;
                      const answer = answers[question.id];
                      const done = isAnswered(question, answer);
                      return (
                        <li
                          key={question.id}
                          className="flex items-center justify-between gap-4 rounded-lg bg-background px-4 py-3"
                        >
                          <div className="grid gap-1">
                            <p className="text-base font-medium">{question.label}</p>
                            {done ? (
                              <p className="text-hint text-muted-foreground">
                                {describeAnswer(question, answer)}
                              </p>
                            ) : question.required ? (
                              <p className="flex items-center gap-1.5 text-hint font-medium text-destructive">
                                <CircleAlert aria-hidden className="size-4" />
                                Required, not answered yet
                              </p>
                            ) : (
                              <p className="text-hint text-muted-foreground">Skipped (optional)</p>
                            )}
                          </div>
                          <Button asChild variant="outline" size="sm" className="shrink-0">
                            <Link {...questionLink(step)}>
                              {done ? "Edit" : "Answer"}
                              <span className="sr-only">: {question.label}</span>
                            </Link>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {mode === "resume" ? (
            <>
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
              <Button variant="ghost" className="h-12 px-4" onClick={startOver}>
                Start a new intake
              </Button>
            </>
          ) : missing[0] ? (
            <Button asChild className="h-12 px-6">
              <Link {...questionLink(missing[0])}>
                Answer missing questions
                <ArrowRight />
              </Link>
            </Button>
          ) : (
            <p className="text-hint text-muted-foreground">Submitting comes in the next step.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
