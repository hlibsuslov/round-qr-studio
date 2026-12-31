/** The brand mark, as in public/logo.svg. Sharp at 24, 48, 72 px and so on. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M15 22.583V15H9V9h6v6h7.583A11 11 0 1 0 15 22.583Z" />
      <path d="M17 17h6v6h-6z" />
    </svg>
  );
}
