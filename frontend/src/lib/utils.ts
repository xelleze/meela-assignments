import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Our text tokens (styles.css) are font sizes, so `text-heading` must replace a component's
// default `text-lg` rather than be mistaken for a colour and lose to it.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["wordmark", "eyebrow", "display", "heading", "lead", "hint"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
