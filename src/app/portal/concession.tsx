import * as DocumentPicker from 'expo-document-picker';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { TransactionSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useKeyboardDismissOnBlur } from '@/hooks/use-keyboard-dismiss-on-blur';
import { useTheme } from '@/hooks/use-theme';
import {
  getConcessionApplications,
  getConcessionPolicies,
  getPassengerConcessions,
  submitConcessionApplication,
  type ConcessionApplication,
  type ConcessionSubmission,
} from '@/features/passenger/services/passengerApi';

type Category = ConcessionSubmission['category'];

function Field({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (val: string) => void;
  placeholder: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <AppText style={[styles.fieldLabel, { color: theme.text }]}>{label}</AppText>
      <AppTextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        style={[
          styles.input,
          {
            backgroundColor: theme.surfacePrimary,
            borderColor: theme.border,
            color: theme.text,
          },
        ]}
      />
    </View>
  );
}

export default function ConcessionScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  useKeyboardDismissOnBlur();

  const [applications, setApplications] = useState<ConcessionApplication[]>([]);
  const [concessions, setConcessions] = useState<Record<
    Category,
    {
      status: string;
      submitted_at: string | null;
      reviewed_at: string | null;
      expires_at: string | null;
      review_note: string | null;
      discount_percentage: string | null;
      policy_version: number | null;
    }
  > | null>(null);
  const [policyPercentages, setPolicyPercentages] = useState<Partial<Record<Category, string>>>({});
  const [category, setCategory] = useState<Category>('student');
  const [renewalApplicationId, setRenewalApplicationId] = useState<number | null>(null);
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [studentId, setStudentId] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [collegeAddress, setCollegeAddress] = useState('');
  const [institutionType, setInstitutionType] = useState('');
  const [courseGrade, setCourseGrade] = useState('');
  const [enrollmentDate, setEnrollmentDate] = useState('');
  const [graduationDate, setGraduationDate] = useState('');
  const [expiry, setExpiry] = useState('');
  const [citizenshipNumber, setCitizenshipNumber] = useState('');
  const [citizenshipDistrict, setCitizenshipDistrict] = useState('');
  const [seniorCard, setSeniorCard] = useState('');
  const [consent, setConsent] = useState(false);
  const [document, setDocument] = useState<{ uri: string; fileName?: string; mimeType?: string } | null>(null);
  const [supportingDocument, setSupportingDocument] = useState<{ uri: string; fileName?: string; mimeType?: string } | null>(null);
  const [seniorIdDocument, setSeniorIdDocument] = useState<{ uri: string; fileName?: string; mimeType?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await getConcessionApplications();
      if (!result.ok || !result.data) {
        setLoadError(result.message || 'Unable to load concession applications.');
      } else {
        setApplications(result.data.applications);
      }
      const [summaryResult, policyResult] = await Promise.all([
        getPassengerConcessions(),
        getConcessionPolicies(),
      ]);
      if (summaryResult.ok && summaryResult.data) {
        setConcessions(summaryResult.data.concessions);
      }
      if (policyResult.ok && policyResult.data) {
        setPolicyPercentages(
          Object.fromEntries(
            policyResult.data.policies.map((policy) => [policy.category, policy.discount_percentage]),
          ),
        );
      }
    } catch (requestError) {
      setLoadError(requestError instanceof Error ? requestError.message : 'Unable to load applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const chooseDocument = async (target: 'primary' | 'supporting' | 'seniorId' = 'primary') => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'application/pdf'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.uri) {
        setError('No supporting document was selected.');
        return;
      }
      const selected = {
        uri: asset.uri,
        fileName: asset.name ?? undefined,
        mimeType: asset.mimeType ?? undefined,
      };
      if (target === 'primary') setDocument(selected);
      else if (target === 'supporting') setSupportingDocument(selected);
      else setSeniorIdDocument(selected);
      setError(null);
    } catch (pickerError) {
      setError(pickerError instanceof Error ? pickerError.message : 'Unable to select a document.');
    }
  };

  const submit = async () => {
    Keyboard.dismiss();
    if (!document) {
      setError('Select a clear photo or PDF of your primary verification document.');
      return;
    }
    if (!fullName.trim() || !dateOfBirth.trim() || !consent) {
      setError('Enter your full name and date of birth, and confirm accuracy.');
      return;
    }
    if (
      category === 'student' &&
      (!studentId.trim() ||
        !collegeName.trim() ||
        !institutionType.trim() ||
        !courseGrade.trim() ||
        !enrollmentDate.trim() ||
        !graduationDate.trim())
    ) {
      setError('Complete all required student ID, institution, course, and date fields.');
      return;
    }
    if (category === 'senior_citizen' && (!citizenshipNumber.trim() || !citizenshipDistrict.trim())) {
      setError('Enter your citizenship number and issuing district.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const submission: ConcessionSubmission = {
        category,
        full_name: fullName.trim(),
        date_of_birth: dateOfBirth.trim(),
        document,
        consent,
        ...(category === 'student'
          ? {
              student_id_number: studentId.trim(),
              college_name: collegeName.trim(),
              institution_type: institutionType.trim(),
              course_grade: courseGrade.trim(),
              enrollment_date: enrollmentDate.trim(),
              expected_graduation_date: graduationDate.trim(),
              ...(collegeAddress.trim() ? { college_address: collegeAddress.trim() } : {}),
              ...(expiry.trim() ? { student_id_expiry_date: expiry.trim() } : {}),
            }
          : {
              citizenship_number: citizenshipNumber.trim(),
              citizenship_issuing_district: citizenshipDistrict.trim(),
              ...(seniorCard.trim() ? { senior_card_number: seniorCard.trim() } : {}),
              ...(seniorIdDocument ? { seniorCitizenIdDocument: seniorIdDocument } : {}),
            }),
        ...(supportingDocument ? { supportingDocument } : {}),
      };
      const result = await submitConcessionApplication(submission, renewalApplicationId ?? undefined);
      if (!result.ok || !result.data) {
        setError(result.message || 'Your application could not be submitted.');
        return;
      }
      setApplications((current) => [result.data.application, ...current]);
      setDocument(null);
      setSupportingDocument(null);
      setSeniorIdDocument(null);
      setConsent(false);
      setRenewalApplicationId(null);
      Alert.alert('Application submitted', 'Your concession request is awaiting document review.');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to submit application.');
    } finally {
      setSaving(false);
    }
  };

  const currentSummary = concessions?.[category];

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="Fare Concession"
        subtitle="Student & senior citizen support"
        backButton={{ fallbackHref: '/(tabs)/home' }}
      />

      <ScrollView
        style={styles.formScroll}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {/* Category Switcher */}
        <View
          style={[
            styles.segmentBar,
            { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
          ]}
        >
          {(
            [
              ['student', 'Student'],
              ['senior_citizen', 'Senior Citizen'],
            ] as const
          ).map(([value, label]) => {
            const active = category === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setCategory(value)}
                style={[
                  styles.segmentButton,
                  active && {
                    backgroundColor: theme.surfacePrimary,
                    borderColor: theme.border,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <AppText
                  style={[
                    styles.segmentText,
                    {
                      color: active ? theme.actionPrimary : theme.textSecondary,
                      fontFamily: active ? FontFamilies.semiBold : FontFamilies.medium,
                    },
                  ]}
                >
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {/* Policy & Current Status Summary */}
        <View
          style={[
            styles.statusPanel,
            { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
          ]}
        >
          <View style={styles.statusTop}>
            <View style={styles.statusCopy}>
              <AppText style={[styles.statusLabel, { color: theme.textMuted }]}>
                ACTIVE DISCOUNT POLICY
              </AppText>
              <AppText style={[styles.policyValue, { color: theme.text }]}>
                {policyPercentages[category]
                  ? `${policyPercentages[category]}% fare discount`
                  : 'Currently unavailable'}
              </AppText>
            </View>
            {currentSummary ? (
              <StatusBadge
                label={currentSummary.status.replaceAll('_', ' ').toUpperCase()}
                tone={
                  currentSummary.status === 'approved'
                    ? 'success'
                    : currentSummary.status === 'rejected'
                      ? 'danger'
                      : 'warning'
                }
              />
            ) : null}
          </View>

          {currentSummary ? (
            <View style={[styles.summaryMeta, { borderTopColor: theme.border }]}>
              {currentSummary.discount_percentage ? (
                <AppText style={[styles.metaText, { color: theme.success }]}>
                  Your approved rate: {currentSummary.discount_percentage}%
                </AppText>
              ) : null}
              {currentSummary.expires_at ? (
                <AppText style={[styles.metaText, { color: theme.textSecondary }]}>
                  Expires {new Date(currentSummary.expires_at).toLocaleDateString()}
                </AppText>
              ) : null}
              {currentSummary.review_note ? (
                <AppText style={[styles.metaText, { color: theme.text }]}>
                  Note: {currentSummary.review_note}
                </AppText>
              ) : null}
              {['approved', 'expired', 'rejected'].includes(currentSummary.status) ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const previous = applications.find((item) => item.category === category);
                    if (previous) setRenewalApplicationId(previous.id);
                  }}
                >
                  <AppText style={[styles.renewLink, { color: theme.actionPrimary }]}>
                    {renewalApplicationId ? 'Renewal mode selected' : 'Renew or re-verify'}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <AppText style={[styles.introNote, { color: theme.textSecondary }]}>
              Submit your eligibility details and documents below for administrator review.
            </AppText>
          )}
        </View>

        {/* Application Form */}
        <View style={styles.formSection}>
          <SectionHeader title="Applicant details" />
          <Field
            label="Full name (as shown on ID)"
            value={fullName}
            onChangeText={setFullName}
            placeholder="e.g. Aarav Sharma"
          />
          <Field
            label="Date of birth (YYYY-MM-DD)"
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
            placeholder="e.g. 2003-04-15"
          />

          {category === 'student' ? (
            <>
              <Field
                label="Student ID number"
                value={studentId}
                onChangeText={setStudentId}
                placeholder="Enter student ID"
              />
              <Field
                label="College or university name"
                value={collegeName}
                onChangeText={setCollegeName}
                placeholder="Institution name"
              />
              <Field
                label="Institution type"
                value={institutionType}
                onChangeText={setInstitutionType}
                placeholder="school, college, or university"
              />
              <Field
                label="Course or grade"
                value={courseGrade}
                onChangeText={setCourseGrade}
                placeholder="e.g. B.Sc. CSIT"
              />
              <Field
                label="College address (optional)"
                value={collegeAddress}
                onChangeText={setCollegeAddress}
                placeholder="City, Ward"
              />
              <Field
                label="Enrollment date (YYYY-MM-DD)"
                value={enrollmentDate}
                onChangeText={setEnrollmentDate}
                placeholder="e.g. 2023-09-01"
              />
              <Field
                label="Expected graduation date (YYYY-MM-DD)"
                value={graduationDate}
                onChangeText={setGraduationDate}
                placeholder="e.g. 2027-08-30"
              />
              <Field
                label="ID card expiry date (optional)"
                value={expiry}
                onChangeText={setExpiry}
                placeholder="YYYY-MM-DD"
              />
            </>
          ) : (
            <>
              <Field
                label="Citizenship number"
                value={citizenshipNumber}
                onChangeText={setCitizenshipNumber}
                placeholder="Enter citizenship number"
              />
              <Field
                label="Issuing district"
                value={citizenshipDistrict}
                onChangeText={setCitizenshipDistrict}
                placeholder="e.g. Kathmandu"
              />
              <Field
                label="Senior citizen ID number (optional)"
                value={seniorCard}
                onChangeText={setSeniorCard}
                placeholder="Card number if available"
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void chooseDocument('seniorId')}
                style={[
                  styles.pickRow,
                  { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                ]}
              >
                <SymbolView
                  name={{ ios: 'doc', android: 'description', web: 'description' }}
                  size={IconSizes.small}
                  tintColor={theme.actionPrimary}
                />
                <AppText style={[styles.pickText, { color: theme.text }]} numberOfLines={1}>
                  {seniorIdDocument?.fileName || 'Attach senior citizen ID (optional)'}
                </AppText>
              </Pressable>
            </>
          )}

          {/* Primary Document */}
          <View style={styles.field}>
            <AppText style={[styles.fieldLabel, { color: theme.text }]}>
              Primary verification document *
            </AppText>
            <AppText style={[styles.hint, { color: theme.textMuted }]}>
              JPG, PNG, or PDF up to 2 MB.
            </AppText>
            {document ? (
              <View style={styles.previewWrap}>
                {document.mimeType?.startsWith('image/') ? (
                  <Image
                    source={{ uri: document.uri }}
                    style={[styles.preview, { backgroundColor: theme.surfaceSecondary }]}
                  />
                ) : (
                  <AppText style={[styles.hint, { color: theme.text }]}>
                    {document.fileName || 'PDF document selected'}
                  </AppText>
                )}
                <Pressable accessibilityRole="button" onPress={() => setDocument(null)}>
                  <AppText style={[styles.removeText, { color: theme.danger }]}>
                    Remove document
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => void chooseDocument()}
                style={[
                  styles.pickBox,
                  { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                ]}
              >
                <SymbolView
                  name={{ ios: 'arrow.up.doc', android: 'upload_file', web: 'upload_file' }}
                  size={IconSizes.medium}
                  tintColor={theme.actionPrimary}
                />
                <AppText style={[styles.pickText, { color: theme.actionPrimary }]}>
                  Choose primary document
                </AppText>
              </Pressable>
            )}
          </View>

          {/* Optional Supporting Document */}
          <Pressable
            accessibilityRole="button"
            onPress={() => void chooseDocument('supporting')}
            style={[
              styles.pickRow,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <SymbolView
              name={{ ios: 'paperclip', android: 'attach_file', web: 'attach_file' }}
              size={IconSizes.small}
              tintColor={theme.textSecondary}
            />
            <AppText style={[styles.pickText, { color: theme.textSecondary }]} numberOfLines={1}>
              {supportingDocument?.fileName || 'Attach supporting document (optional)'}
            </AppText>
          </Pressable>

          {/* Accuracy Consent */}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            onPress={() => setConsent((checked) => !checked)}
            style={styles.consent}
          >
            <View
              style={[
                styles.checkbox,
                {
                  borderColor: consent ? theme.actionPrimary : theme.border,
                  backgroundColor: consent ? theme.actionPrimary : theme.surfacePrimary,
                },
              ]}
            >
              {consent ? (
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                  size={13}
                  tintColor="#FFFFFF"
                />
              ) : null}
            </View>
            <AppText style={[styles.consentText, { color: theme.textSecondary }]}>
              I confirm that the information and documents submitted are accurate.
            </AppText>
          </Pressable>

          {error ? <StatusBanner tone="error" message={error} /> : null}

          <PrimaryButton
            label={saving ? 'Submitting…' : 'Submit for Review'}
            loading={saving}
            onPress={() => void submit()}
            disabled={saving}
          />
        </View>

        {/* Application History */}
        <View style={styles.historySection}>
          <SectionHeader title="Submitted applications" />

          {!loading && loadError ? (
            <StatusBanner
              tone="error"
              message={loadError}
              actionLabel="Retry"
              onAction={() => void load()}
            />
          ) : null}

          {loading ? (
            <TransactionSkeleton count={2} />
          ) : applications.length === 0 ? (
            <AppText style={[styles.hint, { color: theme.textMuted }]}>
              You have not submitted any concession applications yet.
            </AppText>
          ) : (
            <View
              style={[
                styles.historyList,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
              ]}
            >
              {applications.map((application, idx) => (
                <View
                  key={application.id}
                  style={[
                    styles.historyRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                  ]}
                >
                  <View style={styles.historyTop}>
                    <AppText style={[styles.historyTitle, { color: theme.text }]}>
                      {application.category === 'student' ? 'Student' : 'Senior Citizen'}
                    </AppText>
                    <StatusBadge
                      label={application.status.replace('_', ' ').toUpperCase()}
                      tone={
                        application.status === 'approved'
                          ? 'success'
                          : application.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                      }
                    />
                  </View>
                  <AppText style={[styles.hint, { color: theme.textMuted }]}>
                    Submitted {new Date(application.submitted_at).toLocaleDateString()}
                  </AppText>
                  {application.review_note ? (
                    <AppText style={[styles.reviewNote, { color: theme.textSecondary }]}>
                      Review note: {application.review_note}
                    </AppText>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  formScroll: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 20,
  },
  segmentBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.small,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
  },
  statusPanel: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 10,
  },
  statusTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  statusCopy: {
    flex: 1,
    gap: 2,
  },
  statusLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  policyValue: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
  },
  introNote: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  summaryMeta: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 4,
  },
  metaText: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  renewLink: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    marginTop: 4,
  },
  formSection: {
    gap: 14,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    height: TouchTargets.input,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  hint: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
  },
  pickBox: {
    borderStyle: 'dashed',
    borderWidth: 1,
    borderRadius: Radius.medium,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 14,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    minHeight: 46,
  },
  pickText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    flex: 1,
  },
  previewWrap: {
    gap: 6,
  },
  preview: {
    height: 160,
    borderRadius: Radius.medium,
  },
  removeText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  consent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consentText: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  historySection: {
    gap: 10,
  },
  historyList: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  historyRow: {
    padding: 14,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  reviewNote: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 18,
  },
});
