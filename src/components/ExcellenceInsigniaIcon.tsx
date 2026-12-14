import React from 'react';

interface ExcellenceInsigniaIconProps {
  className?: string;
  locked?: boolean;
}

/**
 * Pathfinder "Insígnia de Excelência" honor ribbon bar & crest:
 * Crimson-red stitched fabric bar with double gold trim, flanking laurel sprigs,
 * miniature triangular Desbravadores crest, crowning gold star, and "EXCELÊNCIA" label.
 */
export const ExcellenceInsigniaIcon: React.FC<ExcellenceInsigniaIconProps> = ({
  className = 'h-12 w-24',
  locked = false,
}) => {
  return (
    <svg
      viewBox="0 0 120 64"
      role="img"
      aria-label="Insígnia de Excelência dos Desbravadores"
      className={`${className} shrink-0 ${locked ? 'opacity-35 grayscale' : ''}`}
    >
      <defs>
        <linearGradient id="insigniaGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id="insigniaCrimson" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
      </defs>

      {/* Outer gold metallic border */}
      <rect
        x="4"
        y="12"
        width="112"
        height="46"
        rx="10"
        fill="url(#insigniaGold)"
        stroke="#422006"
        strokeWidth="2.4"
      />

      {/* Crimson ribbon field */}
      <rect
        x="8.5"
        y="16.5"
        width="103"
        height="37"
        rx="6.5"
        fill="url(#insigniaCrimson)"
      />

      {/* Subtle stitched golden inner border */}
      <rect
        x="11.5"
        y="19.5"
        width="97"
        height="31"
        rx="4.5"
        fill="none"
        stroke="#FEF08A"
        strokeOpacity="0.6"
        strokeWidth="1.2"
        strokeDasharray="3 2.5"
      />

      {/* Left golden laurel leaves */}
      <g fill="url(#insigniaGold)">
        <ellipse cx="23" cy="30" rx="5.5" ry="2.2" transform="rotate(-32 23 30)" />
        <ellipse cx="21" cy="36" rx="5.5" ry="2.2" transform="rotate(-8 21 36)" />
        <ellipse cx="24" cy="42" rx="5.2" ry="2.1" transform="rotate(24 24 42)" />
      </g>

      {/* Right golden laurel leaves */}
      <g fill="url(#insigniaGold)">
        <ellipse cx="97" cy="30" rx="5.5" ry="2.2" transform="rotate(32 97 30)" />
        <ellipse cx="99" cy="36" rx="5.5" ry="2.2" transform="rotate(8 99 36)" />
        <ellipse cx="96" cy="42" rx="5.2" ry="2.1" transform="rotate(-24 96 42)" />
      </g>

      {/* Crowning 5-point excellence star */}
      <polygon
        points="60,2 62.9,8.4 69.8,9.1 64.5,13.6 66.1,20.4 60,16.8 53.9,20.4 55.5,13.6 50.2,9.1 57.1,8.4"
        fill="url(#insigniaGold)"
        stroke="#422006"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Center Pathfinder miniature triangle shield */}
      <polygon
        points="49,23 71,23 60,39"
        fill="url(#insigniaGold)"
        stroke="#422006"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <polygon points="53,25.5 67,25.5 60,35.5" fill="#1D4ED8" />

      {/* EXCELÊNCIA gold banner text */}
      <text
        x="60"
        y="48.5"
        textAnchor="middle"
        fill="#FEF08A"
        fontFamily="Fredoka, sans-serif"
        fontWeight="700"
        fontSize="9.5"
        letterSpacing="0.8"
      >
        EXCELÊNCIA
      </text>
    </svg>
  );
};
