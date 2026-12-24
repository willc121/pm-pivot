import { key } from "./chart";

export default function Key() {
  return (
    <ul>
      {key.map((kind) => (
        <li key={kind.name}>
          <i style={{ background: kind.color }} />
          {kind.name}
        </li>
      ))}
    </ul>
  );
}
