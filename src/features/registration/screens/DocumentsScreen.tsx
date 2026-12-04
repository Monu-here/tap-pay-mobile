import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { AppBackButton } from '@/components/ui/app-back-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { DocumentUpload } from '../components/DocumentUpload';
import { FormTextField } from '../components/FormTextField';
import { useRegistration } from '../RegistrationContext';
import type {
  GeneralDocuments,
  SeniorDocuments,
  StudentDocuments,
  UserType,
} from '../types';

type DocumentErrors = Record<string, string | undefined>;

const USER_TYPE_TITLES: Record<Exclude<UserType, null>, string> = {
  student: 'Student verification',
  general: 'Identity verification',
  senior: 'Senior citizen verification',
};

export function DocumentsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { data, setDocuments } = useRegistration();
  const userType = data.userType;
  const [errors, setErrors] = useState<DocumentErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const updateDocuments = (patch: Partial<StudentDocuments & GeneralDocuments & SeniorDocuments>) => {
    if (!userType || !data.documents) return;
    setDocuments({ ...data.documents, ...patch } as StudentDocuments);
    const clearedKeys = Object.keys(patch) as (keyof StudentDocuments)[];
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of clearedKeys) next[key] = undefined;
      return next;
    });
  };

  const handleContinue = () => {
    setFormError(null);
    if (!userType || !data.documents) {
      router.replace('/register/user-type');
      return;
    }

    const nextErrors: DocumentErrors = {};

    if (userType === 'student') {
      const d = data.documents as StudentDocuments;
      if (!d.collegeName.trim()) nextErrors.collegeName = 'College name is required';
      if (!d.collegeAddress.trim()) nextErrors.collegeAddress = 'College address is required';
      if (!d.collegeIdNumber.trim()) nextErrors.collegeIdNumber = 'College ID card number is required';
      if (!d.collegeIdPhoto) nextErrors.collegeIdPhoto = 'College ID card photo is required';
    } else if (userType === 'general') {
      const d = data.documents as GeneralDocuments;
      if (!d.citizenshipNumber.trim()) nextErrors.citizenshipNumber = 'Citizenship certificate number is required';
      if (!d.citizenshipFrontPhoto) nextErrors.citizenshipFrontPhoto = 'Citizenship front photo is required';
    } else if (userType === 'senior') {
      const d = data.documents as SeniorDocuments;
      if (!d.seniorCardNumber.trim()) nextErrors.seniorCardNumber = 'Senior citizen card number is required';
      if (!d.seniorCardFrontPhoto) nextErrors.seniorCardFrontPhoto = 'Senior citizen card front photo is required';
    }

    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      setFormError('Please provide the required details and documents.');
      return;
    }
    router.push('/register/review');
  };

  if (!userType || !data.documents) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.background }]}>
        <AppText style={[styles.centerText, { color: theme.textSecondary }]}>
          Please select a passenger type first.
        </AppText>
        <PrimaryButton label="Select Passenger Type" onPress={() => router.replace('/register/user-type')} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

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
        <AppBackButton fallbackHref="/register/user-type" />
        <View style={styles.stepIndicator}>
          <AppText style={[styles.stepLabel, { color: theme.textSecondary }]}>
            Step 3 of 5
          </AppText>
          <View style={[styles.progressTrack, { backgroundColor: theme.surfaceSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { width: '60%', backgroundColor: theme.actionPrimary },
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
          <AppText style={[styles.title, { color: theme.text }]}>{USER_TYPE_TITLES[userType]}</AppText>
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
            Provide your identity details so we can verify your account.
          </AppText>
        </View>

        {userType === 'student' ? (
          <>
            <View style={styles.section}>
              <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
                College information
              </AppText>
              <FormTextField
                label="College Name"
                placeholder="Enter your college name"
                value={(data.documents as StudentDocuments).collegeName}
                onChangeText={(text) => updateDocuments({ collegeName: text })}
                error={errors.collegeName}
                required
              />
              <FormTextField
                label="College Address"
                placeholder="City, Street"
                value={(data.documents as StudentDocuments).collegeAddress}
                onChangeText={(text) => updateDocuments({ collegeAddress: text })}
                error={errors.collegeAddress}
                required
              />
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.section}>
              <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
                College ID card
              </AppText>
              <FormTextField
                label="College ID Card Number"
                placeholder="Enter ID card number"
                value={(data.documents as StudentDocuments).collegeIdNumber}
                onChangeText={(text) => updateDocuments({ collegeIdNumber: text })}
                error={errors.collegeIdNumber}
                required
                keyboardType="number-pad"
              />
              <FormTextField
                label="College ID Card Expiry (if applicable)"
                placeholder="YYYY-MM-DD, or leave blank"
                value={(data.documents as StudentDocuments).collegeIdExpiry}
                onChangeText={(text) => updateDocuments({ collegeIdExpiry: text })}
                error={errors.collegeIdExpiry}
                keyboardType="numbers-and-punctuation"
              />
              <DocumentUpload
                label="College ID Card Photo"
                hint="A clear photo of your college ID card"
                value={(data.documents as StudentDocuments).collegeIdPhoto}
                onChange={(image) => updateDocuments({ collegeIdPhoto: image })}
                required
              />
            </View>
          </>
        ) : null}

        {userType === 'general' ? (
          <View style={styles.section}>
            <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              Citizenship certificate
            </AppText>
            <FormTextField
              label="Citizenship Certificate Number"
              placeholder="Enter certificate number"
              value={(data.documents as GeneralDocuments).citizenshipNumber}
              onChangeText={(text) => updateDocuments({ citizenshipNumber: text })}
              error={errors.citizenshipNumber}
              required
              keyboardType="number-pad"
            />
            <DocumentUpload
              label="Citizenship Certificate Front Photo"
              hint="A clear photo of the front page of your certificate"
              value={(data.documents as GeneralDocuments).citizenshipFrontPhoto}
              onChange={(image) => updateDocuments({ citizenshipFrontPhoto: image })}
              required
            />
            <DocumentUpload
              label="Citizenship Certificate Back Photo (optional)"
              hint="Include if the reverse side holds important details"
              value={(data.documents as GeneralDocuments).citizenshipBackPhoto}
              onChange={(image) => updateDocuments({ citizenshipBackPhoto: image })}
            />
          </View>
        ) : null}

        {userType === 'senior' ? (
          <View style={styles.section}>
            <AppText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              Senior citizen card
            </AppText>
            <FormTextField
              label="Senior Citizen Card Number"
              placeholder="Enter card number"
              value={(data.documents as SeniorDocuments).seniorCardNumber}
              onChangeText={(text) => updateDocuments({ seniorCardNumber: text })}
              error={errors.seniorCardNumber}
              required
              keyboardType="number-pad"
            />
            <DocumentUpload
              label="Senior Citizen Card Front Photo"
              hint="A clear photo of the front of your senior citizen card"
              value={(data.documents as SeniorDocuments).seniorCardFrontPhoto}
              onChange={(image) => updateDocuments({ seniorCardFrontPhoto: image })}
              required
            />
            <DocumentUpload
              label="Senior Citizen Card Back Photo (optional)"
              hint="Include if the reverse side holds important details"
              value={(data.documents as SeniorDocuments).seniorCardBackPhoto}
              onChange={(image) => updateDocuments({ seniorCardBackPhoto: image })}
            />
          </View>
        ) : null}

        {formError ? <StatusBanner tone="error" message={formError} /> : null}

        <PrimaryButton label="Review Details" onPress={handleContinue} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 20,
  },
  centerText: {
    fontSize: 15,
    textAlign: 'center',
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
});
