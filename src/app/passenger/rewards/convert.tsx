import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { RewardsSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { createIdempotencyKey } from '@/features/auth/services/apiClient';
import {
  convertRewardPoints,
  getRewardsDashboard,
  type RewardConversionReceipt,
  type RewardsDashboard,
} from '@/features/passenger/services/passengerApi';
import { useTheme } from '@/hooks/use-theme';

function formatMinor(minor: bigint): string {
  const whole = (minor / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const paisa = (minor % 100n).toString().padStart(2, '0');
  return `Rs. ${whole}.${paisa}`;
}

function roundedWalletMinor(points: number, pointsPerNpr: number): bigint {
  const numerator = BigInt(points) * 100n;
  const denominator = BigInt(pointsPerNpr);
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  return quotient + (remainder * 2n >= denominator ? 1n : 0n);
}

export default function ConvertRewardsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [dashboard, setDashboard] = useState<RewardsDashboard | null>(null);
  const [pointsInput, setPointsInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [receipt, setReceipt] = useState<RewardConversionReceipt | null>(null);
  const idempotencyKey = useRef<string | null>(null);

  const loadBalance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getRewardsDashboard();
      if (result.ok) setDashboard(result.data);
      else setError(result.message || 'Unable to load your reward balance.');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load your reward balance.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadBalance();
    }, [loadBalance]),
  );

  const parsedPoints = /^\d+$/.test(pointsInput) ? Number(pointsInput) : 0;
  const pointAmountIsSafe = Number.isSafeInteger(parsedPoints);
  const maximum = dashboard?.maximum_conversion_points ?? 0;
  const isValid = Boolean(
    dashboard &&
      pointAmountIsSafe &&
      parsedPoints >= dashboard.minimum_conversion_points &&
      parsedPoints <= dashboard.available_points &&
      (maximum === 0 || parsedPoints <= maximum) &&
      dashboard.rewards_enabled,
  );

  const walletCredit = useMemo(() => {
    if (!isValid || !dashboard) return null;
    return roundedWalletMinor(parsedPoints, dashboard.points_per_npr);
  }, [dashboard, isValid, parsedPoints]);

  const remainingPoints = dashboard ? Math.max(0, dashboard.available_points - parsedPoints) : 0;
  const conversionOptions = [50, 100, 500, 1000].filter(
    (option) =>
      dashboard &&
      option >= dashboard.minimum_conversion_points &&
      option <= dashboard.available_points &&
      (maximum === 0 || option <= maximum),
  );

  const handlePointsChange = (value: string) => {
    if (!/^\d*$/.test(value)) return;
    setPointsInput(value);
    idempotencyKey.current = null;
    setError(null);
  };

  const confirmConversion = async () => {
    if (!isValid || !dashboard) return;
    Keyboard.dismiss();
    setSubmitting(true);
    setError(null);
    idempotencyKey.current ??= createIdempotencyKey();

    try {
      const result = await convertRewardPoints(parsedPoints, idempotencyKey.current);
      if (!result.ok) {
        setError(result.message || 'Your conversion could not be completed.');
        if (result.status > 0 && result.status < 500) idempotencyKey.current = null;
        return;
      }
      setReceipt(result.data.conversion);
      setConfirmVisible(false);
      idempotencyKey.current = null;
      await loadBalance();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Your conversion could not be completed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="Convert to Wallet"
        subtitle="Gantbya Pay rewards"
        backButton={{ accessibilityLabel: 'Back to rewards', fallbackHref: '/passenger/rewards' }}
      />

      {loading && !dashboard ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
          <RewardsSkeleton />
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          {error ? <StatusBanner tone="error" message={error} /> : null}

          <View
            style={[
              styles.infoCard,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <AppText style={[styles.label, { color: theme.textSecondary }]}>
              Available points
            </AppText>
            <AppText style={[styles.available, { color: theme.text }]}>
              {(dashboard?.available_points ?? 0).toLocaleString()}
            </AppText>
            <AppText style={[styles.meta, { color: theme.textSecondary }]}>
              Rate: {dashboard?.points_per_npr ?? 100} points = NPR 1.00
            </AppText>
            <AppText style={[styles.meta, { color: theme.textMuted }]}>
              Minimum: {(dashboard?.minimum_conversion_points ?? 1).toLocaleString()} points
              {maximum > 0 ? ` · Maximum: ${maximum.toLocaleString()}` : ''}
            </AppText>
          </View>

          <View
            style={[
              styles.inputCard,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <AppText style={[styles.label, { color: theme.text }]}>Points to convert</AppText>
            <AppTextInput
              accessibilityLabel="Points to convert"
              value={pointsInput}
              onChangeText={handlePointsChange}
              keyboardType="number-pad"
              placeholder="Enter points"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceSecondary,
                },
              ]}
              maxLength={16}
            />
            {conversionOptions.length > 0 ? (
              <View style={styles.options}>
                {conversionOptions.map((option) => {
                  const selected = pointsInput === String(option);
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      onPress={() => handlePointsChange(String(option))}
                      style={[
                        styles.option,
                        {
                          borderColor: selected ? theme.actionPrimary : theme.border,
                          backgroundColor: selected ? theme.brandSoft : theme.surfaceSecondary,
                        },
                      ]}
                    >
                      <AppText
                        style={[
                          styles.optionText,
                          { color: selected ? theme.brandText : theme.text },
                        ]}
                      >
                        {option.toLocaleString()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View
            style={[
              styles.previewCard,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <View style={styles.previewRow}>
              <AppText style={[styles.meta, { color: theme.textSecondary }]}>Wallet credit</AppText>
              <AppText style={[styles.previewValue, { color: theme.success }]}>
                {walletCredit === null ? '—' : formatMinor(walletCredit)}
              </AppText>
            </View>
            <View style={styles.previewRow}>
              <AppText style={[styles.meta, { color: theme.textSecondary }]}>
                Remaining points
              </AppText>
              <AppText style={[styles.previewValue, { color: theme.text }]}>
                {isValid ? remainingPoints.toLocaleString() : '—'}
              </AppText>
            </View>
          </View>

          <PrimaryButton
            label="Review Conversion"
            disabled={!isValid || submitting}
            onPress={() => setConfirmVisible(true)}
          />
        </ScrollView>
      )}

      <Modal
        visible={confirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfacePrimary }]}>
            <AppText style={[styles.modalTitle, { color: theme.text }]}>
              Confirm conversion
            </AppText>
            <AppText style={[styles.modalBody, { color: theme.textSecondary }]}>
              Convert {parsedPoints.toLocaleString()} points at {dashboard?.points_per_npr} points per
              NPR 1 and credit {walletCredit === null ? '—' : formatMinor(walletCredit)} to your
              Gantbya Pay wallet?
            </AppText>
            <AppText style={[styles.meta, { color: theme.textMuted }]}>
              Points remaining: {remainingPoints.toLocaleString()}
            </AppText>
            <PrimaryButton
              label={submitting ? 'Converting…' : 'Confirm Conversion'}
              loading={submitting}
              disabled={submitting}
              onPress={() => void confirmConversion()}
            />
            <PrimaryButton
              label="Cancel"
              variant="ghost"
              disabled={submitting}
              onPress={() => setConfirmVisible(false)}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={receipt !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setReceipt(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfacePrimary }]}>
            <View style={[styles.successIcon, { backgroundColor: theme.actionPrimary }]}>
              <SymbolView
                name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                size={IconSizes.large}
                tintColor="#FFFFFF"
              />
            </View>
            <AppText style={[styles.modalTitle, { color: theme.text, textAlign: 'center' }]}>
              Conversion successful
            </AppText>
            <AppText style={[styles.modalBody, { color: theme.textSecondary, textAlign: 'center' }]}>
              {receipt?.points_converted.toLocaleString()} points converted into{' '}
              {receipt?.wallet_credit_formatted}.
            </AppText>
            <View style={[styles.receiptBox, { backgroundColor: theme.surfaceSecondary }]}>
              <AppText style={[styles.meta, { color: theme.textSecondary }]}>
                Remaining points
              </AppText>
              <AppText style={[styles.receiptAmount, { color: theme.text }]}>
                {receipt?.points_balance_after.toLocaleString()}
              </AppText>
              <AppText style={[styles.meta, { color: theme.textSecondary }]}>Wallet balance</AppText>
              <AppText style={[styles.receiptAmount, { color: theme.text }]}>
                {receipt ? formatMinor(BigInt(receipt.wallet_balance_after_minor)) : '—'}
              </AppText>
              <AppText style={[styles.refText, { color: theme.textMuted }]}>
                Ref: {receipt?.conversion_reference}
              </AppText>
            </View>
            <PrimaryButton
              label="Done"
              onPress={() => {
                setReceipt(null);
                router.replace('/passenger/rewards');
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 16 },
  infoCard: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 6,
  },
  label: { fontFamily: FontFamilies.medium, fontSize: 13 },
  available: {
    fontFamily: FontFamilies.bold,
    fontSize: 32,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13 },
  inputCard: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    height: TouchTargets.input,
    fontSize: 17,
    fontFamily: FontFamilies.semiBold,
    fontVariant: ['tabular-nums'],
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  optionText: { fontFamily: FontFamilies.medium, fontSize: 13, fontVariant: ['tabular-nums'] },
  previewCard: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 10,
  },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewValue: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    fontVariant: ['tabular-nums'],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { borderRadius: Radius.large, padding: 20, gap: 14 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
  modalBody: { fontFamily: FontFamilies.regular, fontSize: 14, lineHeight: 20 },
  successIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  receiptBox: {
    borderRadius: Radius.medium,
    padding: 14,
    alignItems: 'center',
    gap: 4,
  },
  receiptAmount: {
    fontFamily: FontFamilies.bold,
    fontSize: 19,
    fontVariant: ['tabular-nums'],
    marginBottom: 4,
  },
  refText: { fontFamily: FontFamilies.regular, fontSize: 11 },
});
