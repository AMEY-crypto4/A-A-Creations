// Logo icons and frames, drawn on a 100 x 100 grid. Simple geometric line marks with one accent part each, so
// they stay crisp from a 32 px favicon to a shop sign and work in one colour.
import type { LogoFrame, LogoIcon } from './types.ts';

export interface IconPart {
  d: string;
  /** 'stroke' parts use STROKE width unless sw is given. */
  mode: 'fill' | 'stroke';
  /** 'accent' parts take the accent colour in the full-colour logo. */
  role: 'symbol' | 'accent';
  sw?: number;
}

export const STROKE = 6;

const circlePath = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}Z`;

export const ICONS: Record<Exclude<LogoIcon, 'initials'>, IconPart[]> = {
  gem: [
    { d: 'M20 37L34 20H66L80 37L50 82Z', mode: 'stroke', role: 'symbol' },
    { d: 'M20 37H80M34 20L42 37L50 20L58 37L66 20', mode: 'stroke', role: 'symbol', sw: 4 },
    { d: 'M42 37L50 82L58 37', mode: 'stroke', role: 'accent', sw: 4 }
  ],
  ring: [
    { d: circlePath(50, 61, 23), mode: 'stroke', role: 'symbol' },
    { d: 'M40 30L45.5 22H54.5L60 30L50 41Z', mode: 'fill', role: 'accent' }
  ],
  lotus: [
    { d: 'M50 20C61 32 61 52 50 66C39 52 39 32 50 20Z', mode: 'stroke', role: 'symbol' },
    { d: 'M50 66C38 63 26 53 22 37C35 39 45 48 50 66ZM50 66C62 63 74 53 78 37C65 39 55 48 50 66Z', mode: 'stroke', role: 'symbol' },
    { d: 'M24 75Q50 86 76 75', mode: 'stroke', role: 'accent' }
  ],
  spark: [
    { d: 'M46 16C49 39 57 47 80 50C57 53 49 61 46 84C43 61 35 53 12 50C35 47 43 39 46 16Z', mode: 'fill', role: 'symbol' },
    { d: 'M78 12C79 19 81 21 88 22C81 23 79 25 78 32C77 25 75 23 68 22C75 21 77 19 78 12Z', mode: 'fill', role: 'accent' }
  ],
  cross: [
    {
      d: 'M41 16H59A4 4 0 0 1 63 20V37H80A4 4 0 0 1 84 41V59A4 4 0 0 1 80 63H63V80A4 4 0 0 1 59 84H41A4 4 0 0 1 37 80V63H20A4 4 0 0 1 16 59V41A4 4 0 0 1 20 37H37V20A4 4 0 0 1 41 16Z',
      mode: 'stroke',
      role: 'symbol'
    },
    { d: 'M38 50H46L50 42L55 58L58 50H62', mode: 'stroke', role: 'accent', sw: 4 }
  ],
  leaf: [
    { d: 'M22 78C22 45 43 24 80 20C80 56 58 78 22 78Z', mode: 'stroke', role: 'symbol' },
    { d: 'M22 78L62 38', mode: 'stroke', role: 'accent', sw: 4 }
  ],
  pulse: [
    { d: 'M50 80C22 62 14 46 21 33C28 20 43 21 50 32C57 21 72 20 79 33C86 46 78 62 50 80Z', mode: 'stroke', role: 'symbol' },
    { d: 'M26 50H38L44 40L52 60L58 50H74', mode: 'stroke', role: 'accent', sw: 4 }
  ],
  bag: [
    { d: 'M23 38H77L73 82H27Z', mode: 'stroke', role: 'symbol' },
    { d: 'M38 38V31A12 12 0 0 1 62 31V38', mode: 'stroke', role: 'symbol' },
    { d: 'M38 52A12 12 0 0 0 62 52', mode: 'stroke', role: 'accent', sw: 4 }
  ],
  cloche: [
    { d: 'M18 68A32 32 0 0 1 82 68Z', mode: 'stroke', role: 'symbol' },
    { d: 'M12 77H88', mode: 'stroke', role: 'symbol' },
    { d: circlePath(50, 30, 5), mode: 'fill', role: 'accent' }
  ],
  drop: [
    { d: 'M50 15C50 15 24 45 24 61A26 26 0 0 0 76 61C76 45 50 15 50 15Z', mode: 'stroke', role: 'symbol' },
    { d: 'M37 62A13 13 0 0 0 50 75', mode: 'stroke', role: 'accent', sw: 4 }
  ],
  house: [
    { d: 'M16 48L50 19L84 48', mode: 'stroke', role: 'symbol' },
    { d: 'M27 41V81H73V41', mode: 'stroke', role: 'symbol' },
    { d: 'M43 81V60H57V81', mode: 'stroke', role: 'accent', sw: 4 }
  ],
  pillars: [
    { d: 'M14 35L50 17L86 35Z', mode: 'stroke', role: 'symbol' },
    { d: 'M27 44V72M42 44V72M58 44V72M73 44V72', mode: 'stroke', role: 'symbol' },
    { d: 'M14 81H86', mode: 'stroke', role: 'accent' }
  ],
  book: [
    { d: 'M50 30C40 22 26 22 15 26V77C26 73 40 73 50 80C60 73 74 73 85 77V26C74 22 60 22 50 30Z', mode: 'stroke', role: 'symbol' },
    { d: 'M50 30V79', mode: 'stroke', role: 'accent', sw: 4 }
  ]
};

export interface FrameDef {
  d: string;
  /** Scale of the icon (100 grid) inside the frame and the centre it sits on. */
  inner: number;
  cy: number;
}

export const FRAMES: Record<Exclude<LogoFrame, 'none'>, FrameDef> = {
  circle: { d: circlePath(50, 50, 50), inner: 0.6, cy: 50 },
  rounded: { d: 'M22 0H78A22 22 0 0 1 100 22V78A22 22 0 0 1 78 100H22A22 22 0 0 1 0 78V22A22 22 0 0 1 22 0Z', inner: 0.64, cy: 50 },
  diamond: { d: 'M50 0L100 50L50 100L0 50Z', inner: 0.46, cy: 50 },
  hexagon: { d: 'M50 0L93.3 25V75L50 100L6.7 75V25Z', inner: 0.56, cy: 50 },
  arch: { d: 'M0 100V50A50 50 0 0 1 100 50V100Z', inner: 0.58, cy: 58 }
};

/** Icons suggested first for each industry (the rest stay available). */
export const INDUSTRY_ICONS: Record<string, LogoIcon[]> = {
  jewellers: ['gem', 'ring', 'lotus', 'spark'],
  clinics: ['cross', 'pulse', 'leaf'],
  shops: ['bag', 'spark', 'house'],
  restaurants: ['cloche', 'leaf', 'spark'],
  salons: ['lotus', 'drop', 'leaf', 'spark'],
  'home-services': ['house', 'spark'],
  'professional-services': ['pillars', 'spark'],
  education: ['book', 'spark']
};
