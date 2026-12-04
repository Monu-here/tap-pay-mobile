import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { t, verification as V } from '@/constants/strings';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { getCurrentUser } from '../../auth/services/verification';
import {
  getRoleDashboardPath,
  getSession,
  getUserRole,
  setSession,
} from '../../auth/session';
import { useSession } from '../../auth/useSession';
import { OtpCodeInput, type OtpCodeInputHandle } from '../components/OtpCodeInput';
import {
  REQUIRE_VERIFICATION,
  VERIFICATION_CODE_LENGTH,
  VERIFICATION_DEV_CODE_FOR_DISPLAY,
} from '../config/verification';
import { useVerification } from '../hooks/useVerification';

function messageForError(
  error: { key: string; message?: string; params?: Record<string, string | number> } | null,
): string | null {
  if (!error) return null;
  if (error.message) return error.message;
  switch (error.key) {
    case 'incomplete':
      return t(V.error.incomplete, { length: error.params?.length ?? VERIFICATION_CODE_LENGTH });
    case 'invalid':
    case 'invalidOrExpired':
      return 'Incorrect verification code. Please try again.';
    case 'expired':
      return 'Your verification code has expired. Request a new code.';
    case 'tooManyAttempts':
      return 'Too many incorrect attempts. Request a new code to continue.';
    case 'deliveryFailed':
      return 'Unable to deliver SMS code. Check your network and try again.';
    case 'rateLimited':
      return t(V.error.rateLimited, { seconds: error.params?.seconds ?? 60 });
    case 'network':
    case 'timeout':
      return 'Unable to connect to the server. Check your connection.';
    case 'unauthorized':
      return V.error.sessionExpired;
    default:
      return V.error.server;
  }
}

export function VerificationScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { user } = useSession();
  const dashboardPath = getRoleDashboardPath(getUserRole(user));

  const phoneInputRef = useRef<OtpCodeInputHandle | null>(null);
  const phoneVerified = user?.phone_verified === true;

  const refreshUser = useCallback(async () => {
    const result = await getCurrentUser();
    if (result.ok) await setSession({ user: result.data });
  }, []);

  const phone = useVerification({
    channel: 'phone',
    verified: phoneVerified,
    onVerified: refreshUser,
    inputRef: phoneInputRef,
  });

  useEffect(() => {
    if (!getSession().token) {
      router.replace('/login');
    }
  }, []);

  useEffect(() => {
    if (phoneVerified) {
      router.replace(dashboardPath as any);
    }
  }, [dashboardPath, phoneVerified]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!REQUIRE_VERIFICATION) {
        router.replace(dashboardPath as any);
      }
      return true;
    });
    return () => subscription.remove();
  }, [dashboardPath]);

  if (!user) {
    return <Redirect href="/login" />;
  }

  const errorMessage = messageForError(phone.error);

  const resendLabel =
    phone.secondsLeft > 0
      ? `Resend code in ${phone.secondsLeft}s`
      : phone.codeSent
        ? 'Resend SMS code'
        : 'Send SMS code';

  const userPhone = user.phone || 'Your registered phone';

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="Phone Verification"
        subtitle="Gantbya Pay security"
        showBack={!REQUIRE_VERIFICATION}
        backButton={{
          accessibilityLabel: 'Back to Home',
          onPress: () => router.replace(dashboardPath as any),
        }}
        rightAction={
          !REQUIRE_VERIFICATION ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace(dashboardPath as any)}
              hitSlop={8}
            >
              <AppText style={[styles.skipText, { color: theme.actionPrimary }]}>Skip</AppText>
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surfacePrimary,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={[styles.iconBox, { backgroundColor: theme.brandSoft }]}>
              <SymbolView
                name={{ ios: 'phone.badge.checkmark', android: 'verified_user', web: 'verified_user' }}
                size={IconSizes.large}
                tintColor={theme.actionPrimary}
              />
            </View>

            <View style={styles.cardHeaderText}>
              <AppText style={[styles.cardTitle, { color: theme.text }]}>
                Verify mobile number
              </AppText>
              <AppText style={[styles.cardDestination, { color: theme.textSecondary }]}>
                {userPhone}
              </AppText>
            </View>

            <StatusBadge
              label={phone.isVerified ? 'VERIFIED' : 'PENDING'}
              tone={phone.isVerified ? 'success' : 'warning'}
            />
          </View>

          {phone.isVerified ? (
            <StatusBanner
              tone="success"
              message="Mobile number verified. Redirecting to your account…"
            />
          ) : (
            <View style={styles.cardBody}>
              <AppText style={[styles.helper, { color: theme.textSecondary }]}>
                Enter the 6-digit SMS verification code sent to your mobile number.
              </AppText>

              <OtpCodeInput
                ref={phoneInputRef}
                value={phone.code}
                onChange={phone.setCode}
                onComplete={phone.submit}
                autoFocus
                hasError={Boolean(errorMessage)}
                length={VERIFICATION_CODE_LENGTH}
              />

              {phone.codeSent && !errorMessage ? (
                <AppText style={[styles.sentHint, { color: theme.success }]}>
                  SMS code sent. Check your messages.
                </AppText>
              ) : null}

              {errorMessage ? <StatusBanner tone="error" message={errorMessage} /> : null}

              <PrimaryButton
                label="Verify Code"
                loading={phone.isBusy}
                onPress={() => phone.submit(phone.code)}
                disabled={phone.code.length !== VERIFICATION_CODE_LENGTH || phone.isBusy}
              />

              <Pressable
                accessibilityRole="button"
                onPress={phone.send}
                disabled={phone.isBusy || phone.secondsLeft > 0}
                style={styles.resendBtn}
              >
                <AppText
                  style={[
                    styles.resendText,
                    {
                      color:
                        phone.secondsLeft > 0 ? theme.textMuted : theme.actionPrimary,
                    },
                  ]}
                >
                  {resendLabel}
                </AppText>
              </Pressable>
            </View>
          )}
        </View>

        {VERIFICATION_DEV_CODE_FOR_DISPLAY ? (
          <AppText style={[styles.devHint, { color: theme.textMuted }]}>
            {V.devCodeHint}
          </AppText>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 18,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderText: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 16,
  },
  cardDestination: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
  },
  cardBody: {
    gap: 16,
  },
  helper: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  sentHint: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  resendBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  resendText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  devHint: {
    fontSize: 12,
    textAlign: 'center',
  },
});
