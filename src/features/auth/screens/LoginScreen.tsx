import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { login as L, t } from '@/constants/strings';
import { IconSizes, Radius, Spacing, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { getDeviceName, login } from '../services/auth';
import {
  clearSession,
  consumePendingAuthMessage,
  getRoleDashboardPath,
  getUserRole,
  saveSession,
} from '../session';

type SymbolName = { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
type InputInstance = ComponentRef<typeof TextInput>;

type LoginTextFieldProps = TextInputProps & {
  label: string;
  icon: SymbolName;
  error?: string | null;
  trailing?: ReactNode;
  onSubmit?: () => void;
  inputRef?: Ref<InputInstance>;
};

function LoginTextField({
  label,
  icon,
  error,
  trailing,
  onSubmit,
  inputRef,
  style,
  ...rest
}: LoginTextFieldProps) {
  const theme = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  const hasError = Boolean(error);

  return (
    <View style={styles.field}>
      <AppText style={[styles.fieldLabel, { color: theme.text }]}>{label}</AppText>
      <View
        style={[
          styles.fieldInputContainer,
          {
            backgroundColor: theme.surfacePrimary,
            borderColor: hasError
              ? theme.error
              : isFocused
                ? theme.actionPrimary
                : theme.border,
          },
        ]}
      >
        <SymbolView
          name={icon}
          size={IconSizes.small}
          tintColor={hasError ? theme.error : isFocused ? theme.actionPrimary : theme.textMuted}
        />
        <AppTextInput
          ref={inputRef}
          placeholderTextColor={theme.textMuted}
          style={[styles.fieldInput, { color: theme.text }, style]}
          onSubmitEditing={onSubmit}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          {...rest}
        />
        {trailing}
      </View>
      {hasError ? (
        <AppText style={[styles.fieldError, { color: theme.error }]}>{error}</AppText>
      ) : null}
    </View>
  );
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const searchParams = useLocalSearchParams<{ email?: string }>();

  const [email, setEmail] = useState(searchParams.email ?? '');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [generalError, setGeneralError] = useState<string | null>(() => consumePendingAuthMessage());
  const [cooldown, setCooldown] = useState(0);
  const passwordInputRef = useRef<InputInstance>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => {
      setCooldown((current) => {
        if (current <= 1) {
          clearInterval(id);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const validate = (): boolean => {
    const trimmed = email.trim();
    const errors: { email?: string; password?: string } = {};
    if (!trimmed) errors.email = L.error.emailRequired;
    else if (!EMAIL_REGEX.test(trimmed)) errors.email = L.error.emailInvalid;
    if (!password) errors.password = L.error.passwordRequired;
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    Keyboard.dismiss();
    setGeneralError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    const result = await login(email, password, getDeviceName());
    setIsSubmitting(false);

    if (result.ok) {
      try {
        await saveSession({ token: result.token, expiresAt: result.expiresAt, user: result.user });
      } catch {
        try {
          await clearSession();
        } catch {
          // Keep login screen active
        }
        setGeneralError('Could not securely save your session. Please try signing in again.');
        return;
      }
      const needsVerification =
        result.user.email_verified === false || result.user.phone_verified === false;
      const destination = getRoleDashboardPath(getUserRole(result.user));
      router.replace(needsVerification ? '/register/verification' : (destination as any));
      return;
    }

    switch (result.reason) {
      case 'validation':
        setFieldErrors({
          email: result.fieldErrors?.email,
          password: result.fieldErrors?.password,
        });
        setGeneralError(result.message);
        break;
      case 'invalidCredentials':
        setFieldErrors({});
        setGeneralError(result.message);
        break;
      case 'rateLimited':
        setFieldErrors({});
        setGeneralError(L.rateLimited);
        setCooldown(result.retryAfter ?? 30);
        break;
      case 'network':
        setGeneralError(L.error.network);
        break;
      case 'unauthorized':
        setGeneralError(L.error.sessionExpired);
        break;
      default:
        setGeneralError(result.message || L.error.generic);
        break;
    }
  };

  const handleEmailChange = (text: string) => {
    setEmail(text);
    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
    if (generalError) setGeneralError(null);
  };

  const handlePasswordChange = (text: string) => {
    setPassword(text);
    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
    if (generalError) setGeneralError(null);
  };

  const isDisabled =
    isSubmitting || cooldown > 0 || email.trim().length === 0 || password.length === 0;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + Spacing.four,
            paddingBottom: insets.bottom + Spacing.four,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandHeader}>
          <View
            style={[
              styles.logoBadge,
              {
                backgroundColor: theme.surfacePrimary,
                borderColor: theme.border,
              },
            ]}
          >
            <Image
              source={require('@/assets/images/eyatra-logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
          <View style={styles.brandCopy}>
            <AppText style={[styles.appName, { color: theme.text }]}>Gantbya Pay</AppText>
            <AppText style={[styles.appTagline, { color: theme.textMuted }]}>
              Nepal Public Transit &amp; Wallet
            </AppText>
          </View>
        </View>

        <View style={styles.titleBlock}>
          <AppText style={[styles.title, { color: theme.text }]}>Sign in</AppText>
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
            {L.subtitle}
          </AppText>
        </View>

        <View style={styles.form}>
          <LoginTextField
            label={L.emailLabel}
            value={email}
            onChangeText={handleEmailChange}
            placeholder={L.emailPlaceholder}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            blurOnSubmit={false}
            error={fieldErrors.email}
            icon={{ ios: 'envelope', android: 'email', web: 'email' }}
            onSubmit={() => passwordInputRef.current?.focus()}
          />

          <LoginTextField
            label={L.passwordLabel}
            value={password}
            onChangeText={handlePasswordChange}
            placeholder={L.passwordPlaceholder}
            secureTextEntry={!isPasswordVisible}
            textContentType="password"
            autoCapitalize="none"
            returnKeyType="go"
            onSubmit={handleSubmit}
            inputRef={passwordInputRef}
            error={fieldErrors.password}
            icon={{ ios: 'lock', android: 'lock', web: 'lock' }}
            trailing={
              <Pressable
                onPress={() => setIsPasswordVisible((visible) => !visible)}
                accessibilityRole="button"
                accessibilityLabel={isPasswordVisible ? L.hidePassword : L.showPassword}
                hitSlop={10}
                style={styles.visibilityToggle}
              >
                <SymbolView
                  name={{
                    ios: isPasswordVisible ? 'eye.slash' : 'eye',
                    android: isPasswordVisible ? 'visibility_off' : 'visibility',
                    web: isPasswordVisible ? 'visibility_off' : 'visibility',
                  }}
                  size={IconSizes.medium}
                  tintColor={theme.textMuted}
                />
              </Pressable>
            }
          />

          <View style={styles.forgotPasswordRow}>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() =>
                router.push(
                  email
                    ? (`/forgot-password?email=${encodeURIComponent(email)}` as any)
                    : '/forgot-password',
                )
              }
            >
              <AppText style={[styles.forgotPasswordLink, { color: theme.actionPrimary }]}>
                Forgot password?
              </AppText>
            </Pressable>
          </View>

          {generalError ? (
            <StatusBanner tone="error" message={generalError} />
          ) : null}

          {cooldown > 0 ? (
            <AppText style={[styles.cooldownText, { color: theme.textSecondary }]}>
              {t(L.retryIn, { seconds: cooldown })}
            </AppText>
          ) : null}
        </View>

        <View style={styles.actions}>
          <PrimaryButton
            label={isSubmitting ? L.loggingIn : L.loginCta}
            loading={isSubmitting}
            onPress={handleSubmit}
            disabled={isDisabled}
          />

          <View style={styles.registerRow}>
            <AppText style={[styles.registerPrompt, { color: theme.textSecondary }]}>
              {L.registerPrompt}
            </AppText>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.push('/register/personal-info')}
            >
              <AppText style={[styles.registerLink, { color: theme.actionPrimary }]}>
                {L.registerCta}
              </AppText>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 24,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 34,
    height: 34,
    borderRadius: Radius.small,
  },
  brandCopy: {
    gap: 2,
  },
  appName: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    letterSpacing: -0.3,
  },
  appTagline: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  titleBlock: {
    gap: 4,
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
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
  fieldInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    height: TouchTargets.input,
  },
  fieldInput: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  visibilityToggle: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldError: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  forgotPasswordRow: {
    alignItems: 'flex-end',
  },
  forgotPasswordLink: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  cooldownText: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    textAlign: 'center',
  },
  actions: {
    gap: 16,
    marginTop: 4,
  },
  registerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  registerPrompt: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
  },
  registerLink: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
});
