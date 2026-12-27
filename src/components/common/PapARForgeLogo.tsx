import React, { useId } from 'react';
import { useTheme } from '../../lib/theme';

interface PapARForgeLogoProps {
  variant?: 'full' | 'icon' | 'compact';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showBadge?: boolean;
  /** Force a specific wordmark contrast tone (e.g. 'dark' over photography) */
  tone?: 'auto' | 'dark' | 'light';
}

export const PapARForgeLogo: React.FC<PapARForgeLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
  showBadge = false,
  tone = 'auto',
}) => {
  const { isLight: themeIsLight } = useTheme();
  const isLightSurface = tone === 'auto' ? themeIsLight : tone === 'light';
  const uid = useId().replace(/:/g, '');

  const sizeMap = {
    xs: { icon: 22, font: 'text-xs', badge: 'text-[8px]', gap: 'gap-1.5' },
    sm: { icon: 28, font: 'text-[15px]', badge: 'text-[9px]', gap: 'gap-2' },
    md: { icon: 34, font: 'text-[17px]', badge: 'text-[9.5px]', gap: 'gap-2.5' },
    lg: { icon: 42, font: 'text-[22px]', badge: 'text-[10px]', gap: 'gap-3' },
    xl: { icon: 54, font: 'text-[28px]', badge: 'text-[11px]', gap: 'gap-3.5' },
  };

  const { icon: iconDim, font: fontSize, badge: badgeSize, gap: gapSize } = sizeMap[size] || sizeMap.md;

  const baseId = `${uid}-base`;
  const cubeTopId = `${uid}-top`;
  const cubeLeftId = `${uid}-left`;
  const cubeRightId = `${uid}-right`;
  const planeId = `${uid}-plane`;

  const IconSVG = (
    <div
      className="relative shrink-0 flex items-center justify-center select-none"
      style={{ width: iconDim, height: iconDim }}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          {/* Rounded Cobalt-Slate Tile Backing */}
          <linearGradient id={baseId} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isLightSurface ? '#1E3A8A' : '#172554'} />
            <stop offset="100%" stopColor={isLightSurface ? '#0F172A' : '#090D16'} />
          </linearGradient>

          {/* Folded Paper Plane Surface (Print-to-Digital Anchor) */}
          <linearGradient id={planeId} x1="9" y1="28" x2="39" y2="39" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>

          {/* Rising Spatial Cube — Top Facet */}
          <linearGradient id={cubeTopId} x1="15" y1="10" x2="33" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67E8F9" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>

          {/* Rising Spatial Cube — Left Facet */}
          <linearGradient id={cubeLeftId} x1="15" y1="18" x2="24" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>

          {/* Rising Spatial Cube — Right Facet */}
          <linearGradient id={cubeRightId} x1="24" y1="18" x2="33" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#312E81" />
          </linearGradient>
        </defs>

        {/* Crisp Squircle Studio Mark Container */}
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="11"
          fill={`url(#${baseId})`}
          stroke={isLightSurface ? '#1D4ED8' : '#3B82F6'}
          strokeOpacity={isLightSurface ? '0.35' : '0.45'}
          strokeWidth="1.25"
        />

        {/* Subtle Optical Print Registration Corner Brackets */}
        <path
          d="M9 13.5V10.5C9 9.67 9.67 9 10.5 9H13.5"
          stroke="#60A5FA"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        <path
          d="M34.5 9H37.5C38.33 9 39 9.67 39 10.5V13.5"
          stroke="#60A5FA"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />

        {/* Angled Printed Paper Sheet Plane with crisp folded corner */}
        <path
          d="M12.5 29L24 23.2L35.5 29L30 37.5H12.5L9.5 32.5L12.5 29Z"
          fill={`url(#${planeId})`}
          fillOpacity="0.96"
        />
        {/* Turned-up paper corner fold (Paper-to-Digital Lift) */}
        <path
          d="M35.5 29L30 37.5L38 33.2L35.5 29Z"
          fill="#60A5FA"
        />

        {/* Rising Spatial 3D Forged AR Cube */}
        <path
          d="M24 9.5L33.5 15L24 20.5L14.5 15L24 9.5Z"
          fill={`url(#${cubeTopId})`}
        />
        <path
          d="M14.5 15L24 20.5V31.5L14.5 26V15Z"
          fill={`url(#${cubeLeftId})`}
        />
        <path
          d="M24 20.5L33.5 15V26L24 31.5V20.5Z"
          fill={`url(#${cubeRightId})`}
        />

        {/* Clean Inner Facet Highlight Edge */}
        <path
          d="M24 20.5V31.5M24 20.5L14.5 15M24 20.5L33.5 15"
          stroke="#E0F2FE"
          strokeWidth="1.05"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.8"
        />
      </svg>
    </div>
  );

  if (variant === 'icon') {
    return IconSVG;
  }

  return (
    <div className={`inline-flex items-center ${gapSize} select-none ${className}`}>
      {IconSVG}

      <div className="flex flex-col justify-center leading-none">
        <div className={`flex items-baseline tracking-tight whitespace-nowrap ${fontSize}`}>
          <span className={isLightSurface ? 'text-[#0F172A] font-semibold' : 'text-slate-100 font-semibold'}>
            pap
          </span>
          <span className={isLightSurface ? 'text-[#0284C7] font-extrabold tracking-normal' : 'text-[#38BDF8] font-extrabold tracking-normal'}>
            AR
          </span>
          <span
            className={`ml-1 font-bold ${
              isLightSurface ? 'text-[#1D4ED8]' : 'text-[#93C5FD]'
            }`}
          >
            Forge
          </span>
        </div>
        {showBadge && (
          <span
            className={`${badgeSize} font-medium mt-1 whitespace-nowrap ${
              isLightSurface ? 'text-[#475569]' : 'text-slate-400'
            }`}
          >
            Spatial Print Studio
          </span>
        )}
      </div>
    </div>
  );
};
