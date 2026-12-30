import type { OfficialBadge } from '../data/championship';

interface OfficialBadgeMarkProps {
  badge: OfficialBadge;
  size?: number;
}

export function OfficialBadgeMark({ badge, size = 180 }: OfficialBadgeMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 240"
      role="img"
      aria-label={`${badge.title} — ${badge.subtitle}`}
      className="select-none shrink-0"
    >
      <circle cx="120" cy="120" r="110" fill={badge.surfaceHex} />
      <circle
        cx="120"
        cy="120"
        r="101"
        fill="none"
        stroke={badge.accentHex}
        strokeWidth="3"
      />
      <circle
        cx="120"
        cy="120"
        r="92"
        fill="none"
        stroke={badge.accentHex}
        strokeWidth="1"
        strokeDasharray="3 5"
        opacity="0.85"
      />

      {/* Precision compass star */}
      <polygon
        points="120,44 127,71 148,58 134,82 162,86 135,96 144,120 120,104 96,120 105,96 78,86 106,82 92,58 113,71"
        fill={badge.accentHex}
      />
      <circle cx="120" cy="86" r="10" fill={badge.surfaceHex} />
      <text
        x="120"
        y="90"
        textAnchor="middle"
        fill="#E8CE82"
        fontSize="11"
        fontWeight="700"
        fontFamily="Cormorant Garamond, Georgia, serif"
      >
        {badge.monogram}
      </text>

      {/* Architectural divider */}
      <line
        x1="64"
        y1="136"
        x2="176"
        y2="136"
        stroke={badge.accentHex}
        strokeWidth="1"
        opacity="0.6"
      />

      {/* Badge caption */}
      <text
        x="120"
        y="156"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="13.5"
        fontWeight="600"
        fontFamily="Cormorant Garamond, Georgia, serif"
        letterSpacing="0.4"
      >
        {badge.title}
      </text>
      <text
        x="120"
        y="174"
        textAnchor="middle"
        fill="#E8CE82"
        fontSize="8.2"
        fontWeight="500"
        fontFamily="IBM Plex Mono, monospace"
        letterSpacing="0.7"
      >
        {badge.subtitle}
      </text>
      <text
        x="120"
        y="196"
        textAnchor="middle"
        fill="#C9C0B1"
        fontSize="7"
        fontWeight="500"
        fontFamily="Plus Jakarta Sans, sans-serif"
        letterSpacing="1.1"
      >
        NEXATHON · 2027
      </text>
    </svg>
  );
}
