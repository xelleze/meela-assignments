import type { ReactNode } from "react";
import { Outlet, useLocation, useMatch } from "react-router";

import { BambooProgress } from "@/components/brand/bamboo-progress";
import { BambooScene } from "@/components/brand/bamboo-scene";
import { BrandHeader } from "@/components/brand/brand-header";
import { IntakeProvider, useIntake } from "@/components/intake-provider";

interface AppFrameProps {
  children: ReactNode;
  /** Context label beside the wordmark. */
  descriptor?: string;
  /** Header slot opposite the logo, reserved for the autosave indicator. */
  status?: ReactNode;
  /** Intake progress; omit where there is none, e.g. on the welcome page. */
  progress?: { value: number; label: string };
  /** Play the desktop panda's climb-down entrance when the frame first mounts. */
  entrance?: boolean;
}

/**
 * Shared page frame: brand header, content column and the full-height bamboo artwork.
 * Phones get horizontal bamboo progress above the content instead of the side artwork.
 */
export function AppFrame({ children, descriptor, status, progress, entrance }: AppFrameProps) {
  return (
    <div className="min-h-svh p-(--frame-gap)">
      <div className="relative isolate flex min-h-[calc(100svh_-_2*var(--frame-gap))] flex-col overflow-clip rounded-screen bg-background p-[clamp(20px,4vw,64px)] shadow-screen">
        <BrandHeader descriptor={descriptor} status={status} />
        <div className="relative z-10 flex flex-1 flex-col md:w-[49%] md:max-w-155">
          {progress && (
            <BambooProgress className="mt-6" value={progress.value} label={progress.label} />
          )}
          <main className="flex flex-1 flex-col justify-center py-9 md:py-14">{children}</main>
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-[2%] -z-10 hidden w-[46%] md:block">
          {/* Long pages scroll past the artwork, so it stays on the visible part of the screen. */}
          <div className="sticky top-0 h-svh max-h-full">
            <BambooScene entrance={entrance} />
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
  // The entrance belongs to the welcome page; other pages open with the panda at rest.
  const { pathname } = useLocation();
  const intake = useIntake();
  const progress =
    intake.status === "ready"
      ? {
          value: intake.progress.value,
          label: `${intake.progress.answered} of ${intake.progress.total} questions answered`,
        }
      : undefined;
  return (
    <AppFrame
      entrance={pathname === "/"}
      descriptor={intake.status === "idle" ? undefined : "Therapy intake"}
      progress={progress}
    >
      <Outlet />
    </AppFrame>
  );
}
