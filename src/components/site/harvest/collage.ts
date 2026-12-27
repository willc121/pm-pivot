import { clamp } from "../frame";
import { flight } from "./flight";
import { ease, luck, mix, ramp, random } from "./math";
import { createMouse } from "./mouse";
import { pack, type Place, type Size } from "./pack";

type Vector = [x: number, y: number, z: number];
type Camera = { x: number; y: number; scale: number; tilt: number; turn: number };
type Piece = {
  el: HTMLElement;
  /** Its type size. */
  type: number;
  place: Place;
  /** The middle of its place. */
  at: Vector;
  /** When it sets off, and when it lands. */
  from: number;
  to: number;
  /** Where it comes from, and how it's turned there. */
  start: Vector;
  spin: Vector;
  /** What it was last given, so nothing is written twice. */
  transform: string;
  opacity: string;
  layer: string;
};
/** What's in front of what. The ones from behind come up through the hole they'll fill, and some pass over everything. */
const LAYER = { behind: "0", landed: "1", over: "2", held: "4", picked: "5" };

/** Less turn than this can't be seen, but it would blur the letters: browsers stretch a small picture of anything in 3D. */
const SQUARE = 0.002;
/** Widths to try for each one, so they fit together. */
const WIDTHS = [1, 0.8, 1.25, 1.55];
const settle = (t: number) => 1 - (1 - t) ** 3;

/**
 * The wall of quotes: where each one goes, how it gets there, and the camera watching it. It all depends on `t`, a place in
 * `flight`. Lengths are in CSS pixels.
 */
export function createCollage(root: HTMLElement, signal: AbortSignal) {
  const list = root.querySelector<HTMLElement>(".voices")!;
  /** What's said under the first one, the whole wall and the last one. */
  const words = {
    opening: root.querySelector<HTMLElement>(".voices-opening")!,
    told: root.querySelector<HTMLElement>(".voices-told")!,
    closing: root.querySelector<HTMLElement>(".voices-closing")!,
  };
  const { told, closing } = words;
  const items = [...list.children] as HTMLElement[];
  const lead = items.findIndex((el) => el.hasAttribute("data-lead"));
  const last = items.findIndex((el) => el.hasAttribute("data-finale"));
  /** The lead goes in the middle, and the rest around it. */
  const order = [lead, ...items.map((_, i) => i).filter((i) => i !== lead)];
  const shade = document.createElement("li");
  shade.className = "voices-shade";
  shade.ariaHidden = "true";

  let [w, h, bar] = [1, 1, 0];
  /** The space the finished wall has, and the middle of it. */
  let room = { w: 1, h: 1, middle: 0 };
  /** Where the wall has to end, and where the words under the last one start. */
  let [foot, under] = [1, 1];
  let pieces: Piece[] = [];
  let work: Generator<void, Place[]> | null = null;
  let builtFor = "";
  /** How far the camera is from the screen, and how big the wall is at each stop. */
  let lens = 1;
  let zoom = { first: 1, near: 1, whole: 1 };
  /** The middle of the wall. */
  let [mx, my] = [0, 0];
  /** What was last drawn. */
  let shown = NaN;
  let transform = "";
  let resting = 0;
  /** The one someone is pointing at. */
  let picked = -1;
  const mouse = createMouse();

  function measure(next: { w: number; h: number; bar: number }) {
    ({ w, h, bar } = next);
    const top = bar + 20;
    // Very large text can leave the wall no room above its words. Then it goes behind them.
    const behind = told.offsetTop - bar - 36 < h / 5;
    told.toggleAttribute("data-over", behind);
    foot = behind ? bar + 36 + h / 4 : told.offsetTop;
    // The last words start where the ones before them did. On a short screen they're lower, to leave the last one room.
    under = Math.max(foot, Math.min(h - 8 - closing.offsetHeight, bar + 36 + h * 0.6));
    closing.style.top = `${under}px`;
    room = { w: w - (w < 700 ? 16 : 28), h: foot - 16 - top, middle: 0 };
    room.middle = top + room.h / 2;
    lens = Math.max(w, h) * 1.15;
    // Small changes of shape keep the same wall, at another size.
    const unit = w < 700 ? 0.3 : 0.5;
    const key = `${unit} ${Math.round(Math.log(room.w / room.h) * 9)}`;
    if (key !== builtFor) {
      builtFor = key;
      list.style.setProperty("--u", String(unit));
      work = pack(order.map(sizesFor(20 * unit)), room.w / room.h, 20 * unit);
    }
    if (pieces.length) aim();
    shown = NaN;
  }

  /** Tries each of them at a few widths. */
  function sizesFor(cell: number) {
    items.forEach((el) => (el.style.width = el.style.height = ""));
    const natural = items.map((el) => el.offsetWidth);
    const sizes: Size[][] = items.map(() => []);
    for (const by of WIDTHS) {
      items.forEach((el, i) => (el.style.width = `${Math.round((natural[i] * by) / cell) * cell - cell / 2}px`));
      items.forEach((el, i) => {
        const [w, h] = [el.offsetWidth, el.offsetHeight];
        if (el.scrollWidth <= w + 1 && w / h < 5) sizes[i].push({ w, h });
      });
    }
    items.forEach((el, i) => {
      if (!sizes[i].length) sizes[i].push({ w: el.scrollWidth + 2, h: el.offsetHeight });
    });
    return (i: number) => sizes[i];
  }

  /** Does some of the fitting. It has to be finished before the first one arrives. */
  function build(limit = Infinity) {
    const start = performance.now();
    while (work && performance.now() - start < limit) {
      const { done, value } = work.next();
      if (!done) continue;
      work = null;
      pieces = items.map((el, i) => {
        const place = value[order.indexOf(i)];
        Object.assign(el.style, { width: `${place.w}px`, height: `${place.h}px` });
        const at: Vector = [place.x + place.w / 2, place.y + place.h / 2, 0];
        const type = parseFloat(getComputedStyle(el).fontSize);
        return { el, type, place, at, from: 0, to: 0, start: at, spin: [0, 0, 0], transform: "", opacity: "", layer: "" };
      });
      list.append(shade);
      aim();
      shown = NaN;
    }
  }

  /** Works out the camera's stops, and when everyone sets off. */
  function aim() {
    const places = pieces.map(({ place }) => place);
    const [left, right] = [Math.min(...places.map(({ x }) => x)), Math.max(...places.map(({ x, w }) => x + w))];
    const [top, bottom] = [Math.min(...places.map(({ y }) => y)), Math.max(...places.map(({ y, h }) => y + h))];
    const whole = Math.min(room.w / (right - left), room.h / (bottom - top));
    const small = w < 700;
    [mx, my] = [(left + right) / 2, (top + bottom) / 2];
    const { w: wide, h: tall } = places[lead];
    zoom = { whole, near: whole * (small ? 2 : 1.5), first: Math.min((w * (small ? 0.88 : 0.54)) / wide, (h * 0.5) / tall) };
    // As big as the screen when all of the wall is in view, and then some.
    const cover = { width: (w / whole) * 1.3, height: (h / whole) * 1.5 };
    Object.assign(shade.style, {
      width: `${cover.width}px`,
      height: `${cover.height}px`,
      transform: `translate(${mx - cover.width / 2}px, ${my - cover.height / 2}px)`,
    });

    // The first few land around the lead. After that they land all over, more or less from the middle out.
    const far = pieces.map(({ at: [x, y] }) => Math.hypot(x, y * (room.w / room.h)));
    const most = Math.max(...far);
    const { few, dozens } = flight;
    const early = 7;
    const near = order.slice(1).sort((a, b) => far[a] - far[b]);
    const rest = near.splice(early).sort((a, b) => far[a] - far[b] + (luck(a, 1) - luck(b, 1)) * most * 1.3);
    const turn = [...near.sort((a, b) => luck(a, 1) - luck(b, 1)), ...rest];
    turn.forEach((i, n) => {
      const along = n < early ? n / (early - 1) : (n - early) / (turn.length - 1 - early);
      const lasts = n < early ? 0.56 : 0.46 - 0.1 * along;
      const from = n < early ? mix(few.from, few.to - lasts, along) : mix(dozens.from, dozens.to - lasts, along ** 0.62);
      send(i, from, from + lasts);
    });
    send(lead, flight.lead.from, flight.lead.to);
    transform = "";
  }

  /** Picks where one of them comes from: far behind the wall, or from right beside the camera. */
  function send(i: number, from: number, to: number) {
    const piece = pieces[i];
    const camera = cameraAt(from);
    const [ex, ey, ez] = eyeOf(camera);
    const [x, y] = piece.at;
    const alone = i === lead;
    const close = !alone && i !== last && luck(i, 2) < 0.4;
    const depth = close ? ez * mix(0.7, 0.86, luck(i, 3)) : -ez * (alone ? 5 : mix(1.2, 5, luck(i, 3)));
    /** How big it looks from there. */
    const size = camera.scale / (1 - depth / ez);
    const angle = alone ? -0.5 : Math.atan2(y - camera.y, x - camera.x) + (luck(i, 4) - 0.5) * (close ? 1.5 : 1.1);
    const corner = Math.hypot(w, h) / 2;
    const out = close
      ? corner + (Math.max(piece.place.w, piece.place.h) / 2) * size
      : corner * (alone ? 0.12 : mix(0.35, 1.15, luck(i, 5)));
    const way = (n: number) => (luck(i, n) < 0.5 ? -1 : 1);
    Object.assign(piece, {
      from,
      to,
      start: [ex + (Math.cos(angle) * out) / size, ey + (Math.sin(angle) * out) / size, depth],
      spin: alone
        ? [0.5, -0.7, 0.05]
        : [way(6) * mix(0.2, 0.9, luck(i, 7)), way(8) * mix(0.3, 1.2, luck(i, 9)), way(10) * 0.24 * luck(i, 11)],
    });
  }

  function cameraAt(t: number): Camera {
    const { lead: first, few, dozens, back } = flight;
    const out = ease(ramp(t, few.from - 0.1, dozens.to - 0.42));
    const all = ease(ramp(t, back.from, back.to));
    const [x, y] = pieces[lead].at;
    const away = Math.max(out * 0.6, all);
    const near = mix(mix(Math.log(zoom.first), Math.log(zoom.near), out), Math.log(zoom.whole), all);
    // It never quite stops while they're coming in. It comes to rest square to the wall.
    const drift = 0.05 * (ramp(t, first.from, few.from) - 0.5) * (1 - out);
    const lean = 1 - all;
    return {
      x: mix(x, mx, away),
      y: mix(y, my, away),
      scale: Math.exp(near + drift),
      tilt: 0.1 * lean * out,
      turn: mix(-0.1, 0.17, ramp(t, first.from, back.to)) * lean * out,
    };
  }
  /** Where the camera is, seen from the wall. */
  function eyeOf({ x, y, scale, tilt, turn }: Camera): Vector {
    const far = lens / scale;
    return [x - Math.sin(turn) * Math.cos(tilt) * far, y + Math.sin(tilt) * far, Math.cos(turn) * Math.cos(tilt) * far];
  }

  /** Puts the wall in front of the camera. At rest, the first one sits on whole pixels. */
  function face({ x, y, scale, tilt, turn }: Camera, atRest = false) {
    if (Math.abs(tilt) + Math.abs(turn) >= SQUARE) {
      const turned = `perspective(${lens}px) rotateX(${tilt.toFixed(5)}rad) rotateY(${turn.toFixed(5)}rad)`;
      const moved = `translate(${(-x).toFixed(2)}px, ${(-y).toFixed(2)}px)`;
      return `translate(${w / 2}px, ${room.middle}px) ${turned} scale(${scale.toFixed(5)}) ${moved}`;
    }
    const { place } = pieces[lead];
    const put = (middle: number, at: number, corner: number) => {
      const [from, by] = [middle - at * scale, corner * scale];
      return (atRest ? Math.round(from + by) - by : from).toFixed(3);
    };
    return `translate(${put(w / 2, x, place.x)}px, ${put(room.middle, y, place.y)}px) scale(${scale.toFixed(5)})`;
  }

  function write(piece: Piece, transform: string, layer = LAYER.landed, opacity = "1", flying = false) {
    const { style } = piece.el;
    if (piece.layer !== layer) style.zIndex = piece.layer = layer;
    if (piece.transform !== transform) style.transform = piece.transform = transform;
    if (piece.opacity === opacity) return;
    style.opacity = piece.opacity = opacity;
    style.willChange = flying ? "transform, opacity" : "";
  }
  /** Puts one in front, centered on a point of the wall. */
  function hold(piece: Piece, x: number, y: number, by: number, layer: string) {
    const { w, h } = piece.place;
    write(piece, `translate(${(x - (w * by) / 2).toFixed(2)}px, ${(y - (h * by) / 2).toFixed(2)}px) scale(${by.toFixed(4)})`, layer);
  }

  /** How one of them looks on its way in. */
  function fly(piece: Piece, u: number, eye: Vector) {
    const { place, at, start, spin } = piece;
    const e = settle(u);
    const [x, y, z] = start.map((s, k) => mix(s, at[k], e));
    // Right past the camera.
    const layer = start[2] > 0 ? LAYER.over : LAYER.behind;
    if (z > eye[2] * 0.93) return write(piece, piece.transform, layer, "0", true);
    const [sx, cx, sy, cy, sz, cz] = spin.map((angle) => angle * (1 - e) ** 1.25).flatMap((a) => [Math.sin(a), Math.cos(a)]);
    // The two sides of the paper once it's turned, and its corner.
    const side: Vector = [cy * cz, sx * sy * cz + cx * sz, sx * sz - cx * sy * cz];
    const down: Vector = [-cy * sz, cx * cz - sx * sy * sz, cx * sy * sz + sx * cz];
    const corner = [x, y, z].map((v, k) => v - (side[k] * place.w) / 2 - (down[k] * place.h) / 2);
    // What the camera sees of it, laid flat on the wall, so one transform on the wall works for all of them.
    const flat = ([x, y, z]: number[], one: number) =>
      [x - (eye[0] / eye[2]) * z, y - (eye[1] / eye[2]) * z, 0, one - z / eye[2]].map((v) => v.toFixed(6)).join();
    // The far ones come out of the dark.
    const seen = start[2] > 0 ? ramp(u, 0, 0.1) : ramp(u, 0, 0.3) * mix(0.3, 1, e);
    // Never quite 1, so it keeps its own layer until it lands.
    const opacity = Math.min(0.999, seen).toFixed(3);
    write(piece, `matrix3d(${flat(side, 0)},${flat(down, 0)},0,0,1,0,${flat(corner, 1)})`, layer, opacity, true);
  }

  /** Whether the wall is up, for someone to look at. */
  const up = (t: number) => t >= flight.dozens.to && t < flight.finale.from;

  function draw(t: number) {
    if (t === shown) return;
    shown = t;
    for (const name of ["opening", "told", "closing"] as const) {
      words[name].toggleAttribute("data-on", t >= flight[name].from && t < flight[name].to);
    }
    if (up(t) !== root.hasAttribute("data-up")) {
      root.toggleAttribute("data-up");
      mouse.rest();
    }
    root.style.visibility = t >= flight.end + 0.24 ? "hidden" : "";
    if (!up(t)) pick(-1);
    if (t > flight.lead.from - 0.1) build();
    if (!pieces.length) return;

    const camera = cameraAt(t);
    const next = face(camera);
    if (next !== transform) {
      list.style.transform = transform = next;
      // While it moves, it keeps one picture of itself. Once it rests, it's drawn again, sharp.
      if (!resting) list.style.willChange = "transform";
      window.clearTimeout(resting);
      resting = window.setTimeout(() => {
        list.style.willChange = "";
        list.style.transform = face(camera, true);
        resting = 0;
      }, 160);
    }
    const eye = eyeOf(camera);
    const dark = ease(ramp(t, flight.finale.from, flight.finale.to));
    shade.style.opacity = (picked < 0 ? dark * 0.9 : 0.6).toFixed(3);
    list.style.opacity = (1 - ramp(t, flight.end + 0.03, flight.end + 0.2)).toFixed(3);
    pieces.forEach((piece, i) => {
      const { place, at, from, to } = piece;
      const u = ramp(t, from, to);
      if (u <= 0) return write(piece, piece.transform, LAYER.behind, "0");
      if (u < 1) return fly(piece, u, eye);
      if (i === last && dark > 0) {
        const size = Math.min((w * (w < 700 ? 0.9 : 0.5)) / place.w, Math.min(h * 0.6, under - bar - 36) / place.h);
        // On short screens it sits lower, clear of the header.
        const lower = Math.max(0, bar + 26 + (place.h * size) / 2 - room.middle) / camera.scale;
        const by = mix(1, size / camera.scale, dark);
        return hold(piece, mix(at[0], camera.x, dark), mix(at[1], camera.y + lower, dark), by, LAYER.held);
      }
      if (i === picked) return come(piece, camera);
      // The one before it glides back over the rest.
      write(piece, `translate(${place.x}px, ${place.y}px)`, "gliding" in piece.el.dataset ? LAYER.held : LAYER.landed);
    });
  }

  /** Brings one forward at a size that's easy to read, without going off the screen. */
  function come(piece: Piece, camera: Camera) {
    const { type, place, at } = piece;
    // Between the header and the words under the wall.
    const [top, bottom] = [bar + 26, told.hasAttribute("data-over") ? h - 16 : foot - 10];
    const [across, down] = [(w - 32) / place.w, (bottom - top) / place.h];
    const size = Math.min(across, down, Math.max(camera.scale * 1.15, (w < 700 ? 22 : 28) / type));
    const keep = (middle: number, half: number, low: number, high: number) => clamp(middle, low + half, high - half);
    const x = keep(w / 2 + (at[0] - camera.x) * camera.scale, (place.w * size) / 2, 16, w - 16);
    const y = keep(room.middle + (at[1] - camera.y) * camera.scale, (place.h * size) / 2, top, bottom);
    hold(piece, camera.x + (x - w / 2) / camera.scale, camera.y + (y - room.middle) / camera.scale, size / camera.scale, LAYER.picked);
  }

  function pick(i: number) {
    if (i === picked) return;
    // Both glide: this one forward, and the one before it back.
    const before = picked;
    for (const which of [before, i]) if (pieces[which]) pieces[which].el.dataset.gliding = "";
    window.setTimeout(() => {
      if (picked === before || !pieces[before]) return;
      delete pieces[before].el.dataset.gliding;
      if (pieces[before].layer === LAYER.held) write(pieces[before], pieces[before].transform);
    }, 320);
    picked = i;
    list.toggleAttribute("data-picked", i >= 0);
    root.toggleAttribute("data-used", root.hasAttribute("data-used") || i >= 0);
    const t = shown;
    shown = NaN;
    if (!Number.isNaN(t)) draw(t);
  }

  /** Pointing, tapping and the keyboard. `show` scrolls to the finished wall. */
  function listen(show: () => void) {
    const on = <E extends Event>(type: string, heard: (event: E) => void) =>
      list.addEventListener(type, heard as EventListener, { signal });
    const indexOf = (event: Event) => items.findIndex((el) => el.contains(event.target as Node));
    let waiting = 0;
    let finger = false;
    on("pointerdown", (event: PointerEvent) => (finger = event.pointerType !== "mouse"));
    const isMouse = ({ pointerType }: PointerEvent) => pointerType === "mouse";
    const point = (event: PointerEvent) => {
      // A pointer on its way across the wall isn't pointing at anything.
      window.clearTimeout(waiting);
      waiting = window.setTimeout(() => up(shown) && pick(indexOf(event)), picked < 0 ? 90 : 40);
    };
    window.addEventListener("pointermove", (event) => isMouse(event) && mouse.see(event), { signal, passive: true });
    // When the wall lands under a mouse that isn't moving, all of it stays in view.
    on("pointerover", (event: PointerEvent) => isMouse(event) && mouse.moved(event) && point(event));
    // Once it moves, it may still be over the same one.
    on("pointermove", (event: PointerEvent) => isMouse(event) && !mouse.moved() && mouse.moved(event) && point(event));
    on("pointerleave", (event: PointerEvent) => {
      window.clearTimeout(waiting);
      if (isMouse(event) && mouse.moved()) pick(-1);
    });
    on("click", (event: MouseEvent) => {
      // The first tap brings one forward. The next one opens it.
      const i = indexOf(event);
      if (!finger || i === picked) return;
      event.preventDefault();
      mouse.rest();
      pick(i);
    });
    on("focusin", (event: FocusEvent) => {
      if (!(event.target as Element).matches(":focus-visible")) return;
      // The cards slide around under a mouse that was left on the wall. It has to move again to take over.
      mouse.rest();
      build();
      show();
      if (up(shown)) pick(indexOf(event));
      else window.setTimeout(() => up(shown) && document.activeElement === event.target && pick(indexOf(event)), 120);
    });
    on("focusout", () => pick(-1));
  }

  return {
    measure,
    build,
    draw,
    listen,
    /** Places on the finished wall, for something else to start from, and how big to be there. */
    scatter(count: number): [number, number, number][] {
      build();
      const sizes = pieces.map(({ place: { w, h } }) => w * h);
      const total = sizes.reduce((sum, size) => sum + size, 0);
      return Array.from({ length: count }, () => {
        let left = random(total);
        const { place } = pieces[Math.max(0, sizes.findIndex((size) => (left -= size) < 0))];
        const [x, y] = [place.x + Math.random() * place.w, place.y + Math.random() * place.h];
        return [w / 2 + (x - mx) * zoom.whole, room.middle + (y - my) * zoom.whole, 3];
      });
    },
    stop: () => window.clearTimeout(resting),
  };
}
