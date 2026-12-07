import { useId, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

interface Size {
  width: number;
  height: number;
}

// Ported from the welcome prototype's layout(). The scene is 500 units wide and its height
// follows the element's aspect ratio, so the full-height bamboo never stretches. The pole
// sits at x = 49..107; endY is where the panda rests.
function layoutScene({ width, height }: Size) {
  const sceneHeight = (500 * height) / width;
  const scale = Math.min(1.02, (sceneHeight - 36) / 680);
  return { height: sceneHeight, scale, endY: sceneHeight * 0.53 - scale * 350 };
}

/**
 * Desktop artwork: a fixed, full-height bamboo stalk with the panda gripping it in its
 * resting pose. Rear paws pass behind the stalk and gripping paws in front of it.
 * Decorative only; progress must also be conveyed in text.
 */
export function BambooScene({ className }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  // Gradient and pattern ids must be unique per instance.
  const uid = useId().replace(/[^\w-]/g, "");
  const ref = (name: string) => `${uid}-${name}`;
  const url = (name: string) => `url(#${ref(name)})`;

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (!width || !height) return;
      setSize((previous) =>
        previous && Math.abs(previous.width - width) < 1 && Math.abs(previous.height - height) < 1
          ? previous
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  const layout = size && layoutScene(size);
  const height = layout?.height ?? 780;
  // The panda is drawn in the reference's own coordinates, then placed on the pole.
  const body =
    layout && `translate(${78 * (1 - layout.scale)} ${layout.endY}) scale(${layout.scale})`;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 500 ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("block size-full overflow-hidden", className)}
    >
      <defs>
        <linearGradient id={ref("stem")} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#afb37e" />
          <stop offset=".74" stopColor="#a4a96f" />
          <stop offset="1" stopColor="#90965d" />
        </linearGradient>
        <linearGradient id={ref("node")} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#e4e6b9" />
          <stop offset="1" stopColor="#c6cb91" />
        </linearGradient>
        <linearGradient id={ref("fur")} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#282425" />
          <stop offset="1" stopColor="#302a2b" />
        </linearGradient>
        <linearGradient id={ref("white")} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#fffafa" />
          <stop offset="1" stopColor="#f5eeee" />
        </linearGradient>
        <pattern
          id={ref("bamboo")}
          patternUnits="userSpaceOnUse"
          width="64"
          height="206"
          x="48"
          y="-30"
        >
          <rect width="64" height="206" fill={url("stem")} />
          <rect x="-1" y="0" width="66" height="15" rx="7" fill={url("node")} />
          <path
            d="M2 17Q31 23 62 17"
            fill="none"
            stroke="#747b4b"
            strokeOpacity=".25"
            strokeWidth="4"
          />
        </pattern>
      </defs>

      {layout && (
        <>
          <ellipse
            cx="261"
            cy={layout.endY + layout.scale * 355}
            rx="232"
            ry={layout.scale * 267}
            className="fill-rose"
            opacity=".52"
          />
          <ellipse
            cx="256"
            cy={layout.endY + layout.scale * 627}
            rx={layout.scale * 120}
            ry="11"
            fill="#a96c8420"
          />
        </>
      )}

      {body && (
        <g data-part="behind" transform={body}>
          <g data-part="rear">
            <path
              d="M54 448C20 447 5 470 9 501C12 526 30 547 53 559L83 549 83 453Z"
              fill={url("fur")}
            />
          </g>
        </g>
      )}

      <rect x="49" y="-2" width="58" height={height + 4} fill={url("bamboo")} />
      <g
        className="fill-bamboo"
        transform={`translate(0 ${Math.max(0, height * 0.07 - 40)})`}
        data-part="leaves"
      >
        <path d="M106 100Q131 60 162 47" className="fill-none stroke-bamboo" strokeWidth="5" />
        <path d="M134 76Q119 28 158 12Q161 51 134 76Z" />
        <path d="M140 69Q184 39 216 62Q185 83 140 69Z" />
        <path d="M143 72Q187 80 192 112Q155 104 143 72Z" />
      </g>

      {body && (
        <g data-part="front" transform={body}>
          <g data-part="torso">
            <path
              d="M104 309C142 305 183 309 236 322C284 327 312 359 310 421L304 478C303 530 268 564 223 577C168 588 113 560 93 516L95 364Z"
              fill={url("fur")}
            />
            <path
              d="M112 406C133 378 174 374 206 390C248 411 283 452 292 495C305 536 269 562 225 575C188 584 143 565 112 543Z"
              fill={url("white")}
              stroke="#272325"
              strokeWidth="2.5"
            />
            <path d="M276 464Q309 531 250 562Q270 541 270 511Z" fill="#e8dfe2" opacity=".55" />
            <g data-part="arm">
              <path
                d="M274 356C313 352 341 328 363 309C382 291 406 296 416 314C427 335 415 368 391 396C368 423 336 438 302 440L268 407Z"
                fill={url("fur")}
              />
              <g fill="#b88392">
                <ellipse cx="387" cy="336" rx="16" ry="12" transform="rotate(28 387 336)" />
                <ellipse cx="382" cy="313" rx="5.1" ry="5.6" />
                <ellipse cx="398" cy="315" rx="5.4" ry="6" />
                <ellipse cx="410" cy="328" rx="4.6" ry="5.5" />
              </g>
            </g>
            <g data-part="head">
              <path
                d="M110 185C88 162 98 131 111 111C129 83 157 79 183 91C206 102 216 122 217 145Z"
                fill={url("fur")}
              />
              <path
                d="M285 153C310 125 339 126 365 146C397 169 404 198 386 223C379 234 368 241 354 249Z"
                fill={url("fur")}
              />
              <path
                d="M105 201C125 159 168 136 212 135C275 132 338 169 357 224C372 269 354 315 321 348C288 381 235 383 192 374C144 363 107 335 101 289C96 259 94 225 105 201Z"
                fill={url("white")}
                stroke="#272325"
                strokeWidth="3.7"
              />
              <path
                d="M184 190C209 197 218 222 201 249C185 276 157 283 137 267C115 249 119 224 135 205C150 187 169 184 184 190Z"
                fill={url("fur")}
              />
              <path
                d="M284 214C309 215 327 244 328 271C330 294 314 311 293 309C269 307 253 283 252 260C249 235 262 216 284 214Z"
                fill={url("fur")}
              />
              <circle cx="179" cy="227" r="8.5" fill="#fffafa" />
              <circle cx="282" cy="251" r="8.5" fill="#fffafa" />
              <path
                d="M206 279Q216 274 230 281Q236 285 229 293Q221 303 214 296Q204 290 206 279"
                fill="#272325"
              />
              <path
                d="M218 297L213 306M213 306Q197 321 188 302M213 306Q226 325 238 313"
                fill="none"
                stroke="#272325"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </g>
          </g>
          <g data-part="hand">
            <path
              d="M51 316C79 313 98 326 104 347C114 373 91 390 71 397C62 401 55 411 51 422C23 413 10 390 12 365C14 342 29 326 51 316Z"
              fill={url("fur")}
            />
          </g>
          <g data-part="foot">
            <path
              d="M67 515C84 494 115 482 146 479C184 475 217 493 229 523C240 550 226 575 200 580C169 584 154 599 126 610C96 624 68 605 61 581C54 558 54 536 67 515Z"
              fill={url("fur")}
            />
          </g>
        </g>
      )}
    </svg>
  );
}
