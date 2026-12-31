import { decision as words } from "@/content/medevac";
import { letGo } from "../focus";
import { wrongIds, type Wrong } from "./days";

export type Pressable = "button" | "p";

/** What else could go wrong. Without scripts nobody can press these, so they're only words. */
export default function Switches({
  as: Switch,
  wrong,
  about,
  press,
}: {
  as: Pressable;
  wrong: Wrong;
  /** The id of the heading they belong to. */
  about: string;
  press: (id: keyof Wrong) => void;
}) {
  return (
    <div className="decide-switches" role="group" aria-labelledby={about}>
      {wrongIds.map((id) => (
        <Switch
          key={id}
          className="decide-switch"
          {...(Switch === "button" && {
            type: "button",
            role: "switch",
            "aria-checked": wrong[id],
            onClick: () => press(id),
            onMouseDown: letGo,
          })}
        >
          {words.days.switches[id]}
        </Switch>
      ))}
    </div>
  );
}
