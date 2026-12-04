import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { AppText } from '@/components/typography/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { useRegistration } from '../RegistrationContext';
import type { UserType } from '../types';
import { formatNepalPhone } from '../utils/phone';

const USER_TYPE_LABELS: Record<UserType, string> = {
  student: 'Student',
  general: 'General Passenger',
  senior: 'Senior Citizen',
};

const SUCCESS_SYMBOL = { ios: 'checkmark', android: 'check', web: 'check' } as const;

export function SuccessScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { data, isChannelVerified, resetRegistration } = useRegistration();

  const emailVerified = isChannelVerified('email');
  const phoneVerified = isChannelVerified('phone');

  if (!emailVerified) return <Redirect href="/register/email-otp" />;
  if (!phoneVerified) return <Redirect href="/register/phone-otp" />;

  const personal = data.personal;
  const userTypeLabel = data.userType ? USER_TYPE_LABELS[data.userType] : 'Not selected';

  const handleDone = () => {
    resetRegistration();
    router.replace('/login');
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + Spacing.five,
          paddingBottom: insets.bottom + Spacing.four,
          paddingHorizontal: 20,
        },
      ]}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <View style={styles.content}>
        <View style={[styles.badge, { backgroundColor: theme.actionPrimary }]}>
          <SymbolView name={SUCCESS_SYMBOL} size={32} tintColor="#FFFFFF" />
        </View>

        <View style={styles.headingBlock}>
          <AppText style={[styles.title, { color: theme.text }]}>Account ready</AppText>
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
            Your email and phone number have both been verified.
          </AppText>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surfacePrimary,
              borderColor: theme.border,
            },
          ]}
        >
          <AppText style={[styles.cardTitle, { color: theme.text, borderBottomColor: theme.border }]}>
            Verified details
          </AppText>
          <View style={styles.row}>
            <AppText style={[styles.rowLabel, { color: theme.textMuted }]}>Email</AppText>
            <AppText style={[styles.rowValue, { color: theme.text }]} numberOfLines={1}>
              {personal.email.trim() || '—'}
            </AppText>
          </View>
          <View style={styles.row}>
            <AppText style={[styles.rowLabel, { color: theme.textMuted }]}>Phone</AppText>
            <AppText style={[styles.rowValue, { color: theme.text }]}>
              {personal.phoneNumber.trim() ? formatNepalPhone(personal.phoneNumber) : '—'}
            </AppText>
          </View>
          <View style={styles.row}>
            <AppText style={[styles.rowLabel, { color: theme.textMuted }]}>Passenger type</AppText>
            <AppText style={[styles.rowValue, { color: theme.text }]}>{userTypeLabel}</AppText>
          </View>
        </View>

        <StatusBanner
          tone="info"
          message="Your identity documents are under review. You can sign in to Gantbya Pay now."
        />
      </View>

      <PrimaryButton label="Sign In to Gantbya Pay" onPress={handleDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: 20,
  },
  badge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  headingBlock: {
    gap: 6,
    alignItems: 'center',
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  card: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  cardTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
  },
  rowValue: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'right',
    flex: 1,
  },
});
