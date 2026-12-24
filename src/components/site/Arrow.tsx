export default function Arrow({ out = false }: { out?: boolean }) {
  return (
    <svg className="arrow" viewBox="0 0 14 14" aria-hidden="true">
      <path d={out ? "M3 11L11 3M4.5 3H11v6.5" : "M1.5 7h11M8 2.5L12.5 7 8 11.5"} />
    </svg>
  );
}
