export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      width={size}
      height={size}
      fill="none"
      aria-label="FahmNotes Logo"
      style={{ display: 'block', background: 'transparent', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="fnGradInline" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C93FF" />
          <stop offset="55%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <path
        d="M32 22h42l22 22v62a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"
        stroke="url(#fnGradInline)"
        strokeWidth="6.5"
        strokeLinejoin="round"
      />
      <path
        d="M74 22v22h22"
        stroke="url(#fnGradInline)"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44 86V52h28"
        stroke="url(#fnGradInline)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M44 69h20" stroke="url(#fnGradInline)" strokeWidth="7" strokeLinecap="round" />
      <circle cx="78" cy="69" r="5.5" fill="#5EEAD4" />
      <circle cx="68" cy="86" r="4.5" fill="#7C93FF" />
      <path d="M78 69L68 86" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}
