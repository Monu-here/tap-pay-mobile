import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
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
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { createIdempotencyKey } from '@/features/auth/services/apiClient';
import { submitPassengerFeedback } from '@/features/passenger/services/passengerApi';
import { useTheme } from '@/hooks/use-theme';

const MAX_COMMENT_LENGTH = 1000;
const RATING_LABELS = ['Very Poor', 'Poor', 'Average', 'Good', 'Excellent'];

export default function PassengerFeedbackScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { travelUid, busNumber, routeName, fare, ticketNumber } =
    useLocalSearchParams<{
      travelUid: string;
      busNumber?: string;
      routeName?: string;
      fare?: string;
      ticketNumber?: string;
    }>();

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const submittingRef = useRef(false);
  const requestRef = useRef({ signature: '', key: createIdempotencyKey() });

  const continueToReceipt = () => {
    if (navigating || submitting) return;
    setNavigating(true);
    router.replace(`/travel/${travelUid}` as never);
  };

  const submit = async () => {
    if (!travelUid || rating < 1 || submittingRef.current || submitted || navigating) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    const normalizedComment = comment.trim();
    const signature = `${rating}\u0000${normalizedComment}`;
    if (requestRef.current.signature !== signature) {
      requestRef.current = { signature, key: createIdempotencyKey() };
    }

    try {
      const result = await submitPassengerFeedback(
        travelUid,
        rating,
        normalizedComment,
        requestRef.current.key,
      );
      if (!result.ok || !result.data) {
        setError(result.message || 'Feedback could not be submitted. You can retry or skip.');
        return;
      }
      setSubmitted(true);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Feedback could not be submitted. You can retry or skip.',
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + Spacing.four },
          ]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.successBadge, { backgroundColor: theme.actionPrimary }]}>
            <SymbolView
              name={{ ios: 'checkmark', android: 'check', web: 'check' }}
              size={IconSizes.medium}
              tintColor="#FFFFFF"
            />
          </View>
          <AppText style={[styles.eyebrow, { color: theme.actionPrimary }]}>
            PAYMENT COMPLETE
          </AppText>
          <AppText style={[styles.title, { color: theme.text }]}>
            {submitted ? 'Thank you for riding' : 'How was your ride?'}
          </AppText>
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
            Your feedback helps improve Gantbya Pay transit service.
          </AppText>

          {routeName || busNumber || fare || ticketNumber ? (
            <View
              style={[
                styles.tripSummary,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
              ]}
            >
              {routeName ? (
                <AppText style={[styles.tripRoute, { color: theme.text }]}>{routeName}</AppText>
              ) : null}
              <AppText style={[styles.tripDetails, { color: theme.textMuted }]}>
                {[busNumber ? `Bus ${busNumber}` : null, fare, ticketNumber]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
          ) : null}

          {submitted ? (
            <StatusBanner
              tone="success"
              title="Feedback submitted"
              message="Thank you for helping improve every journey."
            />
          ) : (
            <>
              <View
                style={[
                  styles.ratingCard,
                  { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                ]}
              >
                <AppText style={[styles.sectionTitle, { color: theme.text }]}>
                  Rate your experience
                </AppText>
                <View style={styles.starsRow}>
                  {RATING_LABELS.map((label, index) => {
                    const value = index + 1;
                    const selected = value <= rating;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityLabel={`${value} star${value === 1 ? '' : 's'}, ${label}`}
                        accessibilityState={{ selected: rating === value }}
                        onPress={() => {
                          setRating(value);
                          setError(null);
                        }}
                        style={styles.starButton}
                        hitSlop={4}
                      >
                        <SymbolView
                          name={{
                            ios: selected ? 'star.fill' : 'star',
                            android: selected ? 'star' : 'star_outline',
                            web: selected ? 'star' : 'star_outline',
                          }}
                          size={32}
                          tintColor={selected ? theme.actionPrimary : theme.textMuted}
                        />
                      </Pressable>
                    );
                  })}
                </View>
                <AppText style={[styles.ratingLabel, { color: theme.textSecondary }]}>
                  {rating > 0 ? RATING_LABELS[rating - 1] : 'Tap a star to rate'}
                </AppText>
              </View>

              <View style={styles.commentBlock}>
                <View style={styles.commentHeading}>
                  <AppText style={[styles.sectionTitle, { color: theme.text }]}>
                    Additional comments
                  </AppText>
                  <AppText style={[styles.optionalLabel, { color: theme.textMuted }]}>
                    Optional
                  </AppText>
                </View>
                <AppTextInput
                  accessibilityLabel="Optional travel feedback"
                  value={comment}
                  onChangeText={(value) => {
                    setComment(value.slice(0, MAX_COMMENT_LENGTH));
                    setError(null);
                  }}
                  placeholder="Share details about the ride…"
                  placeholderTextColor={theme.textMuted}
                  maxLength={MAX_COMMENT_LENGTH}
                  multiline
                  textAlignVertical="top"
                  style={[
                    styles.commentInput,
                    {
                      color: theme.text,
                      backgroundColor: theme.surfacePrimary,
                      borderColor: theme.border,
                    },
                  ]}
                />
                <AppText style={[styles.characterCount, { color: theme.textMuted }]}>
                  {comment.length}/{MAX_COMMENT_LENGTH}
                </AppText>
              </View>

              {error ? <StatusBanner tone="error" message={error} /> : null}
            </>
          )}

          <View style={styles.actions}>
            {!submitted ? (
              <>
                <PrimaryButton
                  label="Skip"
                  variant="secondary"
                  disabled={submitting || navigating}
                  onPress={continueToReceipt}
                  style={{ minWidth: 96 }}
                />
                <PrimaryButton
                  label="Submit Feedback"
                  loading={submitting}
                  disabled={rating === 0 || submitting || navigating}
                  onPress={() => void submit()}
                  style={{ flex: 1 }}
                />
              </>
            ) : (
              <PrimaryButton
                label="Continue to Receipt"
                onPress={continueToReceipt}
                style={{ flex: 1 }}
              />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  keyboardAvoiding: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 16,
  },
  successBadge: {
    width: 48,
    height: 48,
    alignSelf: 'center',
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    textAlign: 'center',
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 1,
  },
  title: {
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 24,
  },
  subtitle: {
    textAlign: 'center',
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  tripSummary: {
    alignItems: 'center',
    padding: 14,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  tripRoute: { fontFamily: FontFamilies.semiBold, fontSize: 14 },
  tripDetails: { fontFamily: FontFamilies.regular, fontSize: 12, textAlign: 'center' },
  ratingCard: {
    alignItems: 'center',
    padding: 18,
    gap: 8,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionTitle: { fontFamily: FontFamilies.semiBold, fontSize: 14 },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 4 },
  starButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ratingLabel: { minHeight: 18, fontFamily: FontFamilies.medium, fontSize: 13 },
  commentBlock: { gap: 6 },
  commentHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionalLabel: { fontFamily: FontFamilies.regular, fontSize: 12 },
  commentInput: {
    minHeight: 100,
    padding: 14,
    borderRadius: Radius.medium,
    borderWidth: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  characterCount: {
    alignSelf: 'flex-end',
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
