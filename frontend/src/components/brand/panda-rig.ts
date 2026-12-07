// Geometry and motion for the climbing panda, ported from the welcome prototype's layout(),
// pose() and animate(). The scene is 500 units wide and its height follows the element's
// aspect ratio, so the full-height bamboo never stretches. The pole sits at x = 49..107 and
// never moves; only the panda's parts do.

export interface SceneLayout {
  /** Element width in pixels; viewBox units only change when it does. */
  width: number;
  /** Scene height in viewBox units. */
  height: number;
  /** Panda scale on the welcome page. */
  scale: number;
  /** Where the panda rests on the welcome page. */
  endY: number;
  /** Where the entrance climb starts. */
  startY: number;
}

/** Offsets and angles for each rig part; zeros are the resting pose. */
export interface PandaPose {
  y: number;
  /** Size relative to the welcome panda; the intake uses a smaller, quieter panda. */
  zoom: number;
  hand: number;
  foot: number;
  rear: number;
  head: number;
  tilt: number;
  arm: number;
  armX: number;
  armY: number;
}

export function layoutScene(width: number, height: number): SceneLayout {
  const sceneHeight = (500 * height) / width;
  const scale = Math.min(1.02, (sceneHeight - 36) / 680);
  const endY = sceneHeight * 0.53 - scale * 350;
  const startY = endY - Math.min(300, sceneHeight * 0.34);
  return { width, height: sceneHeight, scale, endY, startY };
}

const still = { hand: 0, foot: 0, rear: 0, head: 0, tilt: 0, arm: 0, armX: 0, armY: 0 };

/** The welcome page's resting pose. */
export function restPose(layout: SceneLayout): PandaPose {
  return { ...still, zoom: 1, y: layout.endY };
}

const INTAKE_ZOOM = 0.6;
// Panda extent in its own coordinates: ears at y ≈ 80, shadow at y ≈ 640.
const TOP = 80;
const BOTTOM = 640;
const MARGIN = 16;

/** Intake pose: the panda climbs from the top of the stalk (0) to the bottom (1). */
export function progressPose(layout: SceneLayout, progress: number): PandaPose {
  const scale = layout.scale * INTAKE_ZOOM;
  const top = MARGIN - scale * TOP;
  const bottom = Math.max(top, layout.height - MARGIN - scale * BOTTOM);
  return { ...still, zoom: INTAKE_ZOOM, y: lerp(top, bottom, clamp(progress)) };
}

/** `transform` values keyed by the scene's `data-part` groups. */
export function poseTransforms(layout: SceneLayout, pose: PandaPose): Record<string, string> {
  const scale = layout.scale * pose.zoom;
  const body = `translate(${78 * (1 - scale)} ${pose.y}) scale(${scale})`;
  return {
    front: body,
    behind: body,
    torso: `rotate(${pose.tilt} 105 400)`,
    head: `rotate(${pose.head} 205 300)`,
    arm: `translate(${pose.armX} ${pose.armY}) rotate(${pose.arm} 291 407)`,
    hand: `translate(0 ${pose.hand})`,
    foot: `translate(0 ${pose.foot})`,
    rear: `translate(0 ${pose.rear})`,
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * One climbing step from `fromY` to `toY` at phase `q` (0 to 1): the hand reaches first, the
 * torso follows while the foot stays planted, then the foot re-grips. Works up or down.
 */
function climbStep(q: number, fromY: number, toY: number, scale: number) {
  const distance = toY - fromY;
  const reach = distance / scale;
  const bodyMove = ease(clamp((q - 0.19) / 0.58));
  return {
    y: fromY + distance * bodyMove,
    hand: reach * (ease(clamp(q / 0.32)) - bodyMove),
    foot: reach * (ease(clamp((q - 0.56) / 0.44)) - bodyMove),
    rear: reach * (ease(clamp((q - 0.42) / 0.48)) - bodyMove),
    head: -2.8 * Math.sin(q * Math.PI),
    tilt: 3.7 * Math.sin(q * 2 * Math.PI),
  };
}

const CLIMB = 2.15;
const STEPS = 3;
const SETTLE = 2.53;
const WAVE_END = 3.48;

/**
 * Pose `seconds` into the welcome entrance, or `null` once it has finished: three climbing
 * steps down the stalk, then the arm settles and the panda waves once.
 */
export function entrancePose(seconds: number, layout: SceneLayout): PandaPose | null {
  const { startY, endY, scale } = layout;
  if (seconds < CLIMB) {
    const progress = clamp(seconds / CLIMB) * STEPS;
    const step = Math.min(STEPS - 1, Math.floor(progress));
    const q = progress - step;
    const distance = (endY - startY) / STEPS;
    const fromY = startY + distance * step;
    return {
      ...climbStep(q, fromY, fromY + distance, scale),
      zoom: 1,
      arm: 54 + 7 * Math.sin(q * 2 * Math.PI),
      armX: -12,
      armY: 7,
    };
  }
  if (seconds < SETTLE) {
    const f = ease(clamp((seconds - CLIMB) / (SETTLE - CLIMB)));
    return {
      ...restPose(layout),
      arm: lerp(54, 0, f),
      armX: lerp(-12, 0, f),
      armY: lerp(7, 0, f),
    };
  }
  if (seconds < WAVE_END) {
    const q = (seconds - SETTLE) / (WAVE_END - SETTLE);
    return {
      ...restPose(layout),
      head: 1.5 * Math.sin(q * Math.PI),
      arm: -13 * Math.sin(q * 4 * Math.PI) * Math.sin(q * Math.PI),
    };
  }
  return null;
}

const MOVE = 0.9;

/**
 * Pose `seconds` into a single climbing step between two poses, or `null` once it has
 * finished. Used when progress changes; any leftover limb offsets in `from` fade out.
 */
export function movePose(
  seconds: number,
  from: PandaPose,
  to: PandaPose,
  layout: SceneLayout,
): PandaPose | null {
  const q = seconds / MOVE;
  if (q >= 1) return null;
  const f = ease(q);
  const zoom = lerp(from.zoom, to.zoom, f);
  const step = climbStep(q, from.y, to.y, layout.scale * zoom);
  return {
    ...step,
    zoom,
    hand: step.hand + from.hand * (1 - f),
    foot: step.foot + from.foot * (1 - f),
    rear: step.rear + from.rear * (1 - f),
    head: step.head + from.head * (1 - f),
    tilt: step.tilt + from.tilt * (1 - f),
    arm: lerp(from.arm, to.arm, f),
    armX: lerp(from.armX, to.armX, f),
    armY: lerp(from.armY, to.armY, f),
  };
}

/** Whether two poses put the panda in the same place, so no move is needed. */
export function samePlace(a: PandaPose, b: PandaPose) {
  return Math.abs(a.y - b.y) < 0.5 && Math.abs(a.zoom - b.zoom) < 0.001;
}
