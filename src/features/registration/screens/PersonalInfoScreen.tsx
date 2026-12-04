import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { AppBackButton } from '@/components/ui/app-back-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { AdDatePickerModal } from '../components/AdDatePickerModal';
import { BsDatePickerModal } from '../components/BsDatePickerModal';
import { DatePickerField } from '../components/DatePickerField';
import { FormTextField, VisibilityToggle } from '../components/FormTextField';
import { useRegistration } from '../RegistrationContext';
import type { PersonalInfo } from '../types';
import { convertAdToBs, convertBsToAd, formatBsIso, todayAdIso, type BsDate } from '../utils/nepaliDate';
import { validatePersonalInfo } from '../validation';

type InputInstance = ComponentRef<typeof TextInput>;

export function PersonalInfoScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { data, setPersonal } = useRegistration();
  const [personal, setLocalPersonal] = useState<PersonalInfo>(data.personal);
  const nameNepaliRef = useRef<InputInstance>(null);
  const emailRef = useRef<InputInstance>(null);
  const phoneRef = useRef<InputInstance>(null);
  const addressRef = useRef<InputInstance>(null);
  const passwordRef = useRef<InputInstance>(null);
  const confirmPasswordRef = useRef<InputInstance>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof PersonalInfo, string>>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showAdPicker, setShowAdPicker] = useState(false);
  const [showBsPicker, setShowBsPicker] = useState(false);

  const updateField = <K extends keyof PersonalInfo>(key: K, value: PersonalInfo[K]) => {
    setLocalPersonal((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const setDateError = (message: string | null) => {
    setErrors((prev) => ({ ...prev, dateOfBirthAD: message ?? undefined }));
  };

  const handleAdDateSelected = (adIso: string) => {
    const outcome = convertAdToBs(adIso, { rejectFuture: true });
    if (!outcome.ok) {
      setDateError(outcome.message);
      return;
    }
    setDateError(null);
    setLocalPersonal((prev) => ({
      ...prev,
      dateOfBirthAD: adIso,
      dateOfBirthBS: formatBsIso(outcome.value),
    }));
  };

  const handleBsDateSelected = (bs: BsDate) => {
    const outcome = convertBsToAd(bs, { rejectFuture: true });
    if (!outcome.ok) {
      setDateError(outcome.message);
      return;
    }
    setDateError(null);
    setLocalPersonal((prev) => ({
      ...prev,
      dateOfBirthAD: outcome.value,
      dateOfBirthBS: formatBsIso(bs),
    }));
  };

  const handleContinue = () => {
    const validationErrors = validatePersonalInfo(personal);
    setErrors(validationErrors);
    if (Object.values(validationErrors).some(Boolean)) {
      setFormError('Please review the highlighted fields and try again.');
      return;
    }
    setFormError(null);
    setPersonal(personal);
    router.push('/register/user-type');
  };

  const goToLogin = () => {
    router.replace('/login');
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      {/* Header with step progress */}
      <View
        style={[
          styles.headerRow,
          {
            paddingTop: insets.top + Spacing.two,
            paddingHorizontal: 20,
            backgroundColor: theme.surfacePrimary,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <AppBackButton accessibilityLabel="Go back to login" onPress={goToLogin} />

        <View style={styles.stepIndicator}>
          <AppText style={[styles.stepLabel, { color: theme.textSecondary }]}>
            Step 1 of 5
          </AppText>
          <View style={[styles.progressTrack, { backgroundColor: theme.surfaceSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { width: '20%', backgroundColor: theme.actionPrimary },
              ]}
            />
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
          <AppText style={[styles.title, { color: theme.text }]}>Create account</AppText>
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
            Enter your personal details to set up your Gantbya Pay account.
          </AppText>
        </View>

        {/* Personal Details */}
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Personal details
          </AppText>
          <FormTextField
            label="Full Name (English)"
            placeholder="e.g. Aarav Sharma"
            value={personal.fullNameEnglish}
            onChangeText={(text) => updateField('fullNameEnglish', text)}
            error={errors.fullNameEnglish}
            required
            autoCapitalize="words"
            textContentType="name"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => nameNepaliRef.current?.focus()}
          />
          <FormTextField
            label="Full Name (Nepali)"
            placeholder="पूरा नाम लेख्नुहोस्"
            value={personal.fullNameNepali}
            onChangeText={(text) => updateField('fullNameNepali', text)}
            error={errors.fullNameNepali}
            required
            inputRef={nameNepaliRef}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => emailRef.current?.focus()}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        {/* Contact & Address */}
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Contact &amp; address
          </AppText>
          <FormTextField
            label="Email Address"
            placeholder="you@example.com"
            value={personal.email}
            onChangeText={(text) => updateField('email', text)}
            error={errors.email}
            required
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            inputRef={emailRef}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => phoneRef.current?.focus()}
          />
          <FormTextField
            label="Mobile Phone Number"
            placeholder="98XXXXXXXX"
            value={personal.phoneNumber}
            onChangeText={(text) => updateField('phoneNumber', text)}
            error={errors.phoneNumber}
            required
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            prefix="+977"
            inputRef={phoneRef}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => addressRef.current?.focus()}
          />
          <FormTextField
            label="Home / Work Address"
            placeholder="e.g. Kathmandu, Ward No. 4"
            value={personal.address}
            onChangeText={(text) => updateField('address', text)}
            error={errors.address}
            required
            autoCapitalize="words"
            inputRef={addressRef}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        {/* Date of Birth */}
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Date of birth
          </AppText>
          <DatePickerField
            label="Date of Birth (AD)"
            placeholder="Select Gregorian date"
            value={personal.dateOfBirthAD || null}
            onPress={() => setShowAdPicker(true)}
            error={errors.dateOfBirthAD}
            required
            suffix="AD"
          />
          <DatePickerField
            label="Date of Birth (BS)"
            placeholder="Select Bikram Sambat date"
            value={personal.dateOfBirthBS || null}
            onPress={() => setShowBsPicker(true)}
            required
            suffix="BS"
          />
          {personal.dateOfBirthAD && personal.dateOfBirthBS && !errors.dateOfBirthAD ? (
            <AppText style={[styles.syncHint, { color: theme.textMuted }]}>
              AD and BS dates stay synced automatically.
            </AppText>
          ) : null}
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        {/* Security */}
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Account password
          </AppText>
          <FormTextField
            label="Password"
            placeholder="Create password (min. 8 characters)"
            value={personal.password}
            onChangeText={(text) => updateField('password', text)}
            error={errors.password}
            required
            secureTextEntry={!showPassword}
            textContentType="newPassword"
            inputRef={passwordRef}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => confirmPasswordRef.current?.focus()}
            trailing={
              <VisibilityToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
            }
          />
          <FormTextField
            label="Confirm Password"
            placeholder="Re-enter your password"
            value={personal.confirmPassword}
            onChangeText={(text) => updateField('confirmPassword', text)}
            error={errors.confirmPassword}
            required
            secureTextEntry={!showConfirmPassword}
            textContentType="newPassword"
            inputRef={confirmPasswordRef}
            returnKeyType="go"
            onSubmitEditing={handleContinue}
            trailing={
              <VisibilityToggle
                visible={showConfirmPassword}
                onToggle={() => setShowConfirmPassword((v) => !v)}
              />
            }
          />
        </View>

        {formError ? <StatusBanner tone="error" message={formError} /> : null}

        <PrimaryButton label="Continue" onPress={handleContinue} />

        <View style={styles.loginRow}>
          <AppText style={[styles.loginPrompt, { color: theme.textSecondary }]}>
            Already have an account?
          </AppText>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={goToLogin}>
            <AppText style={[styles.loginLink, { color: theme.actionPrimary }]}>Sign in</AppText>
          </Pressable>
        </View>
      </ScrollView>

      <AdDatePickerModal
        visible={showAdPicker}
        value={personal.dateOfBirthAD || null}
        maximumDate={todayAdIso()}
        onCancel={() => setShowAdPicker(false)}
        onConfirm={(adIso) => {
          setShowAdPicker(false);
          handleAdDateSelected(adIso);
        }}
      />

      <BsDatePickerModal
        visible={showBsPicker}
        value={personal.dateOfBirthBS || null}
        onCancel={() => setShowBsPicker(false)}
        onConfirm={(bs) => {
          setShowBsPicker(false);
          handleBsDateSelected(bs);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stepIndicator: {
    flex: 1,
    gap: 6,
  },
  stepLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 20,
  },
  headingBlock: {
    gap: 4,
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  section: {
    gap: 14,
  },
  sectionTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  syncHint: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  loginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  loginPrompt: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
  },
  loginLink: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
});
