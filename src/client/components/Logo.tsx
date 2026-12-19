export function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id="lg-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d8ff5a" />
          <stop offset="1" stopColor="#7ee000" />
        </linearGradient>
      </defs>
      <path d="M32 3 L58 11 V33 C58 48 46 58 32 61 C18 58 6 48 6 33 V11 Z" fill="url(#lg-shield)" />
      <path d="M32 8 L53 14.5 V33 C53 45 43.5 53 32 55.8 C20.5 53 11 45 11 33 V14.5 Z" fill="#0a0f1c" />
      <text x="32" y="36" textAnchor="middle" dominantBaseline="middle" fontFamily="Kanit, Inter, sans-serif" fontWeight="800" fontStyle="italic" fontSize="17" fill="#d8ff5a" letterSpacing="-0.5">
        RB10
      </text>
      <circle cx="32" cy="48" r="2.2" fill="#d8ff5a" />
    </svg>
  );
}
