import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { getSession } from '@/features/auth/session';
import { changeMpin, getMpinStatus, resetMpin, setMpin } from '@/features/passenger/services/passengerApi';
import { useKeyboardDismissOnBlur } from '@/hooks/use-keyboard-dismiss-on-blur';
import { useTheme } from '@/hooks/use-theme';

type RecoveryMode = 'change' | 'reset';

export default function MpinSettingsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  useKeyboardDismissOnBlur();

  const role = getSession().user?.type;
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [recoveryMode, setRecoveryMode] = useState<RecoveryMode>('change');
  const [currentMpin, setCurrentMpin] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getMpinStatus();
      if (!result.ok) {
        setError(result.message || 'Could not load MPIN status.');
        return;
      }
      setConfigured(result.data.configured);
      setRecoveryMode('change');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load MPIN status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadStatus();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadStatus]);

  const submit = async () => {
    Keyboard.dismiss();
    setError(null);
    setSuccess(null);
    if (!/^\d{4}$/.test(newMpin)) {
      setError('Choose a four-digit MPIN.');
      return;
    }
    if (newMpin !== confirmation) {
      setError('The MPIN entries do not match.');
      return;
    }
    if (configured && recoveryMode === 'change' && !/^\d{4}$/.test(currentMpin)) {
      setError('Enter your current four-digit MPIN.');
      return;
    }
    if (configured && recoveryMode === 'reset' && !currentPassword) {
      setError('Enter your account password to verify your identity.');
      return;
    }

    setSaving(true);
    try {
      const result = !configured
        ? await setMpin(newMpin, confirmation)
        : recoveryMode === 'reset'
          ? await resetMpin(currentPassword, newMpin, confirmation)
          : await changeMpin(currentMpin, newMpin, confirmation);

      if (!result.ok) {
        setError(result.message || 'MPIN could not be saved. Please try again.');
        if (result.status === 429) setCurrentMpin('');
        return;
      }

      setConfigured(true);
      setCurrentMpin('');
      setCurrentPassword('');
      setNewMpin('');
      setConfirmation('');
      setRecoveryMode('change');
      setSuccess(!configured ? 'Your MPIN is ready to authorize payments.' : 'Your MPIN was updated securely.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const title = configured
    ? recoveryMode === 'reset' ? 'Reset MPIN' : 'Change MPIN'
    : 'Set up MPIN';

  if (role !== 'passenger' && role !== 'driver') {
    return (
      <View style={styles.container}>
        <AppScreenHeader title="Security & MPIN" backButton={{ fallbackHref: '/(tabs)/home' }} />
        <View style={styles.centered}>
          <AppText style={styles.title}>MPIN is unavailable for this account</AppText>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader title="Security & MPIN" backButton={{ fallbackHref: '/(tabs)/home' }} />

      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xl }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.introBlock}>
            <AppText style={styles.title}>{loading ? 'Checking security…' : title}</AppText>
            <AppText style={styles.description}>
              Your 4-digit MPIN protects QR fare payments and wallet transfers on this device.
            </AppText>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={theme.tokens.actionPrimary} style={styles.loader} />
          ) : (
            <>
              <View style={styles.formCard}>
                {configured && recoveryMode === 'change' ? (
                  <PinField
                    label="Current MPIN"
                    value={currentMpin}
                    onChangeText={setCurrentMpin}
                    styles={styles}
                    tokens={theme.tokens}
                  />
                ) : null}

                {configured && recoveryMode === 'reset' ? (
                  <View style={styles.field}>
                    <AppText style={styles.label}>Account password</AppText>
                    <AppTextInput
                      accessibilityLabel="Current account password"
                      style={styles.passwordInput}
                      value={currentPassword}
                      onChangeText={setCurrentPassword}
                      placeholder="Verify your account password"
                      placeholderTextColor={theme.tokens.textMuted}
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="current-password"
                      textContentType="password"
                    />
                    <AppText style={styles.helper}>
                      Forgot your MPIN? Re-authenticate with your account password to replace it.
                    </AppText>
                  </View>
                ) : null}

                <PinField
                  label={configured ? 'New MPIN' : 'Four-digit MPIN'}
                  value={newMpin}
                  onChangeText={setNewMpin}
                  styles={styles}
                  tokens={theme.tokens}
                />
                <PinField
                  label="Confirm MPIN"
                  value={confirmation}
                  onChangeText={setConfirmation}
                  styles={styles}
                  tokens={theme.tokens}
                />

                {error ? <StatusBanner tone="error" message={error} /> : null}
                {success ? <StatusBanner tone="success" message={success} /> : null}

                <PrimaryButton
                  title={title}
                  onPress={() => void submit()}
                  loading={saving}
                />
              </View>

              {configured ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setRecoveryMode((mode) => (mode === 'change' ? 'reset' : 'change'));
                    setCurrentMpin('');
                    setCurrentPassword('');
                    setNewMpin('');
                    setConfirmation('');
                    setError(null);
                    setSuccess(null);
                  }}
                  style={styles.secondaryButton}
                >
                  <AppText style={styles.secondaryText}>
                    {recoveryMode === 'reset'
                      ? 'I remember my current MPIN'
                      : 'Forgot MPIN? Reset with account password'}
                  </AppText>
                </Pressable>
              ) : null}

              <View style={styles.notice}>
                <SymbolView
                  name={{ ios: 'info.circle.fill', android: 'info', web: 'info' }}
                  size={16}
                  tintColor={theme.tokens.textMuted}
                />
                <AppText style={styles.noticeText}>
                  Never share your MPIN. Gantbya Pay staff will never ask you for it.
                </AppText>
              </View>
            </>
          )}
        </ScrollView>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
}

function PinField({
  label,
  value,
  onChangeText,
  styles,
  tokens,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  styles: ReturnType<typeof createStyles>;
  tokens: ReturnType<typeof useTheme>['tokens'];
}) {
  return (
    <View style={styles.field}>
      <AppText style={styles.label}>{label}</AppText>
      <AppTextInput
        accessibilityLabel={label}
        style={styles.input}
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, 4))}
        placeholder="••••"
        placeholderTextColor={tokens.textMuted}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={4}
        autoComplete="off"
        autoCorrect={false}
      />
      <AppText style={styles.helper}>Enter exactly four digits.</AppText>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>) {
  const { tokens } = theme;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: tokens.background },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
    content: { padding: Spacing.four, gap: Spacing.four },
    introBlock: { gap: Spacing.one, paddingVertical: Spacing.one },
    title: {
      color: tokens.textPrimary,
      fontSize: 20,
      fontFamily: FontFamilies.bold,
    },
    description: {
      color: tokens.textSecondary,
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      lineHeight: 19,
    },
    loader: { marginTop: Spacing.xl },
    formCard: {
      padding: Spacing.four,
      borderRadius: Radius.large,
      backgroundColor: tokens.surfacePrimary,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      gap: Spacing.four,
    },
    field: { gap: 6 },
    label: {
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    input: {
      minHeight: 48,
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
      paddingHorizontal: 14,
      color: tokens.textPrimary,
      fontSize: 18,
      fontFamily: FontFamilies.bold,
      letterSpacing: 6,
    },
    passwordInput: {
      minHeight: 48,
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
      paddingHorizontal: 14,
      color: tokens.textPrimary,
      fontSize: 15,
      fontFamily: FontFamilies.regular,
    },
    helper: {
      color: tokens.textMuted,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      lineHeight: 17,
    },
    secondaryButton: {
      alignItems: 'center',
      paddingVertical: Spacing.two,
    },
    secondaryText: {
      color: tokens.actionPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
      textAlign: 'center',
    },
    notice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
      paddingHorizontal: Spacing.one,
    },
    noticeText: {
      flex: 1,
      color: tokens.textMuted,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      lineHeight: 17,
    },
  });
}
