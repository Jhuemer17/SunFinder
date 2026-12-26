const PATHS = {
  list: <path d="M7.5 5.2h9M7.5 10h9M7.5 14.8h9M3.5 5.2h.01M3.5 10h.01M3.5 14.8h.01" />,
  map: (
    <>
      <path d="M10 17.5s5.5-4.7 5.5-9a5.5 5.5 0 1 0-11 0c0 4.3 5.5 9 5.5 9Z" />
      <circle cx="10" cy="8.5" r="1.9" />
    </>
  ),
  sun: (
    <>
      <circle cx="10" cy="10" r="3.6" />
      <path d="M10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1 1M14.3 14.3l1 1M15.3 4.7l-1 1M5.7 14.3l-1 1" />
    </>
  ),
  temp: <path d="M12 11.5V5a2 2 0 1 0-4 0v6.5a3.5 3.5 0 1 0 4 0Z" />,
  wind: <path d="M2.5 8h9a2.3 2.3 0 1 0-2.2-3M2.5 11.5h12a2.3 2.3 0 1 1-2.2 3" />,
  rain: <path d="M10 3c2.8 3.3 4.5 5.7 4.5 8a4.5 4.5 0 1 1-9 0c0-2.3 1.7-4.7 4.5-8Z" />,
  moon: <path d="M16 11.7A6.5 6.5 0 0 1 8.3 4a6.5 6.5 0 1 0 7.7 7.700Z" />,
  back: <path strokeWidth="2.4" d="M12.5 4 6.5 10l6 6" />,
  info: <path strokeWidth="2.4" d="M10 9v6M10 5h.01" />,
  plus: <path strokeWidth="2.2" d="M10 4.500v11M4.5 10h11" />,
  minus: <path strokeWidth="2.2" d="M4.5 10h11" />,
  chevron: <path strokeWidth="2.7" d="m5 7.8 5 5 5-5" />,
};

export type IconName = keyof typeof PATHS;

export const Icon = ({ name, className }: { name: IconName; className?: string }) => (
  <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {PATHS[name]}
  </svg>
);

export const GpsIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M14.3 1.7c.4.4.4 1 .2 1.5L10 13.9c-.4 1-1.8.9-2.1-.1L6.8 9.2 2.2 8.1c-1-.3-1.1-1.7-.1-2.1l10.7-4.5c.5-.2 1.1-.1 1.5.2Z" />
  </svg>
);

/** Logo aus docs/design/icon.svg, hier als Bauteil, damit Nadel und Strahlen einzeln landen können */
export const Logo = () => (
  <svg viewBox="0 0 1024 1024" aria-hidden="true">
    <defs>
      <linearGradient id="sf-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a55d6" /><stop offset="1" stopColor="#3fa9ff" /></linearGradient>
      <linearGradient id="sf-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffdc4a" /><stop offset="1" stopColor="#ffbe1a" /></linearGradient>
      <linearGradient id="sf-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3ec94f" /><stop offset="1" stopColor="#168a3a" /></linearGradient>
    </defs>
    <rect width="1024" height="1024" fill="url(#sf-sky)" />
    <path d="M0 890C250 775 774 775 1024 890V1024H0Z" fill="url(#sf-hill)" />
    <g transform="translate(-61.4 -60) scale(1.12)">
      <g className="sf-rays" stroke="#ffdc4a" strokeWidth="46" strokeLinecap="round">
        <path d="M512 215V163M679.1 275.8 712.5 236M768.1 429.9 819.3 420.9M737.2 605 782.2 631M344.9 275.8 311.5 236M255.9 429.9 204.7 420.9M286.8 605 241.8 631" />
      </g>
      <g className="sf-pin">
        <path d="M350.7 575.4A190 190 0 1 1 673.3 575.4L512 826Z" fill="url(#sf-sun)" stroke="url(#sf-sun)" strokeWidth="26" strokeLinejoin="round" />
        <circle cx="512" cy="475" r="84" fill="#fff" />
      </g>
    </g>
  </svg>
);
