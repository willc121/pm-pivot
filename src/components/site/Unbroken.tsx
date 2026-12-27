/** Keeps "post-quantum" on one line. A browser would break it after the hyphen. */
export default function Unbroken({ children }: { children: string }) {
  return children.split(/(post-quantum)/i).map((part, i) =>
    i % 2 ? (
      <span key={i} className="unbroken">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
