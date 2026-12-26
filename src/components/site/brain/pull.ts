import { luck } from "../harvest/math";
import type { Web } from "./web";

/** How much harder a link pulls while someone holds one of its ends, and how much every dot wants to stay home. */
const GRIP = 48;
const HOME = 1.5;

/** Lets someone drag a dot. The dots it links to come along, the ones with few other links the most, and then they all settle. */
export function createPull({ count, beside }: Web) {
  /** How far each dot is from home, how fast it's going, and how much of the drag it follows. */
  const [x, y, vx, vy, follows] = Array.from({ length: 5 }, () => new Float32Array(count));
  const stiff = Float32Array.from({ length: count }, (_, i) => 90 + 80 * luck(i, 1));
  let held = -1;
  let [dx, dy] = [0, 0];
  let moving = false;

  return {
    x,
    y,
    grab(dot: number) {
      held = dot;
      [dx, dy] = [x[dot], y[dot]];
      moving = true;
      follows.fill(0);
      follows[dot] = 1;
      const near = new Set(beside[dot]);
      for (const other of beside[dot]) for (const next of beside[other]) near.add(next);
      near.delete(dot);
      // Each one goes where its links pull it. A few rounds is enough for them to agree.
      for (let round = 0; round < 6; round++) {
        for (const i of near) {
          let [sum, weight] = [0, HOME];
          for (const j of beside[i]) {
            const pull = j === dot ? GRIP : 1;
            sum += pull * follows[j];
            weight += pull;
          }
          follows[i] = sum / weight;
        }
      }
    },
    /** How far the held dot is from home by now. */
    move(toX: number, toY: number) {
      [dx, dy] = [toX, toY];
    },
    drop() {
      held = -1;
    },
    holding: () => held,
    /** Puts every dot where it's headed at once, for anyone who asked for less motion. */
    jump() {
      for (let i = 0; i < count; i++) [x[i], y[i]] = held < 0 ? [0, 0] : [follows[i] * dx, follows[i] * dy];
    },
    /** Returns whether anything is still moving. */
    step(dt: number) {
      if (!moving) return false;
      const turns = Math.ceil(dt / 0.008);
      const t = dt / turns;
      let most = 0;
      for (let turn = 0; turn < turns; turn++) {
        for (let i = 0; i < count; i++) {
          if (i === held) {
            [vx[i], vy[i]] = [((dx - x[i]) / t) * 0.5, ((dy - y[i]) / t) * 0.5];
            [x[i], y[i]] = [dx, dy];
            continue;
          }
          const [goalX, goalY] = held < 0 ? [0, 0] : [follows[i] * dx, follows[i] * dy];
          const drag = 1.05 * Math.sqrt(stiff[i]);
          vx[i] += ((goalX - x[i]) * stiff[i] - vx[i] * drag) * t;
          vy[i] += ((goalY - y[i]) * stiff[i] - vy[i] * drag) * t;
          x[i] += vx[i] * t;
          y[i] += vy[i] * t;
          most = Math.max(most, Math.abs(x[i]), Math.abs(y[i]), Math.abs(vx[i]) * 0.1, Math.abs(vy[i]) * 0.1);
        }
      }
      if (held < 0 && most < 0.02) {
        for (const all of [x, y, vx, vy]) all.fill(0);
        moving = false;
      }
      return moving;
    },
  };
}
