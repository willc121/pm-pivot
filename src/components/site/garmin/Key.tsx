import type { ReactNode } from "react";
import { key } from "./chart";

type Entry = { mark: ReactNode; name: string };
const square = (color: string) => <i style={{ background: color }} />;

/** What the colors mean. `on` lists the steps it belongs to, on the page that has them. */
function List({ of, on }: { of: Entry[]; on?: string }) {
  return (
    <ul data-on={on}>
      {of.map(({ mark, name }) => (
        <li key={name}>
          {mark}
          {name}
        </li>
      ))}
    </ul>
  );
}

const activities = key.map(({ name, color }) => ({ mark: square(color), name }));
const Key = ({ on }: { on?: string }) => <List of={activities} on={on} />;
export default Key;

export const FitnessKey = ({ on }: { on?: string }) => (
  <List of={[{ mark: square("var(--signal)"), name: "VO2 max, a measure of aerobic fitness" }]} on={on} />
);

export const LoadKey = ({ usual, on }: { usual: number; on?: string }) => (
  <List
    of={[
      { mark: square("var(--signal)"), name: "Training load, by week" },
      { mark: <i className="dots" />, name: `Average of the last four, ${usual}` },
    ]}
    on={on}
  />
);
