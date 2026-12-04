import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { createIdempotencyKey } from '@/features/auth/services/apiClient';
import {
  getPayment,
  getPaymentGateways,
  topUp,
  verifyPayment,
  type PaymentGateway,
  type WalletSummary,
} from '@/features/passenger/services/passengerApi';
import {
  isFailedPaymentStatus,
  isSuccessfulPaymentStatus,
} from '@/features/passenger/services/paymentStatus';
import { useTheme } from '@/hooks/use-theme';

type PendingPayment = { reference: string; amount: number };

type AddMoneyModalProps = {
  visible: boolean;
  wallet: WalletSummary | null;
  onClose: () => void;
  onPaymentVerified?: () => Promise<void>;
};

const PRESET_AMOUNTS = [100, 200, 500, 1000, 2000];

function parseAmountMinor(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;

  const [whole, fraction = ''] = normalized.split('.');
  const amountMinor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(amountMinor) && amountMinor > 0 ? amountMinor : null;
}

export function AddMoneyModal({
  visible,
  wallet,
  onClose,
  onPaymentVerified,
}: AddMoneyModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const theme = useTheme();
  const colors = theme.tokens;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [amountInput, setAmountInput] = useState('500');
  const [gateways, setGateways] = useState<PaymentGateway[]>([]);
  const [selectedGateway, setSelectedGateway] = useState('');
  const [gatewayLoading, setGatewayLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [topUpSuccess, setTopUpSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paymentStatusMessage, setPaymentStatusMessage] = useState<string | null>(null);
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(null);
  const paymentCheckInProgress = useRef(false);
  const topUpInProgress = useRef(false);
  const topUpRequest = useRef<{ fingerprint: string; key: string } | null>(null);
  const previousAppState = useRef(AppState.currentState);
  const gatewaysLoaded = useRef(false);

  useEffect(() => {
    if (!visible || gatewaysLoaded.current) return undefined;

    let active = true;

    void getPaymentGateways()
      .then((result) => {
        if (!active) return;
        if (!result.ok || !result.data) {
          setErrorMessage(result.message || 'Unable to load payment gateways.');
          setGateways([]);
          setSelectedGateway('');
          return;
        }

        const availableGateways = result.data.gateways || [];
        gatewaysLoaded.current = true;
        setGateways(availableGateways);
        setSelectedGateway((current) =>
          availableGateways.some((gateway) => gateway.slug === current)
            ? current
            : (availableGateways[0]?.slug ?? ''),
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        setGateways([]);
        setSelectedGateway('');
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to load payment gateways.',
        );
      })
      .finally(() => {
        if (active) setGatewayLoading(false);
      });

    return () => {
      active = false;
    };
  }, [visible]);

  const handleClose = () => {
    Keyboard.dismiss();
    setErrorMessage(null);
    setTopUpSuccess(null);
    onClose();
  };

  const checkPaymentStatus = useCallback(
    async (payment: PendingPayment) => {
      if (paymentCheckInProgress.current) return;
      paymentCheckInProgress.current = true;
      setIsProcessing(true);
      setErrorMessage(null);
      setPaymentStatusMessage('Verifying payment with the server...');

      try {
        const verification = await verifyPayment(payment.reference);
        if (!verification.ok || !verification.data?.payment) {
          setPaymentStatusMessage(null);
          setErrorMessage(verification.message || 'Unable to verify this payment.');
          return;
        }

        for (let attempt = 0; attempt < 5; attempt += 1) {
          const paymentResult = await getPayment(payment.reference);
          if (!paymentResult.ok || !paymentResult.data?.payment) {
            setPaymentStatusMessage(null);
            setErrorMessage(paymentResult.message || 'Unable to retrieve payment status.');
            return;
          }

          const status = paymentResult.data.payment.status;
          if (isSuccessfulPaymentStatus(status)) {
            setPendingPayment(null);
            setPaymentStatusMessage(null);
            setTopUpSuccess(`Rs. ${payment.amount.toFixed(2)} has been credited to your wallet.`);
            await onPaymentVerified?.();
            return;
          }
          if (isFailedPaymentStatus(status)) {
            setPaymentStatusMessage(null);
            setErrorMessage(`Payment ${status.toLowerCase()}. Reference: ${payment.reference}`);
            return;
          }

          if (attempt < 4) {
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
        }

        setPaymentStatusMessage(
          `Payment is still pending. Reference: ${payment.reference}. Check again after completing checkout.`,
        );
      } catch {
        setPaymentStatusMessage(null);
        setErrorMessage('Unable to verify payment status. Please try again.');
      } finally {
        paymentCheckInProgress.current = false;
        setIsProcessing(false);
      }
    },
    [onPaymentVerified],
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const returnedToApp =
        /inactive|background/.test(previousAppState.current ?? '') && nextState === 'active';
      previousAppState.current = nextState;
      if (returnedToApp && pendingPayment) {
        void checkPaymentStatus(pendingPayment);
      }
    });
    return () => subscription.remove();
  }, [checkPaymentStatus, pendingPayment]);

  const handleTopUpSubmit = async () => {
    Keyboard.dismiss();
    if (topUpInProgress.current || isProcessing) return;
    topUpInProgress.current = true;

    const amountMinor = parseAmountMinor(amountInput);
    if (amountMinor === null) {
      setErrorMessage('Enter a valid amount with no more than two decimal places.');
      topUpInProgress.current = false;
      return;
    }
    const gateway = gateways.find((item) => item.slug === selectedGateway);
    if (!gateway || gateway.slug !== 'esewa') {
      setErrorMessage('eSewa wallet top-up is not currently available. Please try again later.');
      topUpInProgress.current = false;
      return;
    }
    if (
      (gateway.min_amount_minor !== undefined && amountMinor < gateway.min_amount_minor) ||
      (gateway.max_amount_minor !== undefined && amountMinor > gateway.max_amount_minor)
    ) {
      setErrorMessage('The entered amount is outside the eSewa top-up limits.');
      topUpInProgress.current = false;
      return;
    }

    setErrorMessage(null);
    setIsProcessing(true);

    try {
      const fingerprint = `${amountMinor}:${selectedGateway}`;
      if (!topUpRequest.current || topUpRequest.current.fingerprint !== fingerprint) {
        topUpRequest.current = { fingerprint, key: createIdempotencyKey() };
      }
      const topUpRes = await topUp(amountMinor, selectedGateway, topUpRequest.current.key);

      if (!topUpRes.ok || !topUpRes.data) {
        if (topUpRes.status >= 400 && topUpRes.status < 500 && topUpRes.status !== 429) {
          topUpRequest.current = null;
        }
        setErrorMessage(topUpRes.message || 'Unable to initiate top up.');
        return;
      }

      topUpRequest.current = null;
      const payment = topUpRes.data.payment;
      const pending = { reference: payment.reference, amount: amountMinor / 100 };
      setPendingPayment(pending);
      setTopUpSuccess(null);

      const redirectUrl = topUpRes.data.checkout?.checkout?.url;
      if (!redirectUrl) {
        setErrorMessage(
          'eSewa checkout was created without a payment URL. Verify the payment status to continue.',
        );
        setPaymentStatusMessage(null);
        return;
      }
      try {
        await Linking.openURL(redirectUrl);
      } catch {
        setErrorMessage(
          'Could not open the eSewa checkout. You can retry checkout or check the payment status.',
        );
      }
      setPaymentStatusMessage('Complete payment in eSewa, then return here to verify it.');
    } catch {
      setErrorMessage('Network error while processing payment.');
    } finally {
      topUpInProgress.current = false;
      setIsProcessing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Close add money modal"
        >
          <View style={styles.modalBackdrop} />
        </Pressable>

        <View
          style={[
            styles.modalContent,
            {
              maxHeight: windowHeight * 0.9,
              paddingBottom: Math.max(insets.bottom, Spacing.four) + 4,
            },
          ]}
        >
          <View style={styles.modalHandle} />
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleGroup}>
              <AppText style={styles.modalTitle}>Add Money to Wallet</AppText>
              {wallet?.balance_formatted ? (
                <AppText style={styles.walletBalanceSub}>
                  Current balance: {wallet.balance_formatted}
                </AppText>
              ) : null}
            </View>
            <Pressable onPress={handleClose} hitSlop={8}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                size={20}
                tintColor={colors.textSecondary}
              />
            </Pressable>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            {pendingPayment ? (
              <View style={styles.paymentPendingBox}>
                <ActivityIndicator size="large" color={colors.actionPrimary} />
                <AppText style={styles.paymentPendingText}>
                  {paymentStatusMessage || 'Awaiting payment confirmation...'}
                </AppText>
                <AppText style={styles.paymentReference}>
                  Reference: {pendingPayment.reference}
                </AppText>
                <PrimaryButton
                  title={isProcessing ? 'Verifying...' : 'Check Payment Status'}
                  onPress={() => void checkPaymentStatus(pendingPayment)}
                  disabled={isProcessing}
                  style={styles.modalDoneButton}
                />
                <Pressable
                  onPress={() => {
                    setPendingPayment(null);
                    setPaymentStatusMessage(null);
                  }}
                  accessibilityRole="button"
                >
                  <AppText style={styles.closePendingText}>Cancel check</AppText>
                </Pressable>
              </View>
            ) : topUpSuccess ? (
              <View style={styles.modalSuccessBox}>
                <SymbolView
                  name={{
                    ios: 'checkmark.circle.fill',
                    android: 'check_circle',
                    web: 'check_circle',
                  }}
                  size={52}
                  tintColor={colors.actionPrimary}
                />
                <AppText style={styles.modalSuccessText}>{topUpSuccess}</AppText>
                <PrimaryButton
                  title="Done"
                  onPress={() => {
                    setTopUpSuccess(null);
                    handleClose();
                  }}
                  style={styles.modalDoneButton}
                />
              </View>
            ) : (
              <View style={styles.modalForm}>
                <AppText style={styles.inputLabel}>Amount (NPR)</AppText>
                <View style={styles.amountInputWrap}>
                  <AppText style={styles.currencyPrefix}>Rs.</AppText>
                  <AppTextInput
                    style={styles.amountInput}
                    keyboardType="decimal-pad"
                    autoFocus
                    value={amountInput}
                    onChangeText={setAmountInput}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                <View style={styles.presetsRow}>
                  {PRESET_AMOUNTS.map((amount) => {
                    const selected = amountInput === amount.toString();
                    return (
                      <Pressable
                        key={amount}
                        onPress={() => setAmountInput(amount.toString())}
                        style={[styles.presetChip, selected && styles.presetChipActive]}
                      >
                        <AppText
                          style={[
                            styles.presetChipText,
                            selected && styles.presetChipTextActive,
                          ]}
                        >
                          +Rs. {amount}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <AppText style={[styles.inputLabel, styles.gatewayHeading]}>
                  Payment gateway
                </AppText>
                <View style={styles.gatewaysList}>
                  {gatewayLoading ? (
                    <ActivityIndicator size="small" color={colors.actionPrimary} />
                  ) : gateways.length > 0 ? (
                    gateways.map((gateway) => {
                      const active = selectedGateway === gateway.slug;
                      return (
                        <Pressable
                          key={gateway.slug}
                          onPress={() => setSelectedGateway(gateway.slug)}
                          style={[styles.gatewayItem, active && styles.gatewayItemActive]}
                        >
                          <View style={styles.gatewayInfo}>
                            <AppText style={styles.gatewayName}>{gateway.name}</AppText>
                            {gateway.currency ? (
                              <AppText style={styles.gatewayBadge}>{gateway.currency}</AppText>
                            ) : null}
                          </View>
                          <SymbolView
                            name={{
                              ios: active ? 'checkmark.circle.fill' : 'circle',
                              android: active ? 'check_circle' : 'radio_button_unchecked',
                              web: active ? 'check_circle' : 'radio_button_unchecked',
                            }}
                            size={18}
                            tintColor={active ? colors.actionPrimary : colors.textMuted}
                          />
                        </Pressable>
                      );
                    })
                  ) : (
                    <AppText style={styles.gatewayNotice}>
                      No online payment gateways are currently configured on this server.
                    </AppText>
                  )}
                </View>

                {errorMessage ? (
                  <View style={styles.bannerWrap}>
                    <StatusBanner tone="error" message={errorMessage} />
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>

          {!pendingPayment && !topUpSuccess ? (
            <PrimaryButton
              title={isProcessing ? 'Processing...' : 'Continue to eSewa'}
              onPress={handleTopUpSubmit}
              loading={isProcessing}
              disabled={isProcessing || gatewayLoading || gateways.length === 0}
              style={styles.modalSubmitButton}
            />
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function createStyles(colors: ReturnType<typeof useTheme>['tokens']) {
  return StyleSheet.create({
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    modalContent: {
      flexShrink: 1,
      backgroundColor: colors.surfacePrimary,
      borderTopLeftRadius: Radius.sheet,
      borderTopRightRadius: Radius.sheet,
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
    },
    modalHandle: {
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      marginBottom: Spacing.three,
    },
    modalScroll: {
      flexShrink: 1,
    },
    modalScrollContent: {
      paddingBottom: Spacing.one,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: Spacing.three,
    },
    modalTitleGroup: {
      flex: 1,
      gap: 2,
    },
    modalTitle: {
      fontSize: 18,
      fontFamily: FontFamilies.bold,
      color: colors.textPrimary,
    },
    walletBalanceSub: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: colors.textSecondary,
    },
    modalForm: {
      gap: Spacing.two + 2,
    },
    inputLabel: {
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
      color: colors.textPrimary,
    },
    gatewayHeading: {
      marginTop: Spacing.two,
    },
    amountInputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceSecondary,
      borderRadius: Radius.medium,
      paddingHorizontal: Spacing.four,
      height: 56,
      gap: Spacing.two,
      borderWidth: 1,
      borderColor: colors.border,
    },
    currencyPrefix: {
      fontSize: 18,
      fontFamily: FontFamilies.bold,
      color: colors.textSecondary,
    },
    amountInput: {
      flex: 1,
      fontSize: 22,
      fontFamily: FontFamilies.bold,
      fontVariant: ['tabular-nums'],
      color: colors.textPrimary,
    },
    presetsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.two,
      marginTop: Spacing.one,
    },
    presetChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: Radius.pill,
      backgroundColor: colors.surfaceSecondary,
      borderWidth: 1,
      borderColor: colors.border,
    },
    presetChipActive: {
      backgroundColor: colors.brandTint,
      borderColor: colors.actionPrimary,
    },
    presetChipText: {
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      color: colors.textSecondary,
    },
    presetChipTextActive: {
      color: colors.actionPrimary,
      fontFamily: FontFamilies.semiBold,
    },
    gatewaysList: {
      gap: Spacing.two,
    },
    gatewayNotice: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      lineHeight: 18,
      color: colors.textSecondary,
    },
    gatewayItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.three + 2,
      paddingVertical: Spacing.three,
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceSecondary,
    },
    gatewayItemActive: {
      borderColor: colors.actionPrimary,
      backgroundColor: colors.brandTint,
    },
    gatewayInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    gatewayName: {
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
      color: colors.textPrimary,
    },
    gatewayBadge: {
      fontSize: 11,
      color: colors.actionPrimary,
      backgroundColor: colors.surfacePrimary,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: Radius.xs,
      fontFamily: FontFamilies.bold,
    },
    bannerWrap: {
      marginTop: Spacing.one,
    },
    modalSubmitButton: {
      marginTop: Spacing.four,
    },
    modalSuccessBox: {
      paddingVertical: Spacing.five,
      alignItems: 'center',
      gap: Spacing.three,
    },
    modalSuccessText: {
      fontSize: 15,
      fontFamily: FontFamilies.semiBold,
      color: colors.textPrimary,
      textAlign: 'center',
      lineHeight: 22,
    },
    modalDoneButton: {
      width: '100%',
      marginTop: Spacing.two,
    },
    paymentPendingBox: {
      paddingVertical: Spacing.five,
      alignItems: 'center',
      gap: Spacing.three,
    },
    paymentPendingText: {
      fontSize: 15,
      fontFamily: FontFamilies.semiBold,
      color: colors.textPrimary,
      textAlign: 'center',
      lineHeight: 22,
    },
    paymentReference: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: colors.textMuted,
    },
    closePendingText: {
      paddingVertical: Spacing.two,
      color: colors.textSecondary,
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
    },
  });
}
