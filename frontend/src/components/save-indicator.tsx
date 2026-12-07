import { Check, CircleAlert, CloudOff, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { SaveState } from "@/lib/autosave";

type View = { icon: ReactNode; text: string; className?: string };

const views: Record<Exclude<SaveState["status"], "idle">, View> = {
  saving: { icon: <LoaderCircle className="size-4 animate-spin" />, text: "Saving…" },
  retrying: { icon: <LoaderCircle className="size-4 animate-spin" />, text: "Trying again…" },
  saved: {
    icon: <Check className="size-4 text-bamboo" />,
    text: "Saved",
    className: "animate-out fade-out fill-mode-forwards delay-2000 duration-700",
  },
  offline: { icon: <CloudOff className="size-4" />, text: "Offline" },
  error: {
    icon: <CircleAlert className="size-4" />,
    text: "Not saved",
    className: "text-destructive",
  },
};

// Screen readers only hear about offline and failed saves, not every routine save.
export function SaveIndicator({ save, onRetry }: { save: SaveState; onRetry: () => void }) {
  const view = save.status === "idle" ? null : views[save.status];
  return (
    <div className="flex items-center gap-2">
      {view && (
        <span aria-hidden className={`flex items-center gap-1.5 ${view.className ?? ""}`}>
          {view.icon}
          {view.text}
        </span>
      )}
      {save.status === "error" && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
      <span role="status" className="sr-only">
        {save.status === "offline"
          ? "You’re offline. Your answers will save when you’re back online."
          : save.status === "error"
            ? "Your latest changes couldn’t be saved."
            : ""}
      </span>
    </div>
  );
}
