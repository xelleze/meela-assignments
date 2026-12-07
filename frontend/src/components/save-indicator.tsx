import { Check, CircleAlert, CloudOff, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { SaveState } from "@/lib/autosave";
import { cn } from "@/lib/utils";

interface SaveIndicatorProps {
  save: SaveState;
  onRetry: () => void;
}

/**
 * Header save status; nothing shows while changes are only on the page. Routine "Saving…" and "Saved" changes are visual only, so screen
 * readers aren't interrupted on every answer; they hear about offline and failed saves.
 */
export function SaveIndicator({ save, onRetry }: SaveIndicatorProps) {
  // "Saved" confirms a save briefly, then fades so the header stays calm.
  const [faded, setFaded] = useState(false);
  const [status, setStatus] = useState(save.status);
  if (save.status !== status) {
    setStatus(save.status);
    setFaded(false);
  }
  useEffect(() => {
    if (save.status !== "saved") return;
    const timer = setTimeout(() => setFaded(true), 2000);
    return () => clearTimeout(timer);
  }, [save.status]);

  const announcement =
    save.status === "offline"
      ? "You’re offline. Your answers will save when you’re back online."
      : save.status === "error"
        ? "Your latest changes couldn’t be saved."
        : "";

  return (
    <div className="flex items-center gap-2">
      {save.status === "saving" && (
        <span className="flex items-center gap-1.5">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Saving…
        </span>
      )}
      {save.status === "retrying" && (
        <span className="flex items-center gap-1.5">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          Trying again…
        </span>
      )}
      {save.status === "saved" && (
        <span
          className={cn(
            "flex items-center gap-1.5 transition-opacity duration-700",
            faded && "opacity-0",
          )}
        >
          <Check aria-hidden className="size-4 text-bamboo" />
          Saved
        </span>
      )}
      {save.status === "offline" && (
        <span className="flex items-center gap-1.5" aria-hidden>
          <CloudOff className="size-4" />
          Offline
        </span>
      )}
      {save.status === "error" && (
        <>
          <span className="flex items-center gap-1.5 text-destructive" aria-hidden>
            <CircleAlert className="size-4" />
            Not saved
          </span>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </>
      )}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
