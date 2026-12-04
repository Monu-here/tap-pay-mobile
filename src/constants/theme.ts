import '@/global.css';

import { Platform } from 'react-native';

/**
 * Gantbya Pay Design System — Color & Layout Tokens
 *
 * Visual identity:
 * - Primary Green (#0F7B4C): Trust, safety, and digital transit reliability.
 * - Neutral Surfaces (#F8FAFC / #FFFFFF): Clean, breathable, high-contrast UI.
 * - Restrained Semantic Accents: Clear status feedback without decorative clutter.
 */
export const Palette = {
  // Brand Green
  greenPrimary: '#0F7B4C',
  greenDark: '#0A5C38',
  greenDeep: '#064228',
  greenSoft: '#ECF7F1',
  greenTint: '#D1EFE0',

  // Neutrals
  white: '#FFFFFF',
  black: '#000000',
  slate50: '#F8FAFC',
  slate100: '#F1F5F9',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#1E293B',
  slate900: '#0F172A',

  // Dark Mode Neutrals
  charcoal950: '#0B0F14',
  charcoal900: '#121820',
  charcoal850: '#19222C',
  charcoal800: '#222D3A',
  charcoal700: '#2C3A4A',

  // Legacy aliases mapped to the Gantbya Pay palette for seamless compatibility
  deepMaroon: '#0A5C38',
  crimsonRed: '#0F7B4C',
  warmCream: '#F8FAFC',
  prussianNavy: '#0F172A',
  slateBlue: '#64748B',
} as const;

export const SemanticColors = {
  success: '#15803D',
  successSoft: '#DCFCE7',
  successText: '#166534',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  warningText: '#92400E',
  error: '#DC2626',
  errorSoft: '#FEE2E2',
  errorText: '#991B1B',
  information: '#0369A1',
  informationSoft: '#E0F2FE',
  informationText: '#075985',
  gold: '#D97706',
} as const;

export const LightColors = {
  background: Palette.slate50,
  surfacePrimary: Palette.white,
  surfaceSecondary: Palette.slate100,
  surfaceElevated: Palette.slate200,
  border: Palette.slate200,
  borderLight: '#EEF2F6',
  textPrimary: Palette.slate900,
  textSecondary: Palette.slate600,
  textMuted: Palette.slate500,
  actionPrimary: Palette.greenPrimary,
  actionPrimaryPressed: Palette.greenDark,
  actionPrimaryText: Palette.white,
  actionSecondary: Palette.slate100,
  actionSecondaryText: Palette.slate900,
  brandSoft: Palette.greenSoft,
  brandTint: Palette.greenTint,
  brandText: Palette.greenDark,
  cardSurface: Palette.white,
  cardVirtual: '#111827',
  badgeBackground: Palette.greenSoft,
  badgeText: Palette.greenDark,
  danger: SemanticColors.error,
  dangerSoft: SemanticColors.errorSoft,
  success: SemanticColors.success,
  successSoft: SemanticColors.successSoft,
  warning: SemanticColors.warning,
  warningSoft: SemanticColors.warningSoft,
  info: SemanticColors.information,
  infoSoft: SemanticColors.informationSoft,
} as const;

export const DarkColors = {
  background: Palette.charcoal950,
  surfacePrimary: Palette.charcoal900,
  surfaceSecondary: Palette.charcoal850,
  surfaceElevated: Palette.charcoal800,
  border: Palette.charcoal700,
  borderLight: '#1E2936',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  actionPrimary: '#169C62',
  actionPrimaryPressed: Palette.greenPrimary,
  actionPrimaryText: Palette.white,
  actionSecondary: Palette.charcoal850,
  actionSecondaryText: '#F8FAFC',
  brandSoft: '#102B1F',
  brandTint: '#163D2B',
  brandText: '#6EE7B7',
  cardSurface: Palette.charcoal900,
  cardVirtual: '#161F29',
  badgeBackground: '#102B1F',
  badgeText: '#6EE7B7',
  danger: '#F87171',
  dangerSoft: '#3B1518',
  success: '#4ADE80',
  successSoft: '#112E1D',
  warning: '#FBBF24',
  warningSoft: '#36260D',
  info: '#38BDF8',
  infoSoft: '#0E293B',
} as const;

export const Monochrome = LightColors;

export const DriverColors = LightColors;

export const Colors = {
  light: {
    ...LightColors,
    text: LightColors.textPrimary,
    background: LightColors.background,
    backgroundElement: LightColors.surfaceSecondary,
    backgroundSelected: LightColors.surfaceElevated,
    textSecondary: LightColors.textSecondary,
    border: LightColors.border,
    primary: LightColors.actionPrimary,
    primaryDark: Palette.greenDark,
    accent: Palette.slate600,
    navy: Palette.slate900,
    cream: Palette.slate50,
    card: LightColors.cardSurface,
    error: SemanticColors.error,
  },
  dark: {
    ...DarkColors,
    text: DarkColors.textPrimary,
    background: DarkColors.background,
    backgroundElement: DarkColors.surfaceSecondary,
    backgroundSelected: DarkColors.surfaceElevated,
    textSecondary: DarkColors.textSecondary,
    border: DarkColors.border,
    primary: DarkColors.actionPrimary,
    primaryDark: Palette.greenPrimary,
    accent: DarkColors.textSecondary,
    navy: Palette.charcoal900,
    cream: DarkColors.textPrimary,
    card: DarkColors.cardSurface,
    error: DarkColors.danger,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light;

export function getThemeTokens(scheme: 'light' | 'dark') {
  return Colors[scheme];
}

export const Fonts = Platform.select({
  ios: {
    sans: 'PlusJakartaSans_400Regular',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'PlusJakartaSans_400Regular',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const Radius = {
  xs: 6,
  small: 8,
  medium: 12,
  card: 14,
  large: 16,
  sheet: 20,
  pill: 999,
} as const;

export const IconSizes = {
  xs: 14,
  small: 16,
  medium: 20,
  large: 24,
  xl: 28,
} as const;

export const TouchTargets = {
  min: 44,
  button: 48,
  input: 48,
} as const;

export const ScreenLayout = {
  horizontalPadding: 20,
  headerMinHeight: 56,
  contentMaxWidth: 720,
} as const;

export const Shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  subtle: {
    shadowColor: Palette.slate900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  card: {
    shadowColor: Palette.slate900,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

export const Brand = {
  background: LightColors.background,
  surfacePrimary: LightColors.surfacePrimary,
  surfaceSecondary: LightColors.surfaceSecondary,
  surfaceElevated: LightColors.surfaceElevated,
  border: LightColors.border,
  borderLight: LightColors.borderLight,

  primary: Palette.greenPrimary,
  primaryText: Palette.white,
  primaryDark: Palette.greenDark,
  accent: Palette.slate600,
  navy: Palette.slate900,
  cream: Palette.slate50,

  text: LightColors.textPrimary,
  textSecondary: LightColors.textSecondary,
  textMuted: LightColors.textMuted,
  divider: LightColors.border,
  inputBackground: LightColors.surfaceSecondary,
  white: Palette.white,
  black: Palette.black,
  error: SemanticColors.error,

  card: LightColors.cardSurface,
  cardElevated: LightColors.surfaceElevated,
  cardVirtual: LightColors.cardVirtual,

  teal: {
    primary: Palette.greenPrimary,
    primaryDark: Palette.greenDark,
    light: Palette.greenSoft,
    soft: Palette.greenSoft,
    text: Palette.greenDark,
  },

  selection: {
    selectedBorder: Palette.greenPrimary,
    selectedBackground: Palette.greenSoft,
    unselectedBackground: LightColors.surfaceSecondary,
  },
} as const;
