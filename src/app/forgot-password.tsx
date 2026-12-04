import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, Spacing, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { forgotPassword } from '@/features/auth/services/auth';
import { useTheme } from '@/hooks/use-theme';

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setError(null);
    setMessage(null);
    setIsSubmitting(true);

    try {
      const result = await forgotPassword(email);
      if (result.ok) {
        setMessage('If an account matches that email, a password reset token has been sent.');
      } else {
        setError(result.message || 'Unable to send password reset instructions. Please try again.');
      }
    } catch {
      setError('Connection error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="Forgot Password"
        backButton={{ fallbackHref: '/login', accessibilityLabel: 'Back to sign in' }}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + Spacing.five },
          ]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          <View style={styles.introBlock}>
            <AppText style={[styles.title, { color: theme.text }]}>
              Reset your password
            </AppText>
            <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
              Enter the email linked to your Gantbya Pay account and we&apos;ll send a reset token.
            </AppText>
          </View>

          {message ? (
            <View style={styles.successBlock}>
              <StatusBanner tone="success" title="Instructions sent" message={message} />
              <PrimaryButton
                label="Enter Reset Token"
                onPress={() => router.push(`/reset-password?email=${encodeURIComponent(email)}` as any)}
              />
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.field}>
                <AppText style={[styles.fieldLabel, { color: theme.text }]}>
                  Email address
                </AppText>
                <View
                  style={[
                    styles.inputContainer,
                    {
                      backgroundColor: theme.surfacePrimary,
                      borderColor: error ? theme.error : theme.border,
                    },
                  ]}
                >
                  <SymbolView
                    name={{ ios: 'envelope', android: 'email', web: 'email' }}
                    size={IconSizes.small}
                    tintColor={theme.textMuted}
                  />
                  <AppTextInput
                    style={[styles.input, { color: theme.text }]}
                    value={email}
                    onChangeText={(val) => {
                      setEmail(val);
                      setError(null);
                    }}
                    placeholder="you@example.com"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="go"
                    onSubmitEditing={handleSubmit}
                  />
                </View>
                {error ? (
                  <AppText style={[styles.errorText, { color: theme.error }]}>{error}</AppText>
                ) : null}
              </View>

              <PrimaryButton
                label={isSubmitting ? 'Sending…' : 'Send Reset Token'}
                loading={isSubmitting}
                onPress={handleSubmit}
                disabled={isSubmitting}
              />

              <Pressable
                onPress={() => router.push(`/reset-password?email=${encodeURIComponent(email)}` as any)}
                style={styles.tokenPrompt}
                hitSlop={8}
              >
                <AppText style={[styles.tokenPromptText, { color: theme.actionPrimary }]}>
                  Already have a reset token? Enter it here
                </AppText>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 24,
  },
  introBlock: {
    gap: 6,
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 22,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  form: {
    gap: 18,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    height: TouchTargets.input,
    gap: 10,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  errorText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  tokenPrompt: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  tokenPromptText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  successBlock: {
    gap: 16,
  },
});
