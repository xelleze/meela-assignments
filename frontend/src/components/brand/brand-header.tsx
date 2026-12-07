import type { ReactNode } from "react";

import { PandaLogo } from "@/components/brand/panda-logo";

interface BrandHeaderProps {
  /** Optional context label shown beside the wordmark, e.g. "Therapy intake". */
  descriptor?: string;
  /** Right-hand slot reserved for the autosave status. */
  status?: ReactNode;
}

export function BrandHeader({ descriptor, status }: BrandHeaderProps) {
  return (
    <header className="relative z-10 flex min-h-11 items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <PandaLogo className="size-9 shrink-0 md:size-11" />
        <span className="text-wordmark">along.</span>
        {descriptor && (
          <span className="ml-1 hidden border-l border-input pl-4 text-hint text-muted-foreground sm:inline">
            {descriptor}
          </span>
        )}
      </div>
      {status && <div className="flex items-center text-hint text-muted-foreground">{status}</div>}
    </header>
  );
}
