// Logo & brand kit: settings shared by the Studio UI (live preview, exports) and the server (validation, the
// stored SVG). Every SVG is drawn by our own code from these settings: never from user-supplied markup.

export interface LogoFont {
  id: string;
  label: string;
  family: string;
  note: string;
  licence: string;
  source: string;
  copyright: string;
  weight: number;
  capHeight: number;
  xHeight: number;
  ascent: number;
  descent: number;
  /** Character -> [advance width, SVG path data in font units (1000 per em, y up)]. */
  glyphs: Record<string, [number, string]>;
}

export const LOGO_FONT_IDS = [
  'inter-light',
  'inter-semibold',
  'inter-black',
  'bricolage-light',
  'bricolage-bold',
  'bricolage-condensed',
  'instrument-medium',
  'instrument-condensed',
  'mono-medium'
] as const;
export type LogoFontId = (typeof LOGO_FONT_IDS)[number];

/** Heavier sibling used where thin strokes would vanish (favicons, small avatars). */
export const BOLDER_FONT: Record<LogoFontId, LogoFontId> = {
  'inter-light': 'inter-semibold',
  'inter-semibold': 'inter-semibold',
  'inter-black': 'inter-black',
  'bricolage-light': 'bricolage-bold',
  'bricolage-bold': 'bricolage-bold',
  'bricolage-condensed': 'bricolage-condensed',
  'instrument-medium': 'instrument-condensed',
  'instrument-condensed': 'instrument-condensed',
  'mono-medium': 'mono-medium'
};

export const LOGO_LAYOUTS = ['horizontal', 'stacked', 'wordmark', 'badge', 'monogram'] as const;
export type LogoLayout = (typeof LOGO_LAYOUTS)[number];
export const LOGO_LAYOUT_LABEL: Record<LogoLayout, string> = {
  horizontal: 'Icon left, name right',
  stacked: 'Icon above name',
  wordmark: 'Name only (wordmark)',
  badge: 'Round seal',
  monogram: 'Icon only'
};

export const LOGO_ICONS = ['initials', 'gem', 'ring', 'lotus', 'spark', 'cross', 'leaf', 'pulse', 'bag', 'cloche', 'drop', 'house', 'pillars', 'book'] as const;
export type LogoIcon = (typeof LOGO_ICONS)[number];
export const LOGO_ICON_LABEL: Record<LogoIcon, string> = {
  initials: 'Initials',
  gem: 'Gem',
  ring: 'Ring',
  lotus: 'Lotus',
  spark: 'Sparkle',
  cross: 'Medical cross',
  leaf: 'Leaf',
  pulse: 'Heartbeat',
  bag: 'Shopping bag',
  cloche: 'Food cloche',
  drop: 'Drop',
  house: 'House',
  pillars: 'Pillars',
  book: 'Open book'
};

export const LOGO_FRAMES = ['circle', 'rounded', 'diamond', 'hexagon', 'arch', 'none'] as const;
export type LogoFrame = (typeof LOGO_FRAMES)[number];
export const LOGO_FRAME_LABEL: Record<LogoFrame, string> = {
  circle: 'Circle',
  rounded: 'Rounded square',
  diamond: 'Diamond',
  hexagon: 'Hexagon',
  arch: 'Arch',
  none: 'No frame'
};

export const FRAME_STYLES = ['solid', 'outline'] as const;
export type FrameStyle = (typeof FRAME_STYLES)[number];

export const LOGO_ORNAMENTS = ['none', 'line', 'diamond', 'dots'] as const;
export type LogoOrnament = (typeof LOGO_ORNAMENTS)[number];
export const LOGO_ORNAMENT_LABEL: Record<LogoOrnament, string> = { none: 'None', line: 'Thin rule', diamond: 'Rule with a diamond', dots: 'Three dots' };

export const TEXT_CASES = ['upper', 'asTyped'] as const;
export type TextCase = (typeof TEXT_CASES)[number];

export interface LogoColors {
  /** Brand colour: the name, solid frames, avatar background. */
  primary: string;
  /** Second colour: ornaments, outline frames, icon details. */
  accent: string;
  /** Darkest colour: the tagline and the one-colour version. */
  ink: string;
  /** Light colour: the paper the logo sits on, and marks on solid frames. */
  light: string;
  /** Background of the reversed version. */
  dark: string;
}

export interface LogoSettings {
  name: string;
  tagline: string;
  industry: string;
  /** 1 to 3 letters for the initials icon; empty = worked out from the name. */
  initials: string;
  layout: LogoLayout;
  /** Icon on/off. */
  showIcon: boolean;
  icon: LogoIcon;
  frame: LogoFrame;
  frameStyle: FrameStyle;
  font: LogoFontId;
  taglineFont: LogoFontId;
  textCase: TextCase;
  /** Letter spacing of the name in thousandths of an em (-50 to 400). */
  tracking: number;
  ornament: LogoOrnament;
  colors: LogoColors;
  /** Palette id the colours came from ('' when edited by hand). */
  palette: string;
}

export const LOGO_VARIANTS = ['full', 'mono', 'reversed', 'avatar', 'favicon'] as const;
export type LogoVariant = (typeof LOGO_VARIANTS)[number];
export const LOGO_VARIANT_LABEL: Record<LogoVariant, string> = {
  full: 'Full colour',
  mono: 'One colour',
  reversed: 'Reversed (on dark)',
  avatar: 'Square avatar (WhatsApp / Instagram)',
  favicon: 'Favicon'
};

export const NAME_MAX = 40;
export const TAGLINE_MAX = 60;
export const HEX_RE = /^#[0-9a-f]{6}$/i;
export const INITIALS_RE = /^[A-Za-z0-9&]{0,3}$/;
