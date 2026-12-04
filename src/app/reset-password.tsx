import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { resetPassword } from '@/features/auth/services/auth';
import { useTheme } from '@/hooks/use-theme';

type InputInstance = ComponentRef<typeof TextInput>;

export default function ResetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const searchParams = useLocalSearchParams<{ email?: string; token?: string }>();

  const [email, setEmail] = useState(searchParams.email ?? '');
  const [token, setToken] = useState(searchParams.token ?? '');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const tokenInputRef = useRef<InputInstance>(null);
  const passwordInputRef = useRef<InputInstance>(null);
  const confirmationInputRef = useRef<InputInstance>(null);

  const handleSubmit = async () => {
    if (!email.trim() || !token.trim()) {
      setError('Email and reset token are required.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Passwords do not match.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const result = await resetPassword(email, token, password, passwordConfirmation);
      if (result.ok) {
        setSuccess(true);
      } else {
        setError(result.message || 'Unable to reset password. Check your token and try again.');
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
        title="Reset Password"
        backButton={{
          accessibilityLabel: 'Back to sign in',
          onPress: () => router.replace('/login'),
        }}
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
              Create a new password
            </AppText>
            <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
              Enter the reset token from your email and choose a new password.
            </AppText>
          </View>

          {success ? (
            <View style={styles.successBlock}>
              <StatusBanner
                tone="success"
                title="Password updated"
                message="Your password has been reset. Sign in with your new credentials."
              />
              <PrimaryButton
                label="Back to Sign In"
                onPress={() => router.replace('/login')}
              />
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.field}>
                <AppText style={[styles.fieldLabel, { color: theme.text }]}>Email address</AppText>
                <AppTextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfacePrimary,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                  value={email}
                  onChangeText={(val) => {
                    setEmail(val);
                    setError(null);
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => tokenInputRef.current?.focus()}
                />
              </View>

              <View style={styles.field}>
                <AppText style={[styles.fieldLabel, { color: theme.text }]}>Reset token</AppText>
                <AppTextInput
                  ref={tokenInputRef}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfacePrimary,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                  value={token}
                  onChangeText={(val) => {
                    setToken(val);
                    setError(null);
                  }}
                  placeholder="Paste reset token"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                />
              </View>

              <View style={styles.field}>
                <AppText style={[styles.fieldLabel, { color: theme.text }]}>New password</AppText>
                <AppTextInput
                  ref={passwordInputRef}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfacePrimary,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                  value={password}
                  onChangeText={(val) => {
                    setPassword(val);
                    setError(null);
                  }}
                  placeholder="At least 8 characters"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => confirmationInputRef.current?.focus()}
                />
              </View>

              <View style={styles.field}>
                <AppText style={[styles.fieldLabel, { color: theme.text }]}>
                  Confirm new password
                </AppText>
                <AppTextInput
                  ref={confirmationInputRef}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfacePrimary,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                  value={passwordConfirmation}
                  onChangeText={(val) => {
                    setPasswordConfirmation(val);
                    setError(null);
                  }}
                  placeholder="Re-enter password"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                />
              </View>

              {error ? <StatusBanner tone="error" message={error} /> : null}

              <PrimaryButton
                label={isSubmitting ? 'Resetting…' : 'Reset Password'}
                loading={isSubmitting}
                onPress={handleSubmit}
                disabled={isSubmitting}
              />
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
    gap: 16,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  input: {
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    height: TouchTargets.input,
    borderWidth: 1,
    fontSize: 15,
  },
  successBlock: {
    gap: 16,
  },
});
