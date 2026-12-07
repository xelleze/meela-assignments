import { useEffect, useRef, type ReactNode } from "react";
import { Outlet, useLocation, useMatch } from "react-router";

import { BambooProgress } from "@/components/brand/bamboo-progress";
import { BambooScene } from "@/components/brand/bamboo-scene";
import { BrandHeader } from "@/components/brand/brand-header";
import { IntakeProvider, useIntake } from "@/components/intake-provider";
import { SaveIndicator } from "@/components/save-indicator";
import { cn } from "@/lib/utils";

interface AppFrameProps {
  children: ReactNode;
  /** Context label beside the wordmark. */
  descriptor?: string;
  /** Header slot opposite the logo, reserved for the autosave indicator. */
  status?: ReactNode;
  /** Intake progress; omit where there is none (welcome), `null` while an intake loads. */
  progress?: { value: number; label: string } | null;
  /** Play the desktop panda's climb-down entrance when the frame first mounts. */
  entrance?: boolean;
}

/**
 * Shared page frame: brand header, content column and the full-height bamboo artwork.
 * Phones get horizontal bamboo progress above the content instead of the side artwork.
 */
export function AppFrame({ children, descriptor, status, progress, entrance }: AppFrameProps) {
  // Each page starts at the top, both in the desktop scroll area and on phones.
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    // From md up the screen is exactly the window height and long content scrolls inside
    // <main>, so the artwork keeps one size on every page. Phones scroll the page as usual.
    <div className="min-h-svh p-(--frame-gap) md:h-svh">
      <div className="relative isolate flex min-h-[calc(100svh_-_2*var(--frame-gap))] flex-col overflow-clip rounded-screen bg-background p-(--pad) shadow-screen [--pad:clamp(20px,4vw,64px)] md:h-full md:min-h-0">
        <BrandHeader descriptor={descriptor} status={status} />
        <div className="relative z-10 flex flex-1 flex-col md:min-h-0 md:w-[49%] md:max-w-155">
          {progress && (
            <BambooProgress className="mt-6" value={progress.value} label={progress.label} />
          )}
          {/* Side padding keeps focus rings and the card shadow inside the scroll area; the
              edges fade so scrolled content doesn't end in a hard cut. */}
          <main
            ref={mainRef}
            className="scrollbar-subtle flex flex-1 flex-col justify-center-safe py-9 md:-mx-3 md:min-h-0 md:overflow-y-auto md:px-3 md:py-8 md:[mask-image:linear-gradient(transparent,#000_1.5rem,#000_calc(100%_-_1.5rem),transparent)]"
          >
            {children}
          </main>
        </div>
        {/* The artwork is centred in the space beside the content column (same width maths as
            the column above), capped so it stays in proportion with the text on big monitors. */}
        <div className="pointer-events-none absolute inset-y-0 right-0 left-[calc(var(--pad)_+_min((100%_-_2*var(--pad))*0.49,38.75rem))] -z-10 hidden justify-center md:flex">
          {/* During the intake the panda is small and hugs the stalk, which leaves the right of
              the scene empty, so the scene slides over to keep stalk and panda centred. */}
          <div
            className={cn(
              "size-full max-w-160 transition-transform duration-900 ease-in-out",
              progress !== undefined && "translate-x-[18%]",
            )}
          >
            <BambooScene
              entrance={entrance}
              progress={progress === null ? null : progress?.value}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Layout route: pages render into one frame, so the header and artwork stay mounted while
 * the route changes. The intake in the URL is loaded here so the frame can show its progress.
 */
export function AppLayout() {
  const submissionId = useMatch("/intake/:submissionId/*")?.params.submissionId;
  return (
    <IntakeProvider submissionId={submissionId}>
      <IntakeFrame />
    </IntakeProvider>
  );
}

function IntakeFrame() {
  // The entrance belongs to the welcome page; intake pages place the panda by progress.
  const { pathname } = useLocation();
  const intake = useIntake();
  const submitted = intake.status === "ready" && intake.submission.status === "completed";
  const progress =
    intake.status === "idle"
      ? undefined
      : intake.status === "ready"
        ? {
            value: submitted ? 1 : intake.progress.value,
            label: submitted
              ? "Intake submitted"
              : `${intake.progress.answered} of ${intake.progress.total} required questions answered`,
          }
        : null;
  return (
    <AppFrame
      entrance={pathname === "/"}
      descriptor={intake.status === "idle" ? undefined : "Therapy intake"}
      status={
        intake.status === "ready" &&
        !submitted && (
          // A manual retry that fails again shows up in the indicator itself.
          <SaveIndicator save={intake.save} onRetry={() => void intake.flush().catch(() => {})} />
        )
      }
      progress={progress}
    >
      <Outlet />
    </AppFrame>
  );
}
