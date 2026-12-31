import { decision as words } from "@/content/medevac";
import { placeIds, plotPlan, plotWays } from "./planPlot";
import type { Room } from "./journey";
import { createCrowd, crowdSize, crowdWays, trailSide, usedBy } from "./crowd";
import type { Trip } from "./days";
import { back, cut, pass, places, type PlanId } from "./plans";
import { ARROW, type Point } from "./plot";
import { toScreen, type Projection } from "./terrain/camera";

const crafts = [
  { who: "plane", count: 1 },
  { who: "pair", count: 2 },
  { who: "second", count: 2 },
] as const;

/** The names and aircraft on the map where the plane breaks down. createPlanMap() moves them. */
export default function PlanMap() {
  return (
    <div className="map plan-map" data-plan-map aria-hidden="true">
      <svg>
        <path className="plan" data-line="before" data-flown="true" />
        <path className="plan" data-line="planned" />
        <path className="trail" data-line="flown" />
      </svg>
      <i className="fade" />
      <canvas className="crowd" />
      {placeIds.map((id) => (
        <i key={id} className="node" data-place={id} />
      ))}
      {crafts.flatMap(({ who, count }) =>
        Array.from({ length: count }, (_, i) => (
          <svg key={who + i} className="craft" data-who={who} viewBox="-12 -12 24 24">
            <path d={ARROW} />
          </svg>
        )),
      )}
      <i className="patient" />
      {placeIds.map((id) => (
        <b key={id} className="tag tag-site" data-place={id}>
          <span>
            {places[id].name}
            {id === "mazar" && <small>{words.map.fuel}</small>}
          </span>
        </b>
      ))}
      <b className="tag" data-pass>
        <span>
          <small>{words.map.pass}</small>
        </span>
      </b>
      {crafts.map(({ who }) => (
        <b key={who} className="tag" data-who={who}>
          <span>{words.map[who]}</span>
        </b>
      ))}
    </div>
  );
}

const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x));
type Box = { left: number; top: number; right: number; bottom: number };
/** The letters of a name, without the space its line has around them. */
const letters = ({ left, top, right, bottom }: Box): Box => ({ left, top: top + 2, right, bottom: bottom - 1 });
/** How far apart two boxes are, or how much they overlap if it's below 0. */
const between = (a: Box, b: Box) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);

/** Returns what draws one moment of a plan. */
export function createPlanMap(root: HTMLElement) {
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const [before, planned, flown] = ["before", "planned", "flown"].map((line) => all(`[data-line=${line}]`)[0]);
  const spots = placeIds.map((id) => ({
    id,
    els: all(`[data-place=${id}]`),
    /** Where its name is, from the place itself. */
    name: { left: 0, top: 0, right: 0, bottom: 0 },
  }));
  const fleet = crafts.map(({ who }) => ({
    who,
    craft: all(`.craft[data-who=${who}]`),
    tag: all(`.tag[data-who=${who}]`)[0],
    wide: 0,
    high: 0,
    /** Where its name is, from the aircraft itself, and how much of it shows. */
    name: { x: 0, y: 0 },
    shown: 0,
  }));
  const patient = all(".patient")[0];
  const salang = { tag: all("[data-pass]")[0], wide: 0, high: 0 };
  const crowd = createCrowd(root.querySelector("canvas")!);
  let measured = "";
  const measure = () => {
    for (const one of [...fleet, salang]) ({ width: one.wide, height: one.high } = one.tag.firstElementChild!.getBoundingClientRect());
    for (const spot of spots) {
      const tag = spot.els[1];
      const [from, name] = [tag.getBoundingClientRect(), tag.firstElementChild!.getBoundingClientRect()];
      spot.name = {
        left: name.left - from.left,
        top: name.top - from.top,
        right: name.right - from.left,
        bottom: name.bottom - from.top,
      };
    }
  };
  const move = (el: HTMLElement, { x, y }: Point, turn = "") => {
    el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${turn}`;
  };
  const show = (el: HTMLElement, shown: number) => {
    el.style.opacity = shown.toFixed(2);
  };
  /** Draws a line, if it's a new one. */
  const trace = (path: HTMLElement, d: string) => {
    if (path.getAttribute("d") !== d) path.setAttribute("d", d);
  };
  let ground = "";
  /** The lines that the days on the map take. */
  let lines = { of: null as Trip[] | null, used: [] as number[] };

  return {
    hide() {
      root.style.visibility = "hidden";
    },
    /** Draws a moment, and returns true while a name is still fading. `tight` is how a phone is held, and `room` is what the words leave. */
    draw(
      view: Projection,
      { plan, now, crowd: days }: { plan: PlanId | null; now: number; crowd: null | { trips: Trip[]; now: number } },
      { width, tight, room, empty, shown, dt }: {
        width: number;
        tight: "" | "upright" | "sideways";
        room: Room;
        /** There's no room for it at all. */
        empty: boolean;
        shown: number;
        dt: number;
      },
    ) {
      root.style.opacity = shown.toFixed(3);
      root.style.visibility = shown > 0.001 ? "visible" : "hidden";
      let settling = false;
      if (shown <= 0.001) return settling;
      const p = plotPlan(plan, now, (at) => toScreen(view, at), tight ? 11 : 15);
      trace(before, p.before);
      trace(flown, days ? "" : p.flown);
      if (!days) trace(planned, p.planned);
      else {
        // The ground ends on both sides, so it goes dark before that.
        const [km, west] = [view.scale.toFixed(4), toScreen(view, [0, 0]).x.toFixed(1)];
        if (ground !== `${km} ${west}`) {
          ground = `${km} ${west}`;
          root.style.setProperty("--km", `${km}px`);
          root.style.setProperty("--west", `${west}px`);
        }
        const been = crowd.draw(view, days);
        if (lines.of !== days.trips) lines = { of: days.trips, used: usedBy(days.trips) };
        // Only what's still ahead. It's drawn from the other end, so the dashes stay where they are.
        const ahead = lines.used.map((i) => cut(back(crowdWays[i]), 1 - been[i])).filter((way) => way.length > 1);
        trace(planned, plotWays(ahead, (at) => toScreen(view, at)));
      }
      const edge = Math.max(20, width * 0.028);
      root.dataset.tight = tight;
      root.toggleAttribute("data-empty", empty);
      root.toggleAttribute("data-crowd", !!days);
      const { pickup, maymana, mazar, bagram } = p.site;
      // The pickup is done, so it only shows where there's room.
      const old = !tight && !days && pickup.x - 32 >= edge && pickup.y + 46 <= room.top ? 1 : 0;
      // Close to the edge there's only room for one name at Maymana, and the plane has come to get the patient.
      const away = Math.hypot(p.lead.plane.x - maymana.x, p.lead.plane.y - maymana.y);
      const alone = p.here.plane ? clamp((away - 100) / 30) : 1;
      show(before, old);
      for (const { id, els } of spots) {
        for (const el of els) {
          move(el, p.site[id]);
          if (id === "pickup") show(el, old);
        }
      }
      move(patient, p.patient);
      const key = [plan, width, tight, !!days].join();
      if (measured !== key) {
        measured = key;
        measure();
      }
      const taken: Box[] = [{ left: 0, top: room.top, right: room.right, bottom: Infinity }];
      if (days && room.crowd) {
        // The words don't fill the whole width here, and everyone has to fit next to Bagram.
        taken[0] = { left: 0, top: room.floor, right: width, bottom: Infinity };
        for (const [left, top, right, bottom] of room.crowd.words) taken.push({ left, top, right, bottom });
      }
      for (const { id, name } of spots) {
        const { x, y } = p.site[id];
        const box = { left: x + name.left, top: y + name.top, right: x + name.right, bottom: y + name.bottom };
        if (id !== "pickup" || old) taken.push(letters(box));
      }
      // The pass has its name on the right, or on the left if a crowd at Bagram needs that room.
      const bend = toScreen(view, pass[2]);
      const off = (tight ? 9 : 12) + (days ? trailSide(view.scale) : 0);
      const signs = [bend.x + off, bend.x - off - salang.wide].map((left) => {
        const top = bend.y - salang.high / 2;
        return { left, top, right: left + salang.wide, bottom: top + salang.high };
      });
      const crowded = days && crowdSize(days.trips.length, view.scale);
      const sign = signs.find((sign) => {
        if (sign.left < edge / 2 || sign.right > width - edge / 2 || taken.some((other) => between(sign, other) < 2)) return false;
        if (!crowded) return true;
        const [x, y] = [bagram.x + crowded.spots[2][0], bagram.y + crowded.spots[2][1]];
        return Math.hypot(clamp(x, sign.left, sign.right) - x, clamp(y, sign.top, sign.bottom) - y) >= crowded.across + 4;
      });
      const named = !!sign && !!plan && (!!days || plan !== "wait");
      move(salang.tag, { x: (sign ?? signs[0]).left, y: signs[0].top });
      show(salang.tag, named ? 1 : 0);
      if (named) taken.push(sign);
      for (const one of fleet) {
        p.craft[one.who].forEach((c, i) => {
          move(one.craft[i], c, ` rotate(${((c.angle * 180) / Math.PI).toFixed(1)}deg)`);
          show(one.craft[i], p.here[one.who] ? 1 : 0);
        });
        const { x, y } = p.lead[one.who];
        const [dx, dy] = [x - mazar.x, y - mazar.y];
        // Its name stays off the route: above it on the way north and beside it near the fuel stop. After that it's outside,
        // or inside where there's no room, like on the way down to Bagram.
        const far = dy / (bagram.y - mazar.y);
        const outside = far < 0.42 && x + 29 + one.wide < width - edge;
        const near = clamp((dx + 190) / 110);
        let goal = p.here[one.who] ? 1 : 0;
        let name = outside ? { x: 29, y: -16 } : { x: (tight ? -28 : -34) - one.wide, y: -8 };
        if (one.who === "plane") {
          name = { x: -one.wide / 2, y: -44 };
        } else if (dx < 1) {
          name = tight ? { x: -22 - one.wide, y: -14 } : { x: -10 - one.wide - 20 * near, y: -42 + 25 * near };
          // Against the edge of the screen it goes over the aircraft, and stays above the way ahead.
          const past = edge - x - name.x;
          if (past > 0) name.y = Math.min(name.y - (tight ? Math.min(20, past * 2) : 0), (name.x + one.wide + past) * -0.39 - 19);
          if (maymana.x - 30 - one.wide < edge) goal *= alone;
          if (tight) goal *= clamp((dy - (tight === "upright" ? 12 : 17)) / 10);
        } else if (tight && far < (x + name.x > maymana.x + 64 ? 0.6 : 0.86)) goal = 0;
        const [left, top] = [clamp(x + name.x, edge, width - edge - one.wide), y + name.y];
        // It makes way for the names of places and for the words.
        const box = letters({ left, top, right: left + one.wide, bottom: top + one.high });
        const free = taken.every((other) => between(box, other) >= 3);
        if (!free) goal = 0;
        // It doesn't slide across the route to get to the other side.
        if (Math.hypot(name.x - one.name.x, name.y - one.name.y) > 40) one.shown = 0;
        one.name = name;
        one.shown += (goal - one.shown) * (1 - Math.exp(-dt / (free ? 0.1 : 0.04)));
        if (Math.abs(goal - one.shown) < 0.01) one.shown = goal;
        else settling = true;
        move(one.tag, { x: left, y: top });
        show(one.tag, one.shown);
      }
      return settling;
    },
  };
}
