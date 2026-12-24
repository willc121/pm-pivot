"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { clamp, isStill, onFrame, PINNED } from "../frame";
import { isPaused } from "../motion";
import {
  blend,
  closing,
  headlineOut,
  home,
  isPortrait,
  mission,
  pictured,
  textHeight,
  viewport,
  type Frame,
  type Shot,
} from "./journey";
import { sites, type Site } from "./mission";
import { ARROW, plot, type Point } from "./plot";
import { stage as shared } from "./shared";
import { desktop, phone } from "./terrain/assets";
import { toScreen, type Projection } from "./terrain/camera";
import { createTerrain, type Page, type Terrain } from "./terrain/engine";

const names = Object.keys(sites) as Site[];
const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const ramp = (x: number, a: number, b: number) => ease((x - a) / (b - a));
const RAD = Math.PI / 180;
const CARRY = 1100;
/** How long the live view takes to fade in. Matches `.stage canvas` in main.css. */
const FADE = 700;

/** The terrain behind every page. It lives in the layout, so moving between pages keeps the same map on screen. */
export default function Stage() {
  const page: Page = usePathname() === "/medevac" ? "medevac" : "home";
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isStill()) return;
    const giveUp = () => document.documentElement.setAttribute("data-still", "");
    const small = window.matchMedia("(max-width: 640px)").matches;
    const wideScreen = window.matchMedia(PINNED);
    let terrain: Terrain | null = null;
    try {
      terrain = createTerrain(canvas.current!, small ? phone : desktop);
    } catch (error) {
      console.error(error);
    }
    if (!terrain) return giveUp();
    const engine = terrain;

    const find = (selector: string) => map.current!.querySelector<HTMLElement>(selector)!;
    const nodes = names.map((name) => find(`[data-node=${name}]`));
    const tags = names.map((name) => find(`[data-tag=${name}]`));
    const craft = [0, 1, 2].map((i) => find(`[data-craft="${i}"]`));
    const craftTags = [0, 1].map((i) => find(`[data-craft-tag="${i}"]`));
    const lines = [0, 1].map((i) => ({ plan: find(`[data-plan="${i}"]`), trail: find(`[data-trail="${i}"]`) }));
    const patient = find("[data-patient]");

    const move = (el: HTMLElement, { x, y }: Point, extra = "") => {
      el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${extra}`;
    };
    const line = (el: HTMLElement, a: Point, b: Point) => {
      el.setAttribute("d", `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`);
    };

    function label(view: Projection, { map: state, camera }: Shot, portrait: boolean, floor: number) {
      const el = map.current!;
      el.style.opacity = state.shown.toFixed(3);
      el.style.visibility = state.shown > 0.001 ? "visible" : "hidden";
      if (state.shown <= 0.001) return;
      const turned = Math.abs(camera.heading) > 40;
      el.dataset.turned = String(turned);
      el.dataset.tight = String(portrait && !turned);
      el.style.setProperty("--floor", `${floor.toFixed(0)}px`);
      const p = plot(state.now, (at) => toScreen(view, at));
      names.forEach((name, i) => {
        move(nodes[i], p.site[name]);
        move(tags[i], p.site[name]);
      });
      p.routes.forEach((route, i) => {
        line(lines[i].plan, route.from, route.to);
        line(lines[i].trail, route.from, route.at);
        lines[i].plan.dataset.flown = String(route.started);
        lines[i].trail.style.opacity = route.moving ? (i ? String(state.wide) : String(1 - state.wide)) : "0";
      });
      p.craft.forEach((c, i) => {
        move(craft[i], c, ` rotate(${((c.angle / RAD) % 360).toFixed(1)}deg)`);
        craft[i].dataset.moving = String(c.moving);
      });
      move(craftTags[0], p.pair);
      move(craftTags[1], p.craft[2]);
      move(patient, p.patient);
      // The pair flies the pickup leg. The C-130 flies the long one.
      for (const item of [craft[0], craft[1]]) item.style.opacity = String(1 - state.wide);
      for (const item of [craft[2], lines[1].plan, nodes[2]]) item.style.opacity = String(state.wide);
      // Phones turn the map. Names step aside until it settles.
      const angle = Math.abs(camera.heading);
      const settled = portrait ? Math.max(1 - ramp(angle, 3, 18), ramp(angle, 50, 66)) : 1;
      const fade = (tag: HTMLElement, shown: number) => (tag.style.opacity = String(shown * settled));
      fade(tags[0], turned ? 1 - state.wide : 1);
      fade(tags[1], 1);
      fade(tags[2], state.wide);
      fade(craftTags[0], 1 - state.wide);
      fade(craftTags[1], state.wide);
    }

    let main: HTMLElement | null = null;
    let current: Page = "home";
    let parts: Record<"window" | "contact" | "cover", HTMLElement | null>;
    let take: ReturnType<typeof home> | ReturnType<typeof mission> | null = null;
    let shape = "";
    let progress = -1;
    let drift = 0;
    let awake = 0;
    let hiddenAt = 0;
    let last: Shot | null = null;
    let carry: { from: Shot; at: number } | null = null;
    let density = Math.min(window.devicePixelRatio || 1, 2);
    let slow = 0;

    async function prepare(next: Page) {
      try {
        for (const group of [1, 2, 3]) await engine.load(next, group);
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
        console.error(error);
        giveUp();
      }
    }

    function enter(now: number) {
      main = document.querySelector<HTMLElement>("main[data-page]");
      if (!main) return;
      current = main.dataset.page as Page;
      parts = {
        window: main.querySelector("[data-map-window]"),
        contact: main.querySelector("#contact"),
        cover: main.querySelector("[data-cover]"),
      };
      carry = last && !hiddenAt ? { from: last, at: now } : null;
      shape = "";
      progress = -1;
      shared.covered = false;
      prepare(current);
    }

    /** Where the route has to fit, measured from the top of the pinned pane or of the screen. */
    function measure(pinned: boolean): Frame {
      if (!parts.window) return { x: 0, y: 80, width: window.innerWidth, height: window.innerHeight * 0.5 };
      const r = parts.window.getBoundingClientRect();
      if (r.height < 40) return { x: 0, y: 80, width: window.innerWidth, height: window.innerHeight * 0.5 };
      const top = pinned ? parts.window.closest("[data-pane]")!.getBoundingClientRect().top : 0;
      return { x: r.left, y: r.top - top, width: r.width, height: r.height };
    }

    const stop = onFrame(({ now, dt, scroll, width, height, toolbar }) => {
      if (engine.lost) return giveUp();
      if (!main?.isConnected) enter(now);
      if (!main) return;
      const live = engine.has(current);
      if (live !== root.current!.hasAttribute("data-live")) root.current!.toggleAttribute("data-live", live);
      if (!live) return;

      const view = viewport(width, height);
      const portrait = isPortrait(width, height);
      const pinned = current === "medevac" || wideScreen.matches;
      const goal = scroll / height;
      const before = progress;
      // A short glide hides wheel steps and page jumps. Long jumps cut straight there.
      progress =
        progress < 0 || carry || Math.abs(goal - progress) > 1.5
          ? goal
          : goal + (progress - goal) * Math.exp(-dt / 0.07);
      if (Math.abs(goal - progress) < 1e-4) progress = goal;

      const end = parts.contact ? parts.contact.getBoundingClientRect().top / height : 2;
      const behind = end >= 1 && !!parts.cover && parts.cover.getBoundingClientRect().top <= 0;
      if (!(shared.covered || behind) || end < 1) hiddenAt = 0;
      else hiddenAt ||= now;
      // Give whatever covers the terrain time to fade in before the drawing stops.
      if (hiddenAt && now - hiddenAt > 700) return;

      const frame = measure(pinned);
      const key = [width, height, toolbar, pinned, frame.width, frame.height, pinned ? frame.y : ""].join();
      if (key !== shape) {
        shape = key;
        take = current === "home" ? home(view, frame, pinned) : mission(view, frame, toolbar);
        awake = 3;
      }

      const drifting = current === "home" && progress < headlineOut[1] && !isPaused();
      if (drifting) drift += dt;
      if (progress !== before || drifting || carry || engine.busy) awake = 3;
      if (awake-- <= 0) return;

      // Weak graphics chips get fewer pixels before they get dropped frames.
      slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.25);
      if (slow > 24 && density > 0.75) {
        density = Math.max(0.75, density * 0.8);
        slow = 0;
      }
      const limit = small ? 1.9e6 : 5.4e6;
      engine.resize(view, Math.min(density, Math.sqrt(limit / (width * height))));

      let shot = end < 1 ? closing(view, clamp(1 - end)) : take!(progress);
      const { camera } = shot;
      if (current === "home" && end >= 1) {
        if (!pinned) {
          // The first picture scrolls with the page, so the map stays centered on it.
          const t = ramp(progress, 0.24, 0.8);
          camera.anchor = [camera.anchor[0], camera.anchor[1] * (1 - t) + ((frame.y + frame.height / 2) / height) * t];
        }
        const sway = 1 - ramp(progress, 0, headlineOut[1]);
        // Eases from rest into a steady drift.
        const t = drift - 4 * (1 - Math.exp(-drift / 4));
        const side = 2.4 * Math.sin(t / 17) * sway;
        const [sin, cos] = [Math.sin(camera.heading * RAD), Math.cos(camera.heading * RAD)];
        camera.target = [
          camera.target[0] + cos * side,
          camera.target[1] - sin * side,
          camera.target[2] + 0.1 * Math.sin(t / 11) * sway,
        ];
        camera.heading += 0.9 * Math.sin(t / 23) * sway;
      }
      // On a direct visit, start exactly on top of the loading picture. Settle once it has faded out.
      if (!last && current === "medevac" && progress < 0.05) carry = { from: pictured(view), at: now + FADE };
      if (carry) {
        const t = (now - carry.at) / CARRY;
        if (t < 1) shot = blend(carry.from, shot, ease(t));
        else carry = null;
      }
      last = shot;

      const projection = engine.render(shot.camera, view, shot.look, small ? 5 : 3);
      const lead = pinned ? height - frame.y - frame.height - 46 : 0;
      label(projection, shot, portrait, current === "medevac" && progress > 0.5 ? textHeight(view) : lead);
      document.documentElement.toggleAttribute("data-paper", shot.look.paper > 0.15);
    });

    return () => {
      stop();
      engine.dispose();
      document.documentElement.removeAttribute("data-paper");
    };
  }, []);

  const still = page === "medevac" ? "map" : "opening";
  return (
    <div ref={root} className="stage" data-page={page} aria-hidden="true">
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet={`/terrain/${still}-tall.avif`} />
        <img className="stage-still" src={`/terrain/${still}.avif`} alt="" fetchPriority="high" />
      </picture>
      <canvas ref={canvas} />
      <div ref={map} className="map">
        <svg>
          {[0, 1].map((i) => (
            <g key={i}>
              <path data-plan={i} className="plan" />
              <path data-trail={i} className="trail" />
            </g>
          ))}
        </svg>
        {names.map((name) => (
          <i key={name} data-node={name} className="node" />
        ))}
        {[0, 1, 2].map((i) => (
          <svg key={i} data-craft={i} className="craft" viewBox="-12 -12 24 24">
            <path d={ARROW} />
          </svg>
        ))}
        <i data-patient className="patient" />
        {names.map((name) => (
          <b key={name} data-tag={name} className="tag tag-site">
            <span>{sites[name].name}</span>
          </b>
        ))}
        {["Two Black Hawks", "C-130"].map((name, i) => (
          <b key={name} data-craft-tag={i} className="tag tag-craft">
            <span>{name}</span>
          </b>
        ))}
      </div>
    </div>
  );
}
