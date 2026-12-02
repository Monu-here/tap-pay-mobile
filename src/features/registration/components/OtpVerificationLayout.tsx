import { AppText } from '@/components/typography/app-text';
import { AppBackButton } from '@/components/ui/app-back-button';
/**
 * Shared shell for both OTP verification screens.
 *
 * The email and phone screens are identical apart from a heading, a
 * destination and button labels, so both render through this component and
 * only supply their own copy. Keeping it here means the two screens can never
 * drift apart visually, and the state machine lives in one place.
 */

import { type ReactNode, type Ref } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { PrimaryButton } from '@/components/ui/primary-button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { OtpInput, type OtpInputRef } from './OtpInput';

type ResendVerificationStatus = { tone: 'success' | 'error'; message: string };

export type OtpVerificationLayoutProps = {
  /** 1-based step position within the overall flow. */
  step: number;
  heading: string;
  /** Already-formatted contact value shown under the heading. */
  destination: string;
  /** Optional label above the destination, e.g. "Email address". */
  destinationLabel?: string;
  message: string;
  code: string;
  onCodeChange: (code: string) => void;
  codeError: string | null;
  formError: string | null;
  isVerifying: boolean;
  isVerifyDisabled: boolean;
  verifyLabel: string;
  onVerify: () => void;
  onBack: () => void;
  secondsLeft: number;
  canResend: boolean;
  onResend: () => void;
  changeLabel: string;
  /** Development hint such as the mock code, or null in production. */
  devHint: string | null;
  otpInputRef: Ref<OtpInputRef>;
  footerNote: string;
  /**
   * Optional secondary action that (re)sends the backend verification email.
   * Supplied only where email is verified (never on the phone screen); when
   * present, an extra button and its status render under the OTP resend row.
   */
  onResendEmail?: () => void;
  resendEmailLabel?: string;
  isResendingEmail?: boolean;
  resendEmailStatus?: ResendVerificationStatus | null;
};

export function OtpVerificationLayout({
  step,
  heading,
  destination,
  destinationLabel,
  message,
  code,
  onCodeChange,
  codeError,
  formError,
  isVerifying,
  isVerifyDisabled,
  verifyLabel,
  onVerify,
  onBack,
  secondsLeft,
  canResend,
  onResend,
  changeLabel,
  devHint,
  otpInputRef,
  footerNote,
  onResendEmail,
  resendEmailLabel,
  isResendingEmail,
  resendEmailStatus,
}: OtpVerificationLayoutProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const shownError = codeError ?? formError;

  const styles = createStyles(theme);

  const resendView: ReactNode = canResend ? (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onResend} style={styles.resendButton}>
      <AppText style={styles.resendActive}>Resend code</AppText>
    </Pressable>
  ) : (
    <View style={styles.resendButton}>
      <AppText style={styles.resendWaiting}>Resend code in {secondsLeft}s</AppText>
    </View>
  );

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.headerRow,
          { paddingTop: insets.top + Spacing.two, paddingHorizontal: Spacing.four },
        ]}
      >
        <AppBackButton accessibilityLabel="Go back" onPress={onBack} />
        <View style={styles.stepIndicator}>
          <AppText style={styles.stepLabel}>Step {step} of 7</AppText>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${(step / 7) * 100}%` }]} />
          </View>
        </View>
      </View>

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
        <View style={styles.headingBlock}>
          <AppText style={styles.title}>{heading}</AppText>
          <AppText style={styles.message}>{message}</AppText>
        </View>

        <View style={styles.destinationCard}>
          <View style={styles.destinationIconWrap}>
            <SymbolView
              name={
                destinationLabel === 'Phone number'
                  ? { ios: 'phone.fill', android: 'phone', web: 'phone' }
                  : { ios: 'envelope.fill', android: 'email', web: 'email' }
              }
              size={20}
              tintColor={theme.actionPrimary}
            />
          </View>
          <View style={styles.destinationTextWrap}>
            {destinationLabel && <AppText style={styles.destinationLabel}>{destinationLabel}</AppText>}
            <AppText style={styles.destination} numberOfLines={1}>
              {destination}
            </AppText>
          </View>
        </View>

        <OtpInput
          ref={otpInputRef}
          value={code}
          onChange={onCodeChange}
          hasError={Boolean(shownError)}
        />

        {shownError && <AppText style={styles.error}>{shownError}</AppText>}

        {devHint && (
          <View style={styles.devHint}>
            <AppText style={styles.devHintText}>
              Development build: the mock code is {devHint}. No email or SMS is actually sent.
            </AppText>
          </View>
        )}

        <View style={styles.footer}>
          <PrimaryButton
            label={verifyLabel}
            onPress={onVerify}
            disabled={isVerifyDisabled || isVerifying}
            style={isVerifyDisabled && !isVerifying ? styles.buttonDisabled : undefined}
          />
          {resendView}
          <Pressable accessibilityRole="button" hitSlop={8} onPress={onBack} style={styles.changeButton}>
            <AppText style={styles.changeText}>{changeLabel}</AppText>
          </Pressable>
        </View>

        {onResendEmail && (
          <View style={styles.emailResendBlock}>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              disabled={isResendingEmail}
              onPress={onResendEmail}
              style={styles.emailResendButton}
            >
              <AppText style={[styles.emailResendText, isResendingEmail && styles.emailResendBusy]}>
                {isResendingEmail ? 'Sending…' : (resendEmailLabel ?? 'Resend verification email')}
              </AppText>
            </Pressable>
            {resendEmailStatus && (
              <AppText
                style={[
                  styles.emailResendStatus,
                  resendEmailStatus.tone === 'error' && styles.emailResendStatusError,
                ]}
              >
                {resendEmailStatus.message}
              </AppText>
            )}
          </View>
        )}

        <AppText style={styles.note}>{footerNote}</AppText>
      </ScrollView>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingBottom: Spacing.two,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 18,
    color: theme.text,
    fontWeight: '600',
  },
  stepIndicator: {
    flex: 1,
    gap: Spacing.one,
  },
  stepLabel: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.surfaceSecondary,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: theme.actionPrimary,
  },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    gap: Spacing.four,
  },
  headingBlock: {
    gap: Spacing.one,
  },
  title: {
    color: theme.text,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  message: {
    color: theme.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
  destinationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 14,
    backgroundColor: theme.surfaceSecondary,
  },
  destinationIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surfacePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destinationTextWrap: {
    flex: 1,
    gap: 2,
  },
  destinationLabel: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  destination: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '600',
  },
  error: {
    color: theme.error,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  devHint: {
    padding: Spacing.three,
    borderRadius: 12,
    backgroundColor: theme.surfaceElevated,
    borderLeftWidth: 3,
    borderLeftColor: theme.actionPrimary,
  },
  devHintText: {
    color: theme.text,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  footer: {
    gap: Spacing.two,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  resendButton: {
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  resendActive: {
    color: theme.actionPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  resendWaiting: {
    color: theme.textSecondary,
    fontSize: 14,
  },
  changeButton: {
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  changeText: {
    color: theme.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  note: {
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  emailResendBlock: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  emailResendButton: {
    paddingVertical: Spacing.two,
  },
  emailResendText: {
    color: theme.actionPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  emailResendBusy: {
    color: theme.textSecondary,
  },
  emailResendStatus: {
    color: theme.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    textAlign: 'center',
  },
  emailResendStatusError: {
    color: theme.error,
  },
});
}
