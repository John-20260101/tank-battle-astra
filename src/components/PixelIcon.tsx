import type { CSSProperties } from 'react';

export type IconName = 'brand' | 'speaker' | 'muted' | 'expand' | 'collapse' | 'trophy' | 'crosshair' | 'panel' | 'flag' | 'tank' | 'enemy' | 'keyboard' | 'play' | 'pause' | 'reset' | 'enter' | 'shield' | 'chip' | 'close' | 'arrow';

const paths: Record<Exclude<IconName, 'brand' | 'tank' | 'enemy'>, string> = {
  speaker: 'M2 9h4V7h3V5h3v14H9v-2H6v-2H2z M15 8h2v2h2v4h-2v2h-2v-2h2v-4h-2z M18 4h2v3h2v10h-2v3h-2v-3h2V7h-2z',
  muted: 'M2 9h4V7h3V5h3v14H9v-2H6v-2H2z M15 8h2v2h2V8h2v2h-2v4h2v2h-2v-2h-2v2h-2v-2h2v-4h-2z',
  expand: 'M3 3h7v2H5v5H3z M14 3h7v7h-2V5h-5z M3 14h2v5h5v2H3z M19 14h2v7h-7v-2h5z',
  collapse: 'M7 3h2v6H3V7h4z M15 3h2v4h4v2h-6z M3 15h6v6H7v-4H3z M15 15h6v2h-4v4h-2z',
  trophy: 'M6 3h12v2h4v7h-2v2h-4v2h-2v3h4v2H6v-2h4v-3H8v-2H4v-2H2V5h4z M4 7v4h2V7z M18 7v4h2V7z',
  crosshair: 'M2 2h7v2H4v5H2z M15 2h7v7h-2V4h-5z M2 15h2v5h5v2H2z M20 15h2v7h-7v-2h5z M10 6h4v4h4v4h-4v4h-4v-4H6v-4h4z',
  panel: 'M3 3h18v18H3z M5 5v14h14V5z M7 8h3v3H7z M12 8h5v2h-5z M7 14h10v2H7z',
  flag: 'M4 2h3v2h5v2h6V4h3v12h-3v2h-6v-2H7v6H4z',
  keyboard: 'M1 5h22v14H1z M3 7v10h18V7z M5 9h2v2H5z M9 9h2v2H9z M13 9h2v2h-2z M17 9h2v2h-2z M5 13h2v2H5z M9 13h10v2H9z',
  play: 'M5 3h3v2h3v2h3v2h3v2h3v2h-3v2h-3v2h-3v2H8v2H5z',
  pause: 'M5 4h5v16H5z M14 4h5v16h-5z',
  reset: 'M5 4h2v3h3V5h7v2h3v3h2v7h-2v3h-3v2H9v-2H6v-3H4v-3h3v3h3v2h6v-2h3v-6h-2V8h-6v2H8v2H2V5h3z',
  enter: 'M17 4h3v11H8v4H6v-2H4v-2H2v-2h2v-2h2V9h2v3h9z',
  shield: 'M3 4h5V2h8v2h5v11h-2v3h-3v2h-3v2h-2v-2H8v-2H5v-3H3z M6 6v8h2v3h3v2h2v-2h3v-3h2V6h-4V4h-4v2z',
  chip: 'M5 5h14v14H5z M8 2h2v3H8z M14 2h2v3h-2z M8 19h2v3H8z M14 19h2v3h-2z M2 8h3v2H2z M2 14h3v2H2z M19 8h3v2h-3z M19 14h3v2h-3z M8 8v8h8V8z',
  close: 'M4 3h3v3h3v3h4V6h3V3h3v4h-3v3h-3v4h3v3h3v4h-3v-3h-3v-3h-4v3H7v3H4v-4h3v-3h3v-4H7V7H4z',
  arrow: 'M10 3h4v3h3v3h3v3h-6v9h-4v-9H4V9h3V6h3z',
};

export function PixelIcon({ name, size = 20, className = '', style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  if (name === 'brand') return (
    <svg className={className} style={style} width={size * 1.5} height={size} viewBox="0 0 36 24" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M6 7h4V4h3V1h4v3h6v3h11v3H21v2H7v2H3v-4h3z M3 14h25v2h3v5h-3v2H4v-2H1v-5h2z" />
      <path d="M5 17h3v3H5z M12 17h3v3h-3z M19 17h3v3h-3z M25 17h2v3h-2z" fill="#282b24" />
      <path d="M11 6h6v2h-6z" fill="#ffbf83" />
    </svg>
  );
  if (name === 'tank' || name === 'enemy') return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 16 18" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M7 0h2v5h2v2h1V4h3v13h-3v-2H4v2H1V4h3v3h1V5h2z" />
      <path d="M5 7h6v6H5z" fill={name === 'enemy' ? '#8b4935' : '#926c32'} />
      <path d="M6 6h3v4H6z M2 5h2v1H2z M2 9h2v1H2z M2 13h2v1H2z M12 5h2v1h-2z M12 9h2v1h-2z M12 13h2v1h-2z" fill={name === 'enemy' ? '#dc9b76' : '#f2ce83'} />
      <path d="M7 1h1v7H7z" fill={name === 'enemy' ? '#f1bc94' : '#ffe5aa'} />
    </svg>
  );
  return <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" shapeRendering="crispEdges" aria-hidden="true"><path d={paths[name]} /></svg>;
}