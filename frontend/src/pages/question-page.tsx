import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";

import { useReadyIntake } from "@/components/intake-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Question } from "@/lib/api";
import { OfflineError } from "@/lib/autosave";
import { emptyAnswer, isAnswered, type Answer } from "@/lib/intake";
import { paths } from "@/lib/routes";

/** Route element for /intake/:submissionId/questions/:questionId. */
export function QuestionRoute() {
  const { questionId } = useParams();
  const { steps, submission } = useReadyIntake();
  const index = steps.findIndex((step) => step.question.id === questionId);
  if (index === -1) return <Navigate replace to={paths.overview(submission.id)} />;
  // A fresh page per question resets validation and moves focus to the new heading.
  return <QuestionPage key={questionId} index={index} />;
}

// Whole-row targets keep options easy to hit on touch screens.
const optionRow =
  "min-h-12 cursor-pointer gap-3 rounded-lg border border-input bg-card px-4 py-3 text-base leading-snug font-normal hover:bg-accent has-[[aria-checked=true]]:border-brand has-[[aria-checked=true]]:bg-brand-subtle";

function instructions(question: Question) {
  const choose =
    question.type === "multi_select"
      ? question.required
        ? "Select all that apply"
        : "Select any that apply"
      : "Choose one";
  return question.allow_free_text ? `${choose}, or describe it in your own words.` : `${choose}.`;
}

function QuestionPage({ index }: { index: number }) {
  const { steps, answers, submission, setAnswer, setSection, flush } = useReadyIntake();
  const navigate = useNavigate();
  const step = steps[index]!;
  const { section, question } = step;
  const previous = steps[index - 1];
  const next = steps[index + 1];
  const answer = answers[question.id] ?? emptyAnswer;

  const [invalid, setInvalid] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const ids = useId();
  const headingId = `${ids}-heading`;
  const hintId = `${ids}-hint`;
  const errorId = `${ids}-error`;
  const textId = `${ids}-text`;

  useEffect(() => headingRef.current?.focus(), []);
  // The section on screen is where a resumed intake picks up.
  useEffect(() => setSection(section.id), [setSection, section.id]);

  function update(changed: Answer) {
    // Changes are saved by Continue or Back, so trying options out sends nothing.
    setAnswer(question.id, changed);
    if (isAnswered(question, changed)) setInvalid(false);
  }

  function toggle(optionId: string, checked: boolean) {
    const selected = new Set(answer.selected);
    if (checked) selected.add(optionId);
    else selected.delete(optionId);
    // Keep the questionnaire's option order.
    update({
      ...answer,
      selected: question.options.filter((o) => selected.has(o.id)).map((o) => o.id),
    });
  }

  function changeText(text: string) {
    // Single-select accepts one option or one custom response, not both.
    const selected = question.type === "single_select" && text.trim() ? [] : answer.selected;
    update({ selected, text });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (question.required && !isAnswered(question, answer)) {
      setInvalid(true);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      // Moving on only once this answer is confirmed means progress never outruns the server.
      await flush();
      navigate(
        next ? paths.question(submission.id, next.question.id) : paths.review(submission.id),
      );
    } catch (error) {
      setSaveError(
        error instanceof OfflineError
          ? "You’re offline. Your answer is kept here and will save when you’re back online."
          : "We couldn’t save your answer. It’s kept here, so try again in a moment.",
      );
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent>
        <form onSubmit={submit} noValidate>
          <p className="mb-3 text-eyebrow text-brand uppercase">
            {section.title}
            <span className="sr-only">, </span>
            <span className="ml-2 font-normal tracking-normal text-muted-foreground normal-case">
              Question {index + 1} of {steps.length}
            </span>
          </p>
          <fieldset aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}>
            <legend className="mb-2">
              <h1 id={headingId} ref={headingRef} tabIndex={-1} className="text-heading">
                {question.label}
              </h1>
            </legend>
            <p id={hintId} className="mb-6 text-muted-foreground">
              {!question.required && <strong className="font-semibold">Optional. </strong>}
              {instructions(question)}
            </p>

            {question.type === "multi_select" ? (
              <div className="grid gap-2">
                {question.options.map((option) => {
                  const id = `${ids}-${option.id}`;
                  return (
                    <Label key={option.id} htmlFor={id} className={optionRow}>
                      <Checkbox
                        id={id}
                        checked={answer.selected.includes(option.id)}
                        onCheckedChange={(checked) => toggle(option.id, checked === true)}
                        aria-invalid={invalid || undefined}
                      />
                      {option.label}
                    </Label>
                  );
                })}
              </div>
            ) : (
              <RadioGroup
                aria-labelledby={headingId}
                value={answer.selected[0] ?? ""}
                onValueChange={(value) => update({ selected: [value], text: "" })}
                className="gap-2"
              >
                {question.options.map((option) => {
                  const id = `${ids}-${option.id}`;
                  return (
                    <Label key={option.id} htmlFor={id} className={optionRow}>
                      <RadioGroupItem
                        id={id}
                        value={option.id}
                        aria-invalid={invalid || undefined}
                      />
                      {option.label}
                    </Label>
                  );
                })}
              </RadioGroup>
            )}

            {question.allow_free_text && (
              <div className="mt-5 grid gap-2">
                <Label htmlFor={textId} className="text-base">
                  Something else
                </Label>
                <Input
                  id={textId}
                  value={answer.text}
                  onChange={(event) => changeText(event.target.value)}
                  placeholder="In your own words"
                  autoComplete="off"
                  maxLength={2000}
                  className="h-12 bg-card"
                  aria-invalid={invalid || undefined}
                />
              </div>
            )}

            {invalid && (
              <p id={errorId} role="alert" className="mt-4 font-medium text-destructive">
                {question.type === "multi_select"
                  ? "Select at least one option"
                  : "Choose an option"}
                {question.allow_free_text ? ", or describe it in your own words." : " to continue."}
              </p>
            )}
          </fieldset>

          <div className="mt-8 flex items-center gap-3">
            {previous && (
              <Button asChild variant="outline" className="h-12 px-5">
                <Link
                  to={paths.question(submission.id, previous.question.id)}
                  // Save this page's changes without holding up the move back.
                  onClick={() => void flush().catch(() => {})}
                >
                  <ArrowLeft />
                  Back
                </Link>
              </Button>
            )}
            <Button type="submit" className="ml-auto h-12 px-6" disabled={saving}>
              {saving ? "Saving…" : next ? "Continue" : "Review answers"}
              {!saving && <ArrowRight />}
            </Button>
          </div>
          {saveError && (
            <p role="alert" className="mt-3 text-right text-hint text-destructive">
              {saveError}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
