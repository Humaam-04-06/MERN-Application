/** Bespoke geometric isometric crate seal representing STOW. */
export function StowLogoMark({ size = 28, className = '' }) {
  return (
    <svg
      data-testid="stow-logo-mark"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="64" height="64" rx="16" fill="#3F612D" />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="13"
        stroke="#FEFADC"
        strokeOpacity="0.22"
        strokeWidth="2"
      />
      <path d="M32 13L50 23.2V42.8L32 53L14 42.8V23.2L32 13Z" fill="#FEFADC" />
      <path d="M32 13L50 23.2L32 33.4L14 23.2L32 13Z" fill="#FFFDF0" />
      <path d="M32 33.4L50 23.2V42.8L32 53V33.4Z" fill="#F3D8BF" />
      <path
        d="M32 33.4V53M32 33.4L50 23.2M32 33.4L14 23.2"
        stroke="#2F4B21"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M24 17.5L42 27.7L38 30L20 19.8L24 17.5Z" fill="#FEEA00" />
      <path
        d="M32 13L50 23.2V42.8L32 53L14 42.8V23.2L32 13Z"
        stroke="#1D2B14"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Combined STOW logo lockup (crate seal + display wordmark) for headers and loaders. */
export function StowBrandLogo({
  label = 'STOW',
  size = 28,
  className = '',
  wordmarkClassName = '',
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`.trim()}>
      <StowLogoMark size={size} className="shrink-0" />
      <span className={`font-display tracking-tight ${wordmarkClassName}`.trim()}>
        {label}
      </span>
    </span>
  );
}
