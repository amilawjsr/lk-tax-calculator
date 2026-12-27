/** A coin cut by the tax steps: what you keep above, tax below. The same drawing is in app/icon.svg. */
export function Logo() {
  return (
    <span className="logo flex items-center gap-2 text-lg font-semibold tracking-tight">
      <svg aria-hidden viewBox="0 0 64 64" className="h-7 w-7 shrink-0 overflow-visible">
        <path className="logo-keep" d="M5.3 47.75H21.75V34.75H38.75V21.75H61.26A31 31 0 1 0 5.3 47.75Z" />
        <path className="logo-tax" d="M8.53 52.25H26.25V39.25H43.25V26.25H62.46A31 31 0 0 1 8.53 52.25Z" />
      </svg>
      <span className="whitespace-nowrap max-[359px]:sr-only">LK Tax</span>
    </span>
  );
}
