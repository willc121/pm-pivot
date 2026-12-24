import { sites, type Site } from "./mission";
import { ARROW, plot, type Point } from "./plot";
import { projection, toScreen, type Camera } from "./terrain/camera";

export const FRAME = { width: 1200, height: 750, unit: 1200 };

const overhead = (x: number, y: number, kmPerPixel: number): Camera => ({
  target: [x, y, 1],
  distance: kmPerPixel * FRAME.unit * 1.68,
  pitch: 90,
  heading: 0,
  focal: 1.68,
  anchor: [0.5, 0.5],
  curve: 0,
});
export const stillViews = { near: overhead(77.5, 191.5, 0.112), far: overhead(281, 137, 0.5) };

const names = Object.keys(sites) as Site[];

/** One moment of the mission as a still, for reduced motion and browsers that can't draw the live map. */
export default function StepMap({ now, far }: { now: number; far: boolean }) {
  const view = projection(far ? stillViews.far : stillViews.near, FRAME);
  const p = plot(now, (at) => toScreen(view, at));
  const place = ({ x, y }: Point) => ({ left: `${(x / FRAME.width) * 100}%`, top: `${(y / FRAME.height) * 100}%` });
  const [route, craft] = far ? [p.routes[1], [p.craft[2]]] : [p.routes[0], p.craft.slice(0, 2)];
  return (
    <div className="step-map map" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- only loads in the static version */}
      <img src={`/terrain/still-${far ? "far" : "near"}.avif`} alt="" loading="lazy" width={1200} height={750} />
      <svg viewBox={`0 0 ${FRAME.width} ${FRAME.height}`} preserveAspectRatio="none">
        <path
          className="plan"
          data-flown={route.started}
          d={`M${route.from.x} ${route.from.y}L${route.to.x} ${route.to.y}`}
        />
      </svg>
      {names
        .filter((name) => far || name !== "bagram")
        .map((name) => (
          <i key={name} className="node" style={place(p.site[name])} />
        ))}
      {craft.map((c, i) => (
        <svg
          key={i}
          className="craft"
          viewBox="-12 -12 24 24"
          style={{ ...place(c), transform: `rotate(${((c.angle * 180) / Math.PI).toFixed(1)}deg)` }}
        >
          <path d={ARROW} />
        </svg>
      ))}
      <i className="patient" style={place(p.patient)} />
      {names
        .filter((name) => far || name !== "bagram")
        .map((name) => (
          <b key={name} className="tag tag-site" data-minor={far && name === "pickup"} style={place(p.site[name])}>
            <span>{sites[name].name}</span>
          </b>
        ))}
      <b className="tag tag-craft" style={place(far ? p.craft[2] : p.pair)}>
        <span>{far ? "C-130" : "Two Black Hawks"}</span>
      </b>
    </div>
  );
}
