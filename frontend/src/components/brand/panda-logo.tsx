import type { ComponentProps } from "react";

/** The along. panda mark. Decorative by default; pair it with visible text or pass a `title`. */
export function PandaLogo({ title, ...props }: ComponentProps<"svg"> & { title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      {...props}
    >
      {title && <title>{title}</title>}
      <g fill="#272325">
        <circle cx="13" cy="14" r="11" />
        <circle cx="51" cy="14" r="11" />
      </g>
      <ellipse cx="32" cy="35" rx="27" ry="25" fill="#fff9f9" stroke="#272325" strokeWidth="2" />
      <g fill="#272325">
        <ellipse cx="20" cy="32" rx="8" ry="10" transform="rotate(24 20 32)" />
        <ellipse cx="44" cy="32" rx="8" ry="10" transform="rotate(-24 44 32)" />
        <path d="M27 42Q32 38 37 42Q35 48 32 48Q29 48 27 42" />
      </g>
      <g fill="#fff9f9">
        <circle cx="22" cy="30" r="2.6" />
        <circle cx="42" cy="30" r="2.6" />
      </g>
      <path
        d="M32 47v3m0 0q-5 5-9 0m9 0q5 5 9 0"
        stroke="#272325"
        strokeWidth="1.7"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}
