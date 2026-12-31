"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type CSSProperties } from "react";
import { photo } from "@/content/photo";
import { clamp, isStill, onFrame, opened, PINNED, TOUCH, UPRIGHT } from "../frame";
import { isPaused } from "../motion";
import type { Pair } from "./flight";
import {
  blend,
  closing,
  decision,
  headlineOut,
  home,
  isPortrait,
  mission,
  missionAt,
  paperTurn,
  pictured,
  textHeight,
  viewport,
  type Frame,
  type Picture,
  type Scene,
  type Shot,
} from "./journey";
import { sites, type Site } from "./mission";
import PlanMap, { createPlanMap } from "./PlanMap";
import { ARROW, plot, type Point } from "./plot";
import { stage as shared } from "./shared";
import { toScreen, type Projection } from "./terrain/camera";
import { desktop, phone } from "./terrain/chart";
import { createTerrain, type Page } from "./terrain/engine";

const names = Object.keys(sites) as Site[];
const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const ramp = (x: number, a: number, b: number) => ease((x - a) / (b - a));
const RAD = Math.PI / 180;
const CARRY = 1100;
/** How long the map takes to fade in once it has loaded. */
const FADE = 700;

/** The photo in one light, in the crop that suits the screen. It always fills the stage. Later ones wait to be asked for. */
function Light({ at }: { at: (typeof photo.lights)[number] }) {
  const first = at === "opening";
  const files = (crop: "wide" | "tall") =>
    photo[crop].widths.map((width) => `${photo.file(at, crop, width)} ${width}w`).join(", ");
  const sizes = (crop: "wide" | "tall") => `max(100vw, ${photo[crop].ratio * 100}vh)`;
  return (
    <picture>
      <source media="(max-aspect-ratio: 4/5)" srcSet={files("tall")} sizes={sizes("tall")} />
      <img
        data-light={at}
        src={photo.file(at, "wide", photo.wide.widths[1])}
        srcSet={files("wide")}
        sizes={sizes("wide")}
        alt={first ? photo.alt : ""}
        fetchPriority={first ? "high" : "low"}
        loading={first ? "eager" : "lazy"}
        hidden={!first}
      />
    </picture>
  );
}

const pages: Record<string, Page> = { "/": "home", "/medevac": "medevac" };

/**
 * The photo and the map behind the homepage and the mission. It lives in the layout, so moving between the two keeps
 * the same map on screen. Other pages leave it empty, and pay nothing for it.
 */
export default function Stage() {
  const page = pages[usePathname()];
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isStill()) return;
    /** Takes back what it has told the header and the white panel about the map. */
    const forget = () => ["data-paper", "data-sheet"].forEach((name) => document.documentElement.removeAttribute(name));
    const giveUp = () => {
      document.documentElement.setAttribute("data-still", "");
      forget();
    };
    const small = window.matchMedia("(max-width: 640px)").matches;
    const wideScreen = window.matchMedia(PINNED);
    const touch = window.matchMedia(TOUCH);
    const upright = window.matchMedia(UPRIGHT);
    let engine: ReturnType<typeof createTerrain> = null;
    let pair: Pair | null = null;
    let calling: Promise<void> | undefined;
    const leaving = new AbortController();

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

    function label(view: Projection, { map: state, camera }: Shot, portrait: boolean, floor: number, visible: number) {
      const el = map.current!;
      const shown = state.shown * visible;
      el.style.opacity = shown.toFixed(3);
      el.style.visibility = shown > 0.001 ? "visible" : "hidden";
      if (shown <= 0.001) return;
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
    /** Empty on pages that don't use the stage. */
    let current: Page | undefined;
    let parts: Record<"window" | "contact" | "cover" | "photo" | "dusk" | "night" | "grain" | "foot", HTMLElement | null>;
    let take: ReturnType<typeof home> | ReturnType<typeof mission> | null = null;
    /** The part where the plane breaks down, and what draws its map. */
    let takeOver: ReturnType<typeof decision> | null = null;
    let planMap: ReturnType<typeof createPlanMap> | null = null;
    let drawn = "";
    let shape = "";
    let progress = -1;
    let started = 0;
    let drift = 0;
    let awake = 0;
    let hiddenAt = 0;
    let last: Scene | null = null;
    let carry: { from: Scene; at: number } | null = null;
    /** When the map was ready to draw. */
    let live = 0;
    let density = Math.min(window.devicePixelRatio || 1, 2);
    let slow = 0;

    /** Brings in the two Black Hawks. The page is complete without them, so nothing waits for them. */
    const callPair = () =>
      (calling ??= import("./flight")
        .then(({ loadPair }) => loadPair(sky.current!, leaving.signal))
        .then((ready) => void (pair = ready))
        .catch((error) => void (leaving.signal.aborted || console.error(error))));

    async function prepare(next: Page, map: NonNullable<typeof engine>) {
      // The opening comes first, then the Black Hawks and the rest of its evening, then the map. Someone who arrives further down gets all of it at once.
      const [opening, ...later] = root.current!.querySelectorAll<HTMLImageElement>("[data-light]");
      const top = window.scrollY < window.innerHeight * 0.3;
      const painted = (image: HTMLImageElement) =>
        image.decode().then(
          () => image.setAttribute("data-here", ""),
          () => {},
        );
      if (top && opening) {
        await painted(opening);
        callPair();
      }
      for (const image of later) image.hidden = false;
      const evening = Promise.all(later.map(painted));
      if (top) await evening;
      try {
        for (const group of [1, 2]) await map.load(next, group);
        if (opening) callPair();
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
        console.error(error);
        giveUp();
      }
    }

    /** `closer` is the slow drift, which carries on into the scroll. */
    function light({ hour, push, drop }: Picture, closer: number) {
      const { photo: el, dusk, night } = parts;
      if (!el || !dusk || !night) return;
      // Until the night version is here, the photo simply goes dark.
      const dim = night.hasAttribute("data-here") ? 1 : 1 - 0.7 * clamp(hour - 1);
      el.style.transform = `translateY(${drop.toFixed(3)}%) scale(${(1 + push + closer).toFixed(5)})`;
      el.style.opacity = (clamp(3 - hour) * dim).toFixed(3);
      dusk.style.opacity = clamp(hour).toFixed(3);
      night.style.opacity = clamp(hour - 1).toFixed(3);
    }

    function enter(now: number) {
      main = document.querySelector<HTMLElement>("main[data-page]");
      if (!main) return;
      sky.current!.hidden = true;
      pair?.startOver();
      current = Object.values(pages).find((name) => name === main!.dataset.page);
      if (!current) {
        // If the map was in view, it fades out behind the next page.
        canvas.current!.style.transition = last && !hiddenAt ? "opacity 0.35s linear" : "";
        last = null;
        canvas.current!.style.opacity = "0";
        map.current!.style.visibility = "hidden";
        root.current!.removeAttribute("data-map");
        planMap = null;
        forget();
        return;
      }
      canvas.current!.style.transition = "";
      try {
        engine ??= createTerrain(canvas.current!, small ? phone : desktop);
      } catch (error) {
        console.error(error);
      }
      if (!engine) return;
      parts = {
        window: main.querySelector("[data-map-window]"),
        contact: main.querySelector("#contact"),
        cover: main.querySelector("[data-cover]"),
        photo: root.current!.querySelector("[data-photo]"),
        dusk: root.current!.querySelector("[data-light=dusk]"),
        night: root.current!.querySelector("[data-light=night]"),
        grain: root.current!.querySelector("[data-grain]"),
        foot: main.querySelector("[data-foot]"),
      };
      const plans = root.current!.querySelector<HTMLElement>("[data-plan-map]");
      planMap = plans && createPlanMap(plans);
      carry = last && !hiddenAt ? { from: last, at: now } : null;
      shape = "";
      progress = -1;
      shared.covered = false;
      prepare(current, engine);
    }

    /** Where the route has to fit, measured from the top of the pinned pane or of the screen. */
    function measure(pinned: boolean): Frame {
      if (!parts.window) return { x: 0, y: 80, width: window.innerWidth, height: window.innerHeight * 0.5 };
      const r = parts.window.getBoundingClientRect();
      if (r.height < 40) return { x: 0, y: 80, width: window.innerWidth, height: window.innerHeight * 0.5 };
      const top = pinned ? parts.window.closest("[data-pane]")!.getBoundingClientRect().top : 0;
      return { x: r.left, y: r.top - top, width: r.width, height: r.height };
    }

    const stop = onFrame((tick) => {
      const { now, dt, scroll, width, height, toolbar } = tick;
      if (!main?.isConnected) enter(now);
      if (!main || !current) return;
      if (!engine || engine.lost) {
        stop();
        return giveUp();
      }
      const view = viewport(width, height);
      const portrait = isPortrait(width, height);
      const pinned = current === "medevac" || wideScreen.matches;
      const goal = current === "medevac" ? missionAt(tick, touch.matches) : scroll / height;
      if (started !== opened.at) {
        // Starting over cuts straight to the opening, whatever was on screen.
        started = opened.at;
        progress = -1;
        shared.covered = false;
        pair?.startOver();
      }
      const before = progress;
      // A short glide hides wheel steps and page jumps. Long jumps cut straight there.
      progress =
        progress < 0 || carry || Math.abs(goal - progress) > 1.5
          ? goal
          : goal + (progress - goal) * Math.exp(-dt / 0.07);
      if (Math.abs(goal - progress) < 1e-4) progress = goal;

      // The white panel is blank by now, so it covers the map by itself while the map changes behind it.
      const choice = current === "medevac" ? shared.decision : null;
      const top = choice ? choice.el.getBoundingClientRect().top : 0;
      const sheet = !!choice && progress >= paperTurn[2];
      document.documentElement.toggleAttribute("data-sheet", sheet);

      const end = parts.contact ? parts.contact.getBoundingClientRect().top / height : 2;
      const behind = end >= 1 && !!parts.cover && parts.cover.getBoundingClientRect().top <= 0;
      if (!(shared.covered || behind) || end < 1) hiddenAt = 0;
      else hiddenAt ||= now;
      // Give whatever covers the terrain time to fade in before the drawing stops.
      if (hiddenAt && now - hiddenAt > 700) return;

      const frame = measure(pinned);
      const rooms = choice && JSON.stringify(choice.rooms);
      const key = [width, height, toolbar, pinned, upright.matches, frame.width, frame.height, pinned ? frame.y : "", rooms].join();
      if (key !== shape) {
        shape = key;
        take = current === "home" ? home(view, frame, pinned, upright.matches) : mission(view, frame, toolbar);
        takeOver = choice && decision(view, choice.rooms, choice.gap);
        awake = 3;
      }

      // How far past the question the page is, in screens.
      const into = progress - goal - top / height;
      let scene = end < 1 ? closing(clamp(1 - end)) : sheet && takeOver ? takeOver.at(into) : take!(progress, frame.y);
      const loaded = engine.has(current);
      if (!loaded) live = 0;
      else live ||= now;
      root.current!.toggleAttribute("data-live", loaded);
      const ready = loaded ? clamp((now - live) / FADE) : 0;

      const drifting = current === "home" && progress < headlineOut[1] && !isPaused();
      if (drifting) drift += dt;
      // The pair stays with the photo until the map covers it. It isn't there at the end of the page.
      const open = current === "home" && end >= 1 && scene.mix * ready < 1;
      if (!open) sky.current!.hidden = true;
      const flying = open && !isPaused() && pair?.fly(dt);
      const moment = choice ? `${choice.plan} ${choice.now} ${choice.crowd?.now}` : "";
      if (progress !== before || moment !== drawn || drifting || flying || carry || engine.busy || ready < 1) awake = 3;
      drawn = moment;
      if (awake-- <= 0) return;

      // On a direct visit, start exactly on top of the loading picture. Settle once it has faded out.
      if (!last && loaded && current === "medevac" && progress < 0.05) carry = { from: pictured(view), at: now + FADE };
      if (carry) {
        const t = (now - carry.at) / CARRY;
        if (t < 1) scene = blend(carry.from, scene, ease(t));
        else carry = null;
      }
      if (loaded) last = scene;

      if (scene.photo) {
        // Moves in over half a minute, then back out just as slowly. If the map is late, it stays night.
        const closer = end < 1 ? 0 : 0.035 * (1 - Math.cos((drift * Math.PI) / 34));
        const hour = Math.min(scene.photo.hour, 2 + ready);
        light({ ...scene.photo, hour }, closer);
        if (open && parts.photo) pair?.draw(parts.photo, parts.foot, width, height, scene.photo.push + closer, hour);
      }
      const visible = scene.mix * ready;
      canvas.current!.style.opacity = visible.toFixed(3);
      if (parts.grain) parts.grain.hidden = visible >= 1 || end < 1;
      root.current!.toggleAttribute("data-map", visible > 0.1);
      // The header is over the panel until the last of it has gone by.
      const white = sheet ? top > 80 : (scene.chart?.look.paper ?? 0) > 0.15;
      document.documentElement.toggleAttribute("data-paper", visible > 0 && white);
      if (!sheet || !visible) planMap?.hide();
      if (!scene.chart || !visible) return void (map.current!.style.visibility = "hidden");

      // Weak graphics chips get fewer pixels before they get dropped frames.
      slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.25);
      if (slow > 24 && density > 0.75) {
        density = Math.max(0.75, density * 0.8);
        slow = 0;
      }
      const limit = small ? 1.9e6 : 5.4e6;
      engine.resize(view, Math.min(density, Math.sqrt(limit / (width * height))));
      const projection = engine.render(scene.chart.camera, view, scene.chart.look);
      const lead = pinned ? height - frame.y - frame.height - 46 : 0;
      const floor = current === "medevac" && progress > 0.5 ? textHeight(view) : lead;
      label(projection, scene.chart, portrait, floor, visible);
      if (sheet && choice && takeOver) {
        const shown = visible * ramp(into, -0.5, -0.15);
        const tight = portrait ? (width <= 640 ? "upright" : "") : height <= 500 ? "sideways" : "";
        const stop = clamp(Math.round(into / choice.gap), 0, choice.rooms.length - 1);
        const [room, empty] = [choice.rooms[stop], takeOver.empty[stop]];
        if (planMap?.draw(projection, choice, { width, tight, room, empty, shown, dt })) awake = 3;
      }
    });

    return () => {
      stop();
      leaving.abort();
      pair?.dispose();
      engine?.dispose();
      forget();
    };
  }, []);

  const crop = ({ peak: [x, y], preview }: typeof photo.wide | typeof photo.tall) => [`${x}% ${y}%`, `url(${preview})`];
  const [wide, tall] = [crop(photo.wide), crop(photo.tall)];
  return (
    <div ref={root} className="stage" data-page={page}>
      {page === "medevac" && (
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/terrain/map-tall.avif" />
          <img className="stage-still" src="/terrain/map.avif" alt="" fetchPriority="high" />
        </picture>
      )}
      {page === "home" && (
        <div
          data-photo
          className="stage-photo"
          style={{ "--peak": wide[0], "--preview": wide[1], "--peak-tall": tall[0], "--preview-tall": tall[1] } as CSSProperties}
        >
          {photo.lights.map((at) => (
            <Light key={at} at={at} />
          ))}
          <picture>
            <source media="(max-aspect-ratio: 4/5)" srcSet={photo.pair.tall} />
            <img className="pair-still" src={photo.pair.wide} alt={photo.pair.alt} loading="lazy" />
          </picture>
        </div>
      )}
      <canvas ref={sky} className="pair" role="img" aria-label={photo.pair.alt} hidden />
      {page === "home" && <i data-grain className="grain" />}
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={map} className="map" aria-hidden="true">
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
      {page === "medevac" && <PlanMap />}
    </div>
  );
}
