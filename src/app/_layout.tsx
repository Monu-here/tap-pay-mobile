import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_400Regular_Italic,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_500Medium_Italic,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_600SemiBold_Italic,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_700Bold_Italic,
  PlusJakartaSans_800ExtraBold,
  PlusJakartaSans_800ExtraBold_Italic,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { KeyboardManagementProvider } from '@/components/keyboard/KeyboardManagementProvider';
import { SkeletonAnimationProvider } from '@/components/skeletons/Skeleton';
import { Colors } from '@/constants/theme';
import { FcmRuntime } from '@/features/notifications/FcmRuntime';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_400Regular_Italic,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_500Medium_Italic,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_600SemiBold_Italic,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_700Bold_Italic,
    PlusJakartaSans_800ExtraBold,
    PlusJakartaSans_800ExtraBold_Italic,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  const navigationTheme = useMemo(() => {
    const isDark = colorScheme === 'dark';
    const baseTheme = isDark ? DarkTheme : DefaultTheme;
    const activeColors = isDark ? Colors.dark : Colors.light;

    return {
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        primary: activeColors.actionPrimary,
        background: activeColors.background,
        card: activeColors.surfacePrimary,
        text: activeColors.text,
        border: activeColors.border,
        notification: activeColors.primary,
      },
    };
  }, [colorScheme]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <AnimatedSplashOverlay />
      <FcmRuntime />
      <KeyboardManagementProvider>
        <SkeletonAnimationProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </SkeletonAnimationProvider>
      </KeyboardManagementProvider>
    </ThemeProvider>
  );
}
