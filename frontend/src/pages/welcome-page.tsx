import { ArrowRight } from "lucide-react";

import { BambooTrack } from "@/components/brand/bamboo-progress";
import { Button } from "@/components/ui/button";

export function WelcomePage() {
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
      >
        Let’s begin
        <ArrowRight className="size-5" strokeWidth={1.8} />
      </Button>
      <p className="mt-4 text-hint text-muted-foreground">One question at a time.</p>
    </>
  );
}
