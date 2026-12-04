import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { AppBackButton } from '@/components/ui/app-back-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { useRegistration } from '../RegistrationContext';
import { registrationService } from '../services/registration';
import type { RegistrationResult } from '../services/registration/types';
import {
  EMPTY_PERSONAL,
  type DocumentImage,
  type GeneralDocuments,
  type SeniorDocuments,
  type StudentDocuments,
  type UserType,
} from '../types';

const USER_TYPE_LABELS: Record<Exclude<UserType, null>, string> = {
  student: 'Student',
  general: 'General Passenger',
  senior: 'Senior Citizen',
};

const formatValue = (value: string) => (value.trim() ? value.trim() : '—');

export function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { data } = useRegistration();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitFieldErrors, setSubmitFieldErrors] = useState<string[]>([]);
  const [cooldown, setCooldown] = useState(0);

  const personal = data?.personal ?? EMPTY_PERSONAL;
  const userType = data?.userType ?? null;
  const documents = data?.documents ?? null;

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

  const handleSubmit = async () => {
    setSubmitError(null);
    setSubmitFieldErrors([]);
    setIsSubmitting(true);

    let registrationResult: RegistrationResult;
    try {
      registrationResult = await registrationService.register(data);
    } catch {
      setIsSubmitting(false);
      setSubmitError('Could not submit your account details. Check your connection and try again.');
      return;
    }
    setIsSubmitting(false);

    if (!registrationResult.ok) {
      setSubmitError(registrationResult.message);
      setSubmitFieldErrors(
        Object.entries(registrationResult.fieldErrors ?? {}).map(
          ([field, message]) => `${field.replaceAll('_', ' ')}: ${message}`,
        ),
      );
      if (registrationResult.retryAfter) setCooldown(registrationResult.retryAfter);
      return;
    }

    router.replace('/register/phone-otp');
  };

  const renderPhotoStatus = (image?: DocumentImage | null) =>
    image ? 'Attached' : 'Not attached';

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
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
        <AppBackButton fallbackHref="/register/documents" />
        <View style={styles.stepIndicator}>
          <AppText style={[styles.stepLabel, { color: theme.textSecondary }]}>
            Step 4 of 5
          </AppText>
          <View style={[styles.progressTrack, { backgroundColor: theme.surfaceSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { width: '80%', backgroundColor: theme.actionPrimary },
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
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headingBlock}>
          <AppText style={[styles.title, { color: theme.text }]}>Review your details</AppText>
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
            Confirm everything is accurate before creating your account.
          </AppText>
        </View>

        <StatusBanner
          tone="info"
          message="Identity documents are reviewed by our team before full account approval."
        />

        <ReviewSection
          title="Personal information"
          onEdit={() => router.push('/register/personal-info')}
          rows={[
            { label: 'Full Name (English)', value: formatValue(personal.fullNameEnglish) },
            { label: 'Full Name (Nepali)', value: formatValue(personal.fullNameNepali) },
            { label: 'Date of Birth (AD)', value: formatValue(personal.dateOfBirthAD) },
            { label: 'Date of Birth (BS)', value: formatValue(personal.dateOfBirthBS) },
          ]}
        />

        <ReviewSection
          title="Contact information"
          onEdit={() => router.push('/register/personal-info')}
          rows={[
            { label: 'Email', value: formatValue(personal.email) },
            {
              label: 'Phone',
              value: personal.phoneNumber
                ? `+977 ${formatValue(personal.phoneNumber)}`
                : '—',
            },
            { label: 'Address', value: formatValue(personal.address) },
          ]}
        />

        <ReviewSection
          title="Passenger type"
          onEdit={() => router.push('/register/user-type')}
          rows={[
            {
              label: 'Category',
              value: userType ? USER_TYPE_LABELS[userType] : 'Not selected',
            },
          ]}
        />

        {userType === 'student' && documents ? (
          <ReviewSection
            title="College information"
            onEdit={() => router.push('/register/documents')}
            rows={[
              { label: 'College Name', value: formatValue((documents as StudentDocuments).collegeName) },
              { label: 'College Address', value: formatValue((documents as StudentDocuments).collegeAddress) },
              { label: 'ID Card Number', value: formatValue((documents as StudentDocuments).collegeIdNumber) },
              {
                label: 'ID Card Expiry',
                value: (documents as StudentDocuments).collegeIdExpiry.trim()
                  ? formatValue((documents as StudentDocuments).collegeIdExpiry)
                  : 'Not applicable',
              },
              { label: 'ID Card Photo', value: renderPhotoStatus((documents as StudentDocuments).collegeIdPhoto) },
            ]}
          />
        ) : null}

        {userType === 'general' && documents ? (
          <ReviewSection
            title="Citizenship information"
            onEdit={() => router.push('/register/documents')}
            rows={[
              { label: 'Certificate Number', value: formatValue((documents as GeneralDocuments).citizenshipNumber) },
              { label: 'Front Photo', value: renderPhotoStatus((documents as GeneralDocuments).citizenshipFrontPhoto) },
              { label: 'Back Photo', value: renderPhotoStatus((documents as GeneralDocuments).citizenshipBackPhoto) },
            ]}
          />
        ) : null}

        {userType === 'senior' && documents ? (
          <ReviewSection
            title="Senior citizen card"
            onEdit={() => router.push('/register/documents')}
            rows={[
              { label: 'Card Number', value: formatValue((documents as SeniorDocuments).seniorCardNumber) },
              { label: 'Front Photo', value: renderPhotoStatus((documents as SeniorDocuments).seniorCardFrontPhoto) },
              { label: 'Back Photo', value: renderPhotoStatus((documents as SeniorDocuments).seniorCardBackPhoto) },
            ]}
          />
        ) : null}

        <View style={styles.footer}>
          {submitError ? (
            <StatusBanner
              tone="error"
              message={
                submitFieldErrors.length > 0
                  ? `${submitError}\n${submitFieldErrors.join('\n')}`
                  : submitError
              }
            />
          ) : null}
          {cooldown > 0 ? (
            <AppText style={[styles.submitCooldown, { color: theme.textSecondary }]}>
              You can try again in {cooldown}s
            </AppText>
          ) : null}
          <PrimaryButton
            label={isSubmitting ? 'Creating account…' : 'Create Account & Verify'}
            loading={isSubmitting}
            onPress={handleSubmit}
            disabled={isSubmitting || cooldown > 0}
          />
        </View>
      </ScrollView>
    </View>
  );
}

type ReviewRow = { label: string; value: string };

function ReviewSection({
  title,
  rows,
  onEdit,
}: {
  title: string;
  rows: ReviewRow[];
  onEdit: () => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.surfacePrimary,
          borderColor: theme.border,
        },
      ]}
    >
      <View style={[styles.cardHeader, { borderBottomColor: theme.border }]}>
        <AppText style={[styles.cardTitle, { color: theme.text }]}>{title}</AppText>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onEdit}>
          <AppText style={[styles.editButton, { color: theme.actionPrimary }]}>Edit</AppText>
        </Pressable>
      </View>
      <View style={styles.rows}>
        {rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <AppText style={[styles.rowLabel, { color: theme.textMuted }]}>{row.label}</AppText>
            <AppText style={[styles.rowValue, { color: theme.text }]}>{row.value}</AppText>
          </View>
        ))}
      </View>
    </View>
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
    gap: 18,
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
  card: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 10,
  },
  cardTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  editButton: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  rows: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  rowLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    flex: 1,
  },
  rowValue: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'right',
    flex: 1.2,
  },
  footer: {
    gap: 12,
    marginTop: 4,
  },
  submitCooldown: {
    fontSize: 12,
    textAlign: 'center',
  },
});
