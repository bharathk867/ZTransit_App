export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="8"
          fill={dark ? '#2563EB' : '#0F172A'}
        />
        <path
          d="M8.5 10.5H23.5L13.5 21.5H23.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8.5" cy="10.5" r="2" fill="#93C5FD" />
        <circle cx="23.5" cy="21.5" r="2" fill="#93C5FD" />
      </svg>
      <span
        className={`font-display text-lg font-bold tracking-tight whitespace-nowrap ${
          dark ? 'text-white' : 'text-slate-900'
        }`}
      >
        ZTransit
      </span>
    </div>
  );
}
