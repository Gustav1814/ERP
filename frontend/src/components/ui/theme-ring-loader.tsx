/**
 * Uiverse-style quad ring loader; stroke colors come from theme CSS vars
 * (--accent, --indigo, --sky, --pink) set by themeToCssVars on the app root.
 */
export function ThemeRingLoader({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`erp-pl ${className}`}
      viewBox="0 0 240 240"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <circle className="erp-pl__ring erp-pl__ring--a" cx="120" cy="120" r="105" fill="none" />
      <circle className="erp-pl__ring erp-pl__ring--b" cx="120" cy="120" r="35" fill="none" />
      <circle className="erp-pl__ring erp-pl__ring--c" cx="120" cy="120" r="70" fill="none" />
      <circle
        className="erp-pl__ring erp-pl__ring--d"
        cx="120"
        cy="120"
        r="70"
        fill="none"
        transform="rotate(180 120 120)"
      />
    </svg>
  );
}
