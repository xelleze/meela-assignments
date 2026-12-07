import { PandaLogo } from "@/components/brand/panda-logo";
import { cn } from "@/lib/utils";

const stalk =
  "absolute inset-y-0 left-0 rounded-full bg-[image:repeating-linear-gradient(90deg,var(--bamboo)_0_46px,var(--bamboo-node)_46px_49px)]";

const toPercent = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100);

/**
 * Decorative horizontal bamboo with the miniature panda at `value` (0 to 1). The panda
 * moves only when `value` changes. Pair it with text, or use `BambooProgress`.
 */
export function BambooTrack({ value, className }: { value: number; className?: string }) {
  const percent = toPercent(value);
  return (
    <div aria-hidden="true" className={cn("relative mx-4 h-9", className)}>
      <div className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2">
        <div className={cn(stalk, "right-0 opacity-35")} />
        <div
          className={cn(stalk, "transition-[width] duration-500 ease-out")}
          style={{ width: `${percent}%` }}
        />
      </div>
      <PandaLogo
        className="absolute top-1/2 size-8 -translate-1/2 transition-[left] duration-500 ease-out"
        style={{ left: `${percent}%` }}
      />
    </div>
  );
}

interface BambooProgressProps {
  /** Completion from 0 to 1. */
  value: number;
  /** Text equivalent, always visible, e.g. "Question 2 of 6". */
  label: string;
  className?: string;
}

/**
 * Intake progress. On phones the bamboo track shows it graphically; from `md` up the bamboo
 * is the side artwork, so only the text remains here.
 */
export function BambooProgress({ value, label, className }: BambooProgressProps) {
  return (
    <div
      role="progressbar"
      aria-label="Intake progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={toPercent(value)}
      aria-valuetext={label}
      className={cn("flex flex-col gap-2", className)}
    >
      <BambooTrack value={value} className="md:hidden" />
      <p className="text-hint text-muted-foreground">{label}</p>
    </div>
  );
}
