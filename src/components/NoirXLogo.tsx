import React from 'react';

interface NoirXLogoProps {
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const NoirXLogo: React.FC<NoirXLogoProps> = ({
  showText = true,
  size = 'md',
  className = '',
}) => {
  const iconDim = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-9 w-9' : 'h-7 w-7';
  const textSize =
    size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="9"
          fill="#0a0a0a"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.5"
        />
        {/* Cinema frame corner notches */}
        <path
          d="M8.5 11.5V9.5C8.5 8.95 8.95 8.5 9.5 8.5H11.5M24.5 8.5H26.5C27.05 8.5 27.5 8.95 27.5 9.5V11.5M8.5 24.5V26.5C8.5 27.05 8.95 27.5 9.5 27.5H11.5M24.5 27.5H26.5C27.05 27.5 27.5 27.05 27.5 26.5V24.5"
          stroke="rgba(255,255,255,0.38)"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        {/* Geometric NX / Play prism monogram */}
        <path
          d="M11.5 24V12L18 19.5L24.5 12V24"
          stroke="#ffffff"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 24L21.5 15"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>

      {showText && (
        <span
          className={`font-display ${textSize} font-extrabold tracking-tight text-white leading-none`}
        >
          Noir<span className="text-white/55">X</span>
        </span>
      )}
    </span>
  );
};
