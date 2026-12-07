// Geometry and entrance timeline for the climbing panda, ported from the welcome prototype's
// layout(), pose() and animate(). The scene is 500 units wide and its height follows the
// element's aspect ratio, so the full-height bamboo never stretches. The pole sits at
// x = 49..107 and never moves; only the panda's parts do.

export interface SceneLayout {
  /** Scene height in viewBox units. */
  height: number;
  scale: number;
  /** Where the panda rests. */
  endY: number;
  /** Where the entrance climb starts. */
  startY: number;
}

/** Offsets and angles for each rig part; zeros at `endY` are the resting pose. */
export interface PandaPose {
  y: number;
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
  return { height: sceneHeight, scale, endY, startY: endY - Math.min(300, sceneHeight * 0.34) };
}

const rest = { hand: 0, foot: 0, rear: 0, head: 0, tilt: 0, arm: 0, armX: 0, armY: 0 };

export function restPose(layout: SceneLayout): PandaPose {
  return { ...rest, y: layout.endY };
}

/** `transform` values keyed by the scene's `data-part` groups. */
export function poseTransforms(scale: number, pose: PandaPose): Record<string, string> {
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

const CLIMB = 2.15;
const STEPS = 3;
const SETTLE = 2.53;
const WAVE_END = 3.48;

/**
 * Pose `seconds` into the entrance, or `null` once it has finished. Three climbing steps:
 * the hand reaches down, the torso lowers while the foot stays planted, then the foot
 * re-grips. The arm then settles and the panda waves once.
 */
export function entrancePose(seconds: number, layout: SceneLayout): PandaPose | null {
  const { startY, endY, scale } = layout;
  if (seconds < CLIMB) {
    const progress = clamp(seconds / CLIMB) * STEPS;
    const step = Math.min(STEPS - 1, Math.floor(progress));
    const q = progress - step;
    const distance = (endY - startY) / STEPS;
    const reach = distance / scale;
    const bodyDrop = ease(clamp((q - 0.19) / 0.58));
    return {
      y: startY + distance * (step + bodyDrop),
      hand: reach * (ease(clamp(q / 0.32)) - bodyDrop),
      foot: reach * (ease(clamp((q - 0.56) / 0.44)) - bodyDrop),
      rear: reach * (ease(clamp((q - 0.42) / 0.48)) - bodyDrop),
      head: -2.8 * Math.sin(q * Math.PI),
      tilt: 3.7 * Math.sin(q * 2 * Math.PI),
      arm: 54 + 7 * Math.sin(q * 2 * Math.PI),
      armX: -12,
      armY: 7,
    };
  }
  if (seconds < SETTLE) {
    const f = ease(clamp((seconds - CLIMB) / (SETTLE - CLIMB)));
    return { ...rest, y: endY, arm: lerp(54, 0, f), armX: lerp(-12, 0, f), armY: lerp(7, 0, f) };
  }
  if (seconds < WAVE_END) {
    const q = (seconds - SETTLE) / (WAVE_END - SETTLE);
    return {
      ...rest,
      y: endY,
      head: 1.5 * Math.sin(q * Math.PI),
      arm: -13 * Math.sin(q * 4 * Math.PI) * Math.sin(q * Math.PI),
    };
  }
  return null;
}
