import { Platform } from 'react-native';

/**
 * Beauty Shelf design tokens (D40). One source for the app, the wireframe and the design system.
 *
 * Black and white, Pinterest-simple: a white ground, near-black ink, warm "stone" greys and a
 * floating tab bar. The only colour comes from the products on grey ledges, with your notes in
 * handwriting (Caveat). Everything else is Geist. Screens use these tokens, never raw values.
 *
 * Contrast on `ground` (#FFFFFF): ink 18.9:1, inkSoft 6.1:1, inkMuted 4.5:1, fieldBorder 3.3:1
 * (non-text), danger 6.6:1. All meet WCAG AA.
 */

/** Warm greys, lightest first. From the wireframe; replaces the cooler greys of D17. */
export const stone = {
  50: '#F6F6F4', // soft panels: product hero, your review, "All caught up"
  100: '#F1F1EF', // fills: tiles, bottles, selected rows, section dividers
  150: '#EFEFED', // hairlines, chips, skeletons, progress tracks
  200: '#E5E5E3', // card and control borders
  300: '#D6D6D3', // ledge edges, dashed spots, inactive dots
  400: '#B5B5B2', // faint handwriting, dashed placeholders
  500: '#9A9A97', // inactive tab titles, checkbox outlines, status dots
} as const;

/** Near-blacks for things drawn in ink: handwriting, the pouch look. */
export const night = { 700: '#3A3A3A', 800: '#2B2B2B', 900: '#1E1E1E' } as const;

export const colors = {
  ground: '#FFFFFF',
  ink: '#111111',
  inkSoft: '#626262', // secondary text
  inkMuted: '#767676', // the faintest text that still passes AA
  /** Secondary text on the black cards (Needs you, the expired band). */
  onInkSoft: 'rgba(255, 255, 255, 0.72)',
  /** Handwritten notes: softer than ink, like a felt pen. */
  inkHand: night[800],
  wash: stone[50],
  tile: stone[100],
  chip: stone[150],
  rule: stone[150],
  border: stone[200],
  ledge: stone[300],
  bottle: stone[200], // neutral stand-in until a product has a photo
  fieldBorder: '#8E8E8E',
  glass: '#C9D7E6',
  glassShadow: '#E3EAF1',
  danger: '#B3261E',
  dangerWash: '#FBEAE8',
} as const;

// Font names. Built into the app (D109), iOS finds a font by its PostScript name and Android by
// its file name; the web registers them under the file name too (fonts.ts).
const face = (file: string, postScript: string) => (Platform.OS === 'ios' ? postScript : file);

export const fonts = {
  light: face('Geist_300Light', 'Geist-Light'),
  regular: face('Geist_400Regular', 'Geist-Regular'),
  medium: face('Geist_500Medium', 'Geist-Medium'),
  semibold: face('Geist_600SemiBold', 'Geist-SemiBold'),
  bold: face('Geist_700Bold', 'Geist-Bold'),
  extrabold: face('Geist_800ExtraBold', 'Geist-ExtraBold'),
  hand: face('Caveat_500Medium', 'Caveat-Medium'),
  handBold: face('Caveat_600SemiBold', 'Caveat-SemiBold'),
} as const;

/** 4-pt grid. Row gap < group gap < section gap. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32, xxxl: 48 } as const;

/** `card` is the black cards (Needs you, the expired band). */
export const radius = { sm: 8, md: 12, lg: 16, card: 20, xl: 28, full: 9999 } as const;

/**
 * Text styles: font, size, line height, tracking. No colour, so a screen's style can add its
 * own; `type` below adds the default colour for AppText.
 */
export const text = {
  /** "My shelf": oversized, heavy and tight. */
  display: { fontFamily: fonts.extrabold, fontSize: 48, lineHeight: 46, letterSpacing: -2.2 },
  /** Home's Routine · Diary tabs. */
  tab: { fontFamily: fonts.extrabold, fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
  /** Product name on the product page. */
  heading: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 27, letterSpacing: -0.3 },
  /** Empty-state titles, card headlines. */
  subheading: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  lead: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24 },
  /** Section headings ("Recent searches"), centered screen titles. */
  section: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22 },
  /** Buttons, row titles, emphasised lines. */
  strong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  /** Field labels, small headings. */
  label: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  bodySm: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  strongSm: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  /** Product names under tiles. */
  name: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17 },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  smallStrong: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  /** Small capitals above a card: EXPIRES SOON. */
  kicker: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 1 },
  /** Handwriting on the glass. */
  hand: { fontFamily: fonts.hand, fontSize: 23, lineHeight: 24 },
  /** Handwriting under a ledge. */
  handSmall: { fontFamily: fonts.hand, fontSize: 16, lineHeight: 17 },
} as const;

/** Text styles with their default colour, for AppText variants. */
export const type = {
  display: { ...text.display, color: colors.ink },
  title: { ...text.title, color: colors.ink },
  heading: { ...text.heading, color: colors.ink },
  section: { ...text.section, color: colors.ink },
  name: { ...text.name, color: colors.ink },
  label: { ...text.label, color: colors.ink },
  small: { ...text.small, color: colors.inkSoft },
  body: { ...text.body, color: colors.ink },
  bodySoft: { ...text.bodySm, color: colors.inkSoft },
  hand: { ...text.hand, color: colors.ink },
} as const;

/** Minimum touch target (iOS HIG 44pt, Material 48dp). */
export const touchTarget = 44;

/** Room the floating tab bar takes at the bottom of tab screens. */
export const tabBarClearance = 112;
