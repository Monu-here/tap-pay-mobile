import { StyleSheet, type TextStyle } from 'react-native';

export const FontFamilies = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
  regularItalic: 'PlusJakartaSans_400Regular_Italic',
  mediumItalic: 'PlusJakartaSans_500Medium_Italic',
  semiBoldItalic: 'PlusJakartaSans_600SemiBold_Italic',
  boldItalic: 'PlusJakartaSans_700Bold_Italic',
  extraBoldItalic: 'PlusJakartaSans_800ExtraBold_Italic',
} as const;

/**
 * Gantbya Pay Typography System
 *
 * Clean, legible hierarchy built on Plus Jakarta Sans:
 * - Display / Balances: 700 (Bold) with tabular figures
 * - Page Titles:        700 (Bold)
 * - Section Headings:   600 (SemiBold)
 * - Buttons / Actions:  600 (SemiBold)
 * - Body Text:          400 (Regular)
 * - Labels / Captions:  500 (Medium)
 */
export const Typography = StyleSheet.create({
  // Display & Financial Balances
  display: { fontFamily: FontFamilies.bold, fontSize: 30, lineHeight: 38, letterSpacing: -0.5 } as TextStyle,
  mainHeading: { fontFamily: FontFamilies.bold, fontSize: 26, lineHeight: 34, letterSpacing: -0.4 } as TextStyle,
  walletAmount: {
    fontFamily: FontFamilies.bold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  } as TextStyle,

  // Page & Screen Titles
  screenTitle: { fontFamily: FontFamilies.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.3 } as TextStyle,
  pageTitle: { fontFamily: FontFamilies.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 } as TextStyle,

  // Section Headings
  sectionTitle: { fontFamily: FontFamilies.semiBold, fontSize: 17, lineHeight: 24, letterSpacing: -0.2 } as TextStyle,
  subheading: { fontFamily: FontFamilies.semiBold, fontSize: 15, lineHeight: 22 } as TextStyle,

  // Interactive Controls
  button: { fontFamily: FontFamilies.semiBold, fontSize: 15, lineHeight: 20 } as TextStyle,

  // Body Copy
  body: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 22 } as TextStyle,
  bodySmall: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 } as TextStyle,
  secondary: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 } as TextStyle,
  inputValue: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 20 } as TextStyle,

  // Labels & Metadata
  smallLabel: { fontFamily: FontFamilies.medium, fontSize: 12, lineHeight: 16 } as TextStyle,
  inputLabel: { fontFamily: FontFamilies.medium, fontSize: 13, lineHeight: 18 } as TextStyle,
  navigationLabel: { fontFamily: FontFamilies.medium, fontSize: 11, lineHeight: 14 } as TextStyle,
  badge: { fontFamily: FontFamilies.semiBold, fontSize: 11, lineHeight: 14 } as TextStyle,
  transactionStatus: { fontFamily: FontFamilies.medium, fontSize: 11, lineHeight: 14 } as TextStyle,
  error: { fontFamily: FontFamilies.medium, fontSize: 13, lineHeight: 18 } as TextStyle,
  tabular: { fontVariant: ['tabular-nums'] } as TextStyle,

  // Supporting Emphasis
  italicDescription: {
    fontFamily: FontFamilies.regularItalic,
    fontSize: 14,
    lineHeight: 20,
  } as TextStyle,
  promotional: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 18,
    lineHeight: 26,
  } as TextStyle,
});

export type FontWeight = 'regular' | 'medium' | 'semiBold' | 'bold' | 'extraBold';

export function normalizeWeight(weight: TextStyle['fontWeight']): FontWeight {
  if (
    weight === '800' ||
    weight === 800 ||
    weight === '900' ||
    weight === 900 ||
    weight === 'heavy' ||
    weight === 'black'
  ) {
    return 'extraBold';
  }
  if (weight === 'bold' || weight === '700' || weight === 700) {
    return 'bold';
  }
  if (weight === '600' || weight === 600) return 'semiBold';
  if (weight === '500' || weight === 500) return 'medium';
  return 'regular';
}

export function getFontFamily(
  weight: TextStyle['fontWeight'] = '400',
  italic = false,
): string {
  const normalizedWeight = normalizeWeight(weight);

  if (italic) {
    if (normalizedWeight === 'regular') return FontFamilies.regularItalic;
    if (normalizedWeight === 'medium') return FontFamilies.mediumItalic;
    if (normalizedWeight === 'semiBold') return FontFamilies.semiBoldItalic;
    if (normalizedWeight === 'bold') return FontFamilies.boldItalic;
    return FontFamilies.extraBoldItalic;
  }

  return FontFamilies[normalizedWeight];
}
