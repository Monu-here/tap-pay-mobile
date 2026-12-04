import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AppText } from '@/components/typography/app-text';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { getMe } from '@/features/auth/services/auth';
import {
  clearSession,
  getRoleDashboardPath,
  getSession,
  getUserRole,
  hasCompletedOnboarding,
  isSessionValid,
  restoreSession,
  setPendingAuthMessage,
  setSession,
} from '@/features/auth/session';
import { useTheme } from '@/hooks/use-theme';

export default function Index() {
  const theme = useTheme();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    let active = true;

    const routeUnauthenticated = async () => {
      const seenOnboarding = await hasCompletedOnboarding();
      if (!active) return;
      if (!seenOnboarding) {
        router.replace('/onboarding/screen-1');
      } else {
        router.replace('/login');
      }
    };

    void (async () => {
      try {
        await restoreSession();
      } catch {
        if (!active) return;
        setPendingAuthMessage('Unable to restore your secure session. Please sign in again.');
        await routeUnauthenticated();
        return;
      }
      if (!active) return;

      const { token } = getSession();
      if (!token || !isSessionValid()) {
        try {
          await clearSession();
        } catch {
          setPendingAuthMessage('Could not clear the expired secure session. Please sign in again.');
        }
        await routeUnauthenticated();
        return;
      }

      try {
        const result = await getMe();
        if (!active) return;

        if (result.ok) {
          await setSession({ user: result.data });
          const needsVerification =
            result.data.email_verified === false || result.data.phone_verified === false;
          const target = getRoleDashboardPath(getUserRole(result.data));
          router.replace(needsVerification ? '/register/verification' : (target as any));
          return;
        }
        if (result.status === 401) {
          await routeUnauthenticated();
          return;
        }
        const target = getRoleDashboardPath(getUserRole(getSession().user));
        router.replace(target as any);
      } catch {
        if (!active) return;
        try {
          await clearSession();
        } catch {
          setPendingAuthMessage('Unable to clear the secure session. Please sign in again.');
        }
        await routeUnauthenticated();
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <View
        style={[
          styles.logoCard,
          {
            backgroundColor: theme.surfacePrimary,
            borderColor: theme.border,
          },
        ]}
      >
        <Image
          source={require('@/assets/images/eyatra-logo.png')}
          style={styles.logo}
          contentFit="contain"
        />
      </View>
      <View style={styles.textGroup}>
        <AppText style={[styles.brand, { color: theme.text }]}>Gantbya Pay</AppText>
        <AppText style={[styles.tagline, { color: theme.textSecondary }]}>
          Public Transit &amp; Digital Wallet
        </AppText>
      </View>
      <ActivityIndicator size="small" color={theme.actionPrimary} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  logoCard: {
    width: 80,
    height: 80,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 64,
    height: 64,
  },
  textGroup: {
    alignItems: 'center',
    gap: 4,
  },
  brand: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    letterSpacing: -0.4,
  },
  tagline: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  spinner: {
    marginTop: 8,
  },
});
