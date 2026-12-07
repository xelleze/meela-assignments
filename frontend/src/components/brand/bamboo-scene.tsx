import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  entrancePose,
  layoutScene,
  movePose,
  poseTransforms,
  progressPose,
  restPose,
  samePlace,
  type PandaPose,
  type SceneLayout,
} from "@/components/brand/panda-rig";
import { cn } from "@/lib/utils";

interface Size {
  width: number;
  height: number;
}

function applyPose(svg: SVGSVGElement, layout: SceneLayout, pose: PandaPose) {
  for (const [part, transform] of Object.entries(poseTransforms(layout, pose))) {
    for (const group of svg.querySelectorAll(`[data-part="${part}"]`)) {
      group.setAttribute("transform", transform);
    }
  }
}

interface BambooSceneProps {
  /** Play the climb-down entrance once on mount (skipped for reduced motion). */
  entrance?: boolean;
  /**
   * Intake progress from 0 to 1, which places a smaller panda along the stalk. Omit for the
   * welcome pose; `null` (still loading) keeps the current pose, or hides a panda not yet shown.
   */
  progress?: number | null;
  className?: string;
}

/**
 * Desktop artwork: a fixed, full-height bamboo stalk with the panda gripping it. Rear paws
 * pass behind the stalk and gripping paws in front of it. Decorative only; progress must
 * also be conveyed in text.
 */
export function BambooScene({ entrance = false, progress, className }: BambooSceneProps) {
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

  // While an intake loads, hold on to the last known position instead of jumping around.
  const [held, setHeld] = useState(progress);
  if (progress !== null && progress !== held) setHeld(progress);

  const layout = useMemo(() => size && layoutScene(size.width, size.height), [size]);
  const target = useMemo(() => {
    if (!layout || held === null) return null;
    return held === undefined ? restPose(layout) : progressPose(layout, held);
  }, [layout, held]);

  // Poses are written directly to the SVG so motion never re-renders React.
  const shown = useRef<{ layout: SceneLayout; pose: PandaPose } | null>(null);
  const played = useRef(false);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !layout || !target) return;
    const show = (pose: PandaPose) => {
      applyPose(svg, layout, pose);
      shown.current = { layout, pose };
    };
    // A small size change (a taller page, a scrollbar appearing) keeps the shown pose, converted
    // so the panda stays at the same on-screen position and size; a real resize jumps.
    const previous = shown.current;
    const ratio = previous ? previous.layout.width / layout.width : 0;
    const from = !previous
      ? null
      : previous.layout === layout
        ? previous.pose
        : Math.abs(ratio - 1) < 0.1
          ? {
              ...previous.pose,
              y: previous.pose.y * ratio,
              zoom: (previous.pose.zoom * previous.layout.scale * ratio) / layout.scale,
            }
          : null;
    const startEntrance = entrance && !played.current;
    if (startEntrance) played.current = true;

    // Progress changes take one climbing step. A width change, reduced motion or a freshly
    // opened intake (nothing seen to move from) puts the panda straight in place.
    const timeline = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? null
      : startEntrance
        ? (seconds: number) => entrancePose(seconds, layout)
        : from && !samePlace(from, target) && (played.current || from.zoom !== 1)
          ? (seconds: number) => movePose(seconds, from, target, layout)
          : null;
    if (!timeline) {
      show(target);
      return;
    }

    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const pose = timeline((now - start) / 1000);
      show(pose ?? target);
      if (pose) frame = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [layout, target, entrance]);

  const height = layout?.height ?? 780;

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

      {/* Fixed backdrop for the welcome pose; it fades out once the panda starts climbing. */}
      {layout && (
        <ellipse
          cx="261"
          cy={layout.endY + layout.scale * 355}
          rx="232"
          ry={layout.scale * 267}
          className="fill-rose transition-opacity duration-700"
          style={{ opacity: held === undefined ? 0.52 : 0 }}
        />
      )}
      {/* The ground shadow marks where the welcome panda comes to rest. */}
      {layout && held === undefined && (
        <ellipse
          cx="256"
          cy={layout.endY + layout.scale * 627}
          rx={layout.scale * 120}
          ry="11"
          fill="#a96c8420"
        />
      )}

      {target && (
        <g data-part="behind">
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

      {target && (
        <g data-part="front">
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
