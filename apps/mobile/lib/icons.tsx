/**
 * SpaceCadet icon set for React Native: the same Lucide-style stroke
 * geometry as the web icons in `apps/web/components/icons.tsx` — 24×24
 * grid, 2px stroke, rounded caps — rendered with react-native-svg so web
 * and Android stay pixel-consistent. Every icon is decorative-only here;
 * interactive elements carry their own accessibilityLabel.
 */
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { ReactNode } from 'react';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

function IconCanvas({ size = 20, children }: { size?: number; children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      {children}
    </Svg>
  );
}

function strokeProps(color: string, strokeWidth: number) {
  return {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none' as const,
  };
}

export function IconSearch({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Circle cx="11" cy="11" r="8" {...s} />
      <Path d="m21 21-4.3-4.3" {...s} />
    </IconCanvas>
  );
}

export function IconHeart({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" {...s} />
    </IconCanvas>
  );
}

export function IconHeartFilled({ size = 20, color = '#159B63' }: IconProps) {
  return (
    <IconCanvas size={size}>
      <Path
        d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
        fill={color}
      />
    </IconCanvas>
  );
}

export function IconMapPin({ size = 20, color = '#075C3B', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" {...s} />
      <Circle cx="12" cy="10" r="3" {...s} />
    </IconCanvas>
  );
}

export function IconCompass({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Circle cx="12" cy="12" r="10" {...s} />
      <Polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" {...s} />
    </IconCanvas>
  );
}

export function IconHome({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" {...s} />
      <Path d="M9 22V12h6v10" {...s} />
    </IconCanvas>
  );
}

export function IconBuilding({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Rect x="4" y="2" width="16" height="20" rx="2" {...s} />
      <Path d="M9 22v-4h6v4" {...s} />
      <Circle cx="8" cy="6" r="0.6" fill={color} />
      <Circle cx="16" cy="6" r="0.6" fill={color} />
      <Circle cx="12" cy="6" r="0.6" fill={color} />
      <Circle cx="8" cy="10" r="0.6" fill={color} />
      <Circle cx="16" cy="10" r="0.6" fill={color} />
      <Circle cx="12" cy="10" r="0.6" fill={color} />
    </IconCanvas>
  );
}

export function IconLand({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M3 20h18" {...s} />
      <Path d="M5 20c1.5-4 3-7 7-7s5.5 3 7 7" {...s} />
      <Path d="M12 13V6" {...s} />
      <Path d="M12 6c0-1.5 1.5-2.5 3-2.5 0 1.5-1 2.5-3 2.5Z" {...s} />
      <Path d="M12 8c0-1.5-1.5-2.5-3-2.5 0 1.5 1 2.5 3 2.5Z" {...s} />
    </IconCanvas>
  );
}

export function IconCar({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" {...s} />
      <Circle cx="7" cy="17" r="2" {...s} />
      <Path d="M9 17h6" {...s} />
      <Circle cx="17" cy="17" r="2" {...s} />
    </IconCanvas>
  );
}

export function IconWrench({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" {...s} />
    </IconCanvas>
  );
}

export function IconBed({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M2 4v16" {...s} />
      <Path d="M2 8h18a2 2 0 0 1 2 2v10" {...s} />
      <Path d="M2 17h20" {...s} />
      <Path d="M6 8v9" {...s} />
    </IconCanvas>
  );
}

export function IconUser({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" {...s} />
      <Circle cx="12" cy="7" r="4" {...s} />
    </IconCanvas>
  );
}

export function IconCalendar({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M8 2v4" {...s} />
      <Path d="M16 2v4" {...s} />
      <Rect x="3" y="4" width="18" height="18" rx="2" {...s} />
      <Path d="M3 10h18" {...s} />
    </IconCanvas>
  );
}

export function IconShield({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" {...s} />
      <Path d="m9 12 2 2 4-4" {...s} />
    </IconCanvas>
  );
}

export function IconFlag({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" {...s} />
      <Line x1="4" x2="4" y1="22" y2="15" {...s} />
    </IconCanvas>
  );
}

export function IconImage({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Rect x="3" y="3" width="18" height="18" rx="2" {...s} />
      <Circle cx="9" cy="9" r="2" {...s} />
      <Path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" {...s} />
    </IconCanvas>
  );
}

export function IconPlus({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M5 12h14" {...s} />
      <Path d="M12 5v14" {...s} />
    </IconCanvas>
  );
}

export function IconCheck({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M20 6 9 17l-5-5" {...s} />
    </IconCanvas>
  );
}

export function IconAlert({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Circle cx="12" cy="12" r="10" {...s} />
      <Line x1="12" x2="12" y1="8" y2="12" {...s} />
      <Line x1="12" x2="12.01" y1="16" y2="16" {...s} />
    </IconCanvas>
  );
}

export function IconMessage({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" {...s} />
    </IconCanvas>
  );
}

export function IconSend({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="m22 2-7 20-4-9-9-4Z" {...s} />
      <Path d="M22 2 11 13" {...s} />
    </IconCanvas>
  );
}

export function IconBell({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" {...s} />
      <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" {...s} />
    </IconCanvas>
  );
}

export function IconChevronRight({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="m9 18 6-6-6-6" {...s} />
    </IconCanvas>
  );
}

export function IconChevronLeft({ size = 20, color = '#1D2420', strokeWidth = 2 }: IconProps) {
  const s = strokeProps(color, strokeWidth);
  return (
    <IconCanvas size={size}>
      <Path d="m15 18-6-6 6-6" {...s} />
    </IconCanvas>
  );
}

/** Forest tile with lime square orbit — identical geometry to web LogoMark. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" accessibilityElementsHidden>
      <Rect width="36" height="36" rx="6" fill="#075C3B" />
      <Rect x="12.5" y="12.5" width="11" height="11" rx="2" fill="#C5F36B" />
      <Rect
        x="7"
        y="15.5"
        width="22"
        height="5"
        rx="1"
        fill="none"
        stroke="#C5F36B"
        strokeWidth="1.6"
        opacity={0.95}
        rotation={-22}
        origin="18, 18"
      />
      <Circle cx="28.6" cy="12.8" r="1.8" fill="#C5F36B" />
    </Svg>
  );
}
