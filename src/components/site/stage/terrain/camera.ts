// World units are kilometers on Hangar's chart plane: x east, y north. The map is always seen from straight above.
export type Spot = [number, number];

export type Camera = {
  /** Point on the ground that the camera looks down on. */
  target: Spot;
  /** Height above the ground. */
  distance: number;
  /** Compass heading in degrees. */
  heading: number;
  /** Focal length as a multiple of the viewport's reference size. */
  focal: number;
  /** Where the target sits on screen, 0 to 1 from the top left. */
  anchor: [number, number];
};

export type Viewport = { width: number; height: number; unit: number };

export type Projection = {
  target: Spot;
  center: [number, number];
  /** CSS pixels per kilometer. */
  scale: number;
  sin: number;
  cos: number;
};

export function projection({ target, distance, heading, focal, anchor }: Camera, view: Viewport): Projection {
  const angle = (heading * Math.PI) / 180;
  return {
    target,
    center: [anchor[0] * view.width, anchor[1] * view.height],
    scale: (focal * view.unit) / distance,
    sin: Math.sin(angle),
    cos: Math.cos(angle),
  };
}

/** World position to CSS pixels. The map's shader does the same thing backwards. */
export function toScreen({ target, center, scale, sin, cos }: Projection, [x, y]: Spot) {
  const [dx, dy] = [x - target[0], y - target[1]];
  return { x: center[0] + (dx * cos - dy * sin) * scale, y: center[1] - (dx * sin + dy * cos) * scale };
}
