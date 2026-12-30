import { CHAMPIONSHIP_CONFIG, type OfficialBadge } from '../data/championship';

interface OfficialBadgeMarkProps {
  badge: OfficialBadge;
  size?: number;
}

export function OfficialBadgeMark({ badge, size = 180 }: OfficialBadgeMarkProps) {
  const clipId = `sarlayash-badge-clip-${badge.id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 240"
      role="img"
      aria-label={`${badge.title} — ${badge.subtitle} (SarlaYash Blessings Official Seal)`}
      className="select-none shrink-0"
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="120" cy="84" r="46" />
        </clipPath>
      </defs>

      <circle cx="120" cy="120" r="112" fill={badge.surfaceHex} />
      <circle
        cx="120"
        cy="120"
        r="104"
        fill="none"
        stroke={badge.accentHex}
        strokeWidth="3"
      />
      <circle
        cx="120"
        cy="120"
        r="96"
        fill="none"
        stroke={badge.accentHex}
        strokeWidth="1"
        strokeDasharray="3 5"
        opacity="0.85"
      />

      {/* Locked Official SarlaYash Blessings Golden Star Emblem */}
      <circle
        cx="120"
        cy="84"
        r="49"
        fill="#060C18"
        stroke={badge.accentHex}
        strokeWidth="2"
      />
      <image
        href={CHAMPIONSHIP_CONFIG.assets.officialLogo}
        x="74"
        y="38"
        width="92"
        height="92"
        preserveAspectRatio="xMidYMid meet"
        clipPath={`url(#${clipId})`}
      />

      {/* Architectural divider */}
      <line
        x1="58"
        y1="142"
        x2="182"
        y2="142"
        stroke={badge.accentHex}
        strokeWidth="1"
        opacity="0.6"
      />

      {/* Badge caption */}
      <text
        x="120"
        y="162"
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
        y="179"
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
        y="198"
        textAnchor="middle"
        fill="#C9C0B1"
        fontSize="6.6"
        fontWeight="500"
        fontFamily="Plus Jakarta Sans, sans-serif"
        letterSpacing="1"
      >
        SARLAYASH · NEXATHON · 2027
      </text>
    </svg>
  );
}
