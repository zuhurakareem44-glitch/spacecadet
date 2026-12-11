/**
 * SpaceCadet design tokens for React Native.
 *
 * These values are the exact mirror of the web tokens in
 * `apps/web/app/globals.css` (@theme + `:root`). Keep them in sync —
 * web and Android must feel like two expressions of the same product.
 * Platform constants (system bar colours, safe-area behaviour) live in
 * `app/_layout.tsx`; everything visual that can be shared lives here.
 *
 * Identity direction (Render-inspired reengineering directive): electric
 * lime → bright green → emerald → deep forest on near-black/white, sharp
 * 1px borders and a restrained motion system. The previous
 * orange-to-red system is retired (see designprofile.md supersession note).
 */

export const brand = {
  lime: '#C5F36B',
  limeSoft: '#F5FBE3',
  lime100: '#EAF8C3',
  bright: '#77CF5B',
  emerald: '#159B63',
  forest: '#075C3B',
  forestDeep: '#05402A',
  ink: '#080D0A',
  primary: '#075C3B',
  primaryHover: '#05402A',
} as const;

export const neutral = {
  0: '#FFFFFF',
  25: '#F8FAF7',
  50: '#F4F7F4',
  100: '#EAF0EA',
  200: '#E5E9E5',
  300: '#D3DBD3',
  400: '#A7B3A8',
  500: '#626B64',
  600: '#4A534C',
  700: '#2F3831',
  800: '#1D2420',
  900: '#111512',
} as const;

export const semantic = {
  success: '#12805C',
  successSoft: '#EAF6EE',
  warning: '#A96512',
  warningSoft: '#FFF5E5',
  danger: '#C43D3D',
  dangerSoft: '#FDEEEE',
  info: '#14665A',
  infoSoft: '#EAF4F0',
} as const;

/** Role aliases — prefer these over raw scale values. */
export const colors = {
  page: neutral[0],
  surface: neutral[0],
  surfaceMuted: neutral[25],
  surfaceSubtle: neutral[50],
  text: neutral[900],
  textSecondary: neutral[600],
  textMuted: neutral[500],
  border: neutral[200],
  borderStrong: neutral[300],
  primary: brand.primary,
  primaryHover: brand.primaryHover,
  primarySoft: brand.limeSoft,
  onPrimary: '#FFFFFF',
  lime: brand.lime,
  dark: brand.ink,
  focus: brand.emerald,
} as const;

/** Sharp geometry: square or slightly rounded, pills reserved for status/filters. */
export const radius = {
  xs: 2,
  sm: 4,
  md: 6,
  lg: 8,
  xl: 10,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
} as const;

/** Touch targets: ≥44px, 48dp standard on Android. */
export const control = {
  height: 48,
  heightTouch: 52,
  minTarget: 44,
} as const;

export const type = {
  display: { fontSize: 34, lineHeight: 38, fontWeight: '800' as const },
  pageTitle: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
  sectionTitle: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  cardTitle: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  bodyLarge: { fontSize: 17, lineHeight: 26 },
  body: { fontSize: 15, lineHeight: 22 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const },
  micro: { fontSize: 12, lineHeight: 17 },
} as const;

/** Motion durations (ms) — mirror of the web `--sc-dur-*` tokens. */
export const motion = {
  fast: 140,
  base: 220,
  page: 320,
  slow: 420,
} as const;

/** Soft elevation matching web shadow-sc-sm (RN has no blur shadows). */
export const elevation = {
  sm: {
    shadowColor: 'rgba(17, 21, 18, 0.10)',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  md: {
    shadowColor: 'rgba(17, 21, 18, 0.12)',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 4,
  },
} as const;
