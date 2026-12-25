/** A link to where something came from. `label` is for screen readers, when the words need the text around them. */
export default function Source({ href, label, children }: { href: string; label?: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={label}>
      {children}
    </a>
  );
}
