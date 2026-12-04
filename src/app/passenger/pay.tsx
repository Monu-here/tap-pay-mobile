import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppBackButton } from '@/components/ui/app-back-button';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, Spacing, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import {
  getMpinStatus,
  payTransitFare,
  quoteTransitFare,
  type TransitFareQuote,
  type TransitFareTicket,
} from '@/features/passenger/services/passengerApi';
import { isConfirmedTransitFare } from '@/features/passenger/services/transitFeedback';
import { createIdempotencyKey } from '@/features/auth/services/apiClient';

export default function PassengerPayScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [torchOn, setTorchOn] = useState(false);
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [quote, setQuote] = useState<TransitFareQuote | null>(null);
  const [ticket, setTicket] = useState<TransitFareTicket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [mpinConfigured, setMpinConfigured] = useState<boolean | null>(null);
  const [mpinStatusError, setMpinStatusError] = useState<string | null>(null);
  const [mpinModalVisible, setMpinModalVisible] = useState(false);
  const [mpinInput, setMpinInput] = useState('');
  const [mpinError, setMpinError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);

  const lastScannedTimeRef = useRef<number>(0);
  const isScanningRef = useRef<boolean>(false);
  const feedbackNavigationHandledRef = useRef(false);

  const openFeedback = useCallback(() => {
    if (!ticket || feedbackNavigationHandledRef.current) return;
    feedbackNavigationHandledRef.current = true;
    router.replace({
      pathname: '/passenger/feedback/[travelUid]',
      params: {
        travelUid: ticket.travel_uid,
        busNumber: ticket.bus_number,
        routeName: ticket.route_name,
        fare: ticket.fare_formatted,
        ticketNumber: ticket.ticket_number,
      },
    } as never);
  }, [ticket]);

  useEffect(() => {
    if (!ticket) return;
    const timeout = setTimeout(openFeedback, 2500);
    return () => clearTimeout(timeout);
  }, [ticket, openFeedback]);

  const insufficientBalance =
    quote !== null && quote.wallet.balance_minor < quote.fare.amount_minor;

  const handleScan = useCallback(
    async (payload: string) => {
      const now = Date.now();
      if (now - lastScannedTimeRef.current < 2500) return;
      if (isScanningRef.current || loading || quote || ticket) return;

      lastScannedTimeRef.current = now;
      isScanningRef.current = true;
      setLoading(true);
      setError(null);
      setQrPayload(payload);

      try {
        const result = await quoteTransitFare(payload);
        if (result.ok && result.data) {
          setQuote(result.data);
          setIdempotencyKey(createIdempotencyKey());
          const mpinStatus = await getMpinStatus();
          if (mpinStatus.ok) {
            setMpinConfigured(mpinStatus.data.configured);
            setMpinStatusError(null);
          } else {
            setMpinConfigured(null);
            setMpinStatusError(mpinStatus.message || 'Could not check your MPIN status.');
          }
        } else {
          setError(
            result.message ||
              'Invalid or unrecognized transit QR. Scan an authorized Gantbya Pay driver QR code.',
          );
          setQrPayload(null);
        }
      } catch {
        setError('Network error while verifying trip QR. Check your connection and retry.');
        setQrPayload(null);
      } finally {
        setLoading(false);
        isScanningRef.current = false;
      }
    },
    [loading, quote, ticket],
  );

  const confirmPayment = async () => {
    if (!qrPayload || !idempotencyKey || paying) return;
    const status = await getMpinStatus();
    if (!status.ok) {
      setMpinStatusError(status.message || 'Could not check your MPIN status.');
      return;
    }
    setMpinConfigured(status.data.configured);
    setMpinStatusError(null);
    if (!status.data.configured) {
      router.push('/security/mpin' as never);
      return;
    }
    setMpinInput('');
    setMpinError(null);
    setMpinModalVisible(true);
  };

  const submitPayment = async () => {
    if (!qrPayload || !idempotencyKey || paying) return;
    if (!/^\d{4}$/.test(mpinInput)) {
      setMpinError('Enter your 4-digit MPIN to authorize this fare.');
      return;
    }
    setPaying(true);
    setMpinError(null);

    try {
      if (!quote?.driver.id) {
        setMpinError('The verified driver details are missing. Scan the driver QR again.');
        return;
      }
      const result = await payTransitFare(qrPayload, mpinInput, quote.driver.id, idempotencyKey);
      if (result.ok && isConfirmedTransitFare(result.data?.ticket)) {
        setTicket(result.data.ticket);
        setMpinModalVisible(false);
        setMpinInput('');
      } else {
        setMpinError(
          result.message ||
            'Payment could not be confirmed. Check your transaction history before retrying.',
        );
        setMpinInput('');
      }
    } catch {
      setMpinError(
        'Connection dropped during confirmation. Re-enter your MPIN to safely check or retry.',
      );
      setMpinInput('');
    } finally {
      setPaying(false);
    }
  };

  const reset = () => {
    feedbackNavigationHandledRef.current = false;
    lastScannedTimeRef.current = 0;
    isScanningRef.current = false;
    setQrPayload(null);
    setQuote(null);
    setTicket(null);
    setError(null);
    setIdempotencyKey(null);
    setMpinConfigured(null);
    setMpinStatusError(null);
    setMpinInput('');
    setMpinError(null);
    setMpinModalVisible(false);
  };

  const handleOpenSettings = () => {
    Linking.openSettings().catch(() => {
      Alert.alert(
        'Unable to open settings',
        'Open your device settings and allow camera access for Gantbya Pay.',
      );
    });
  };

  const isScannerActive = !ticket && !quote;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isScannerActive && permission?.granted ? 'light' : theme.isDark ? 'light' : 'dark'} />

      {isScannerActive && permission?.granted ? (
        /* Focused Camera Scanner Mode */
        <View style={styles.scannerRoot}>
          <View style={styles.cameraStage}>
            <CameraView
              style={StyleSheet.absoluteFill}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              enableTorch={torchOn}
              onBarcodeScanned={loading ? undefined : ({ data }) => void handleScan(data)}
            />

            {/* Top Bar Overlay */}
            <View style={[styles.cameraTopBar, { paddingTop: insets.top + 10 }]}>
              <AppBackButton tone="overlay" fallbackHref="/(tabs)/home" />
              <View style={styles.cameraHeaderCenter}>
                <AppText style={styles.cameraHeaderTitle}>Scan &amp; Pay</AppText>
                <AppText style={styles.cameraHeaderSub}>Align driver QR inside frame</AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
                onPress={() => setTorchOn((prev) => !prev)}
                style={[styles.torchButton, torchOn && styles.torchButtonActive]}
                hitSlop={8}
              >
                <SymbolView
                  name={{
                    ios: torchOn ? 'bolt.fill' : 'bolt.slash',
                    android: torchOn ? 'flash_on' : 'flash_off',
                    web: torchOn ? 'flash_on' : 'flash_off',
                  }}
                  size={IconSizes.medium}
                  tintColor={torchOn ? '#FBBF24' : '#FFFFFF'}
                />
              </Pressable>
            </View>

            {/* Viewfinder Mask & Green Reticle */}
            <View style={styles.viewfinderOverlay} pointerEvents="none">
              <View style={styles.maskTop} />
              <View style={styles.maskMiddleRow}>
                <View style={styles.maskSide} />
                <View style={styles.reticleFrame}>
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />

                  {loading ? (
                    <View style={styles.loadingContainer}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <AppText style={styles.loadingReticleText}>Verifying fare…</AppText>
                    </View>
                  ) : null}
                </View>
                <View style={styles.maskSide} />
              </View>
              <View style={styles.maskBottom}>
                {error ? (
                  <View style={styles.cameraErrorPill}>
                    <AppText style={styles.cameraErrorText}>{error}</AppText>
                    <Pressable onPress={reset} hitSlop={8}>
                      <AppText style={styles.cameraRetryText}>Try again</AppText>
                    </Pressable>
                  </View>
                ) : (
                  <AppText style={styles.cameraInstruction}>
                    Hold steady over the bus fare QR code
                  </AppText>
                )}
              </View>
            </View>
          </View>

          {/* Bottom Utility Strip */}
          <View
            style={[
              styles.cameraBottomSheet,
              {
                backgroundColor: theme.surfacePrimary,
                borderTopColor: theme.border,
                paddingBottom: Math.max(insets.bottom, 14),
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show my transit QR pass"
              onPress={() => router.push('/passenger/qr' as never)}
              style={({ pressed }) => [
                styles.bottomActionRow,
                { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
                pressed && styles.pressed,
              ]}
            >
              <SymbolView
                name={{ ios: 'qrcode', android: 'qr_code', web: 'qr_code' }}
                size={IconSizes.medium}
                tintColor={theme.actionPrimary}
              />
              <View style={styles.bottomActionCopy}>
                <AppText style={[styles.bottomActionTitle, { color: theme.text }]}>
                  Show My QR Pass
                </AppText>
                <AppText style={[styles.bottomActionSub, { color: theme.textSecondary }]}>
                  Let the driver scan your pass instead
                </AppText>
              </View>
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                size={IconSizes.xs}
                tintColor={theme.textMuted}
              />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/passenger/journey' as never)}
              style={styles.journeyLink}
            >
              <AppText style={[styles.journeyLinkText, { color: theme.actionPrimary }]}>
                Boarding a stop-based journey? Start here
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : (
        /* Permission / Fare Quote / Digital Ticket Modes */
        <>
          <AppScreenHeader
            title={ticket ? 'Payment Receipt' : quote ? 'Confirm Fare' : 'Scan & Pay'}
            subtitle={quote ? `Ref ${quote.trip_reference}` : undefined}
            backButton={{ fallbackHref: '/(tabs)/home' }}
          />

          <ScrollView
            contentContainerStyle={[
              styles.scrollBody,
              { paddingBottom: insets.bottom + Spacing.five },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          >
            {/* Camera Permission Request */}
            {isScannerActive && !permission?.granted ? (
              <View style={styles.permissionContainer}>
                <View
                  style={[
                    styles.permissionCard,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  <View style={[styles.permIconBox, { backgroundColor: theme.brandSoft }]}>
                    <SymbolView
                      name={{ ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' }}
                      size={IconSizes.xl}
                      tintColor={theme.actionPrimary}
                    />
                  </View>
                  <AppText style={[styles.permTitle, { color: theme.text }]}>
                    Camera access needed
                  </AppText>
                  <AppText style={[styles.permBody, { color: theme.textSecondary }]}>
                    Gantbya Pay uses your camera to scan the driver&apos;s QR code on public buses.
                  </AppText>
                  <PrimaryButton
                    label="Allow Camera Access"
                    onPress={requestPermission}
                    style={styles.fullWidth}
                  />
                  <PrimaryButton
                    label="Open Device Settings"
                    variant="outline"
                    onPress={handleOpenSettings}
                    style={styles.fullWidth}
                  />
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/passenger/qr' as never)}
                  style={[
                    styles.bottomActionRow,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  <SymbolView
                    name={{ ios: 'qrcode', android: 'qr_code', web: 'qr_code' }}
                    size={IconSizes.medium}
                    tintColor={theme.actionPrimary}
                  />
                  <View style={styles.bottomActionCopy}>
                    <AppText style={[styles.bottomActionTitle, { color: theme.text }]}>
                      Show My QR Pass
                    </AppText>
                    <AppText style={[styles.bottomActionSub, { color: theme.textSecondary }]}>
                      Present your transit pass to the driver
                    </AppText>
                  </View>
                  <SymbolView
                    name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                    size={IconSizes.xs}
                    tintColor={theme.textMuted}
                  />
                </Pressable>
              </View>
            ) : null}

            {/* Fare Quote Confirmation */}
            {quote && !ticket ? (
              <View style={styles.section}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.quoteTopRow}>
                    <StatusBadge label="VERIFIED TRIP" tone="success" />
                    <AppText style={[styles.refText, { color: theme.textMuted }]}>
                      {quote.trip_reference}
                    </AppText>
                  </View>

                  <View style={styles.routeBlock}>
                    <AppText style={[styles.quoteRouteName, { color: theme.text }]}>
                      {quote.route.name}
                    </AppText>
                    <AppText style={[styles.quoteCompanyBus, { color: theme.textSecondary }]}>
                      {quote.company.name ? `${quote.company.name} · ` : ''}
                      Bus {quote.bus.bus_number}
                    </AppText>
                    {quote.fare.boarding_stop_name ? (
                      <AppText style={[styles.stopText, { color: theme.textMuted }]}>
                        Boarding at {quote.fare.boarding_stop_name}
                      </AppText>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.driverRow,
                      { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
                    ]}
                  >
                    {quote.driver.photo_url ? (
                      <Image source={{ uri: quote.driver.photo_url }} style={styles.driverPhoto} />
                    ) : (
                      <View style={[styles.driverPhotoFallback, { backgroundColor: theme.brandSoft }]}>
                        <SymbolView
                          name={{ ios: 'person.fill', android: 'person', web: 'person' }}
                          size={IconSizes.medium}
                          tintColor={theme.actionPrimary}
                        />
                      </View>
                    )}
                    <View style={styles.driverCopy}>
                      <AppText style={[styles.driverLabel, { color: theme.textMuted }]}>
                        DRIVER
                      </AppText>
                      <AppText style={[styles.driverName, { color: theme.text }]}>
                        {quote.driver.name || 'Driver unavailable'}
                      </AppText>
                    </View>
                    {quote.driver.verified ? (
                      <SymbolView
                        name={{ ios: 'checkmark.seal.fill', android: 'verified', web: 'verified' }}
                        size={IconSizes.medium}
                        tintColor={theme.success}
                      />
                    ) : null}
                  </View>

                  <View style={[styles.divider, { backgroundColor: theme.border }]} />

                  <View style={styles.amountRows}>
                    <View style={styles.amountRow}>
                      <AppText style={[styles.amountLabel, { color: theme.textSecondary }]}>
                        Trip fare
                      </AppText>
                      <AppText style={[styles.fareAmount, { color: theme.text }]}>
                        NPR{' '}
                        {quote.fare.amount_formatted ||
                          `Rs. ${(quote.fare.amount_minor / 100).toFixed(2)}`}
                      </AppText>
                    </View>
                    <View style={styles.amountRow}>
                      <AppText style={[styles.amountLabel, { color: theme.textSecondary }]}>
                        Wallet balance
                      </AppText>
                      <AppText style={[styles.balanceAmount, { color: theme.textSecondary }]}>
                        NPR{' '}
                        {quote.wallet.balance_formatted ||
                          `Rs. ${(quote.wallet.balance_minor / 100).toFixed(2)}`}
                      </AppText>
                    </View>
                  </View>

                  {insufficientBalance ? (
                    <StatusBanner
                      tone="error"
                      message="Insufficient wallet balance. Top up your wallet to pay this fare."
                      actionLabel="Top Up"
                      onAction={() => router.push('/(tabs)/wallet' as never)}
                    />
                  ) : (
                    <AppText style={[styles.securityNotice, { color: theme.textMuted }]}>
                      Fare set by active transit rules. Authorize with your 4-digit MPIN.
                    </AppText>
                  )}
                </View>

                {mpinStatusError ? (
                  <StatusBanner
                    tone="warning"
                    message={mpinStatusError}
                    actionLabel="Retry"
                    onAction={() => void confirmPayment()}
                  />
                ) : null}

                <PrimaryButton
                  label={
                    insufficientBalance
                      ? 'Insufficient Balance'
                      : !quote.driver.verified
                        ? 'Driver Not Verified'
                        : mpinConfigured === null
                          ? 'Verify Security & Pay'
                          : mpinConfigured
                            ? 'Pay with MPIN'
                            : 'Set Up MPIN to Pay'
                  }
                  disabled={paying || insufficientBalance || !quote.driver.verified}
                  onPress={() => void confirmPayment()}
                />

                <PrimaryButton
                  label="Cancel"
                  variant="ghost"
                  disabled={paying}
                  onPress={reset}
                />
              </View>
            ) : null}

            {/* Digital Ticket Confirmation */}
            {ticket ? (
              <View style={styles.section}>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.successHeader}>
                    <View style={[styles.successIconCircle, { backgroundColor: theme.actionPrimary }]}>
                      <SymbolView
                        name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                        size={IconSizes.large}
                        tintColor="#FFFFFF"
                      />
                    </View>
                    <AppText style={[styles.successTitle, { color: theme.text }]}>
                      Payment Confirmed
                    </AppText>
                    <AppText style={[styles.ticketAmountHero, { color: theme.text }]}>
                      NPR{' '}
                      {ticket.fare_formatted || `Rs. ${(ticket.fare_minor / 100).toFixed(2)}`}
                    </AppText>
                  </View>

                  <View style={[styles.divider, { backgroundColor: theme.border }]} />

                  <View style={styles.ticketRows}>
                    <TicketRow label="Ticket No." value={ticket.ticket_number} emphasis />
                    <TicketRow
                      label="Route & Bus"
                      value={`${ticket.route_name} · Bus ${ticket.bus_number}`}
                    />
                    {ticket.driver_name ? (
                      <TicketRow label="Driver" value={ticket.driver_name} />
                    ) : null}
                    <TicketRow
                      label="Remaining Balance"
                      value={`NPR ${
                        ticket.balance_remaining_formatted ||
                        `Rs. ${(ticket.balance_remaining_minor / 100).toFixed(2)}`
                      }`}
                    />
                    <TicketRow label="Reference" value={ticket.transaction_reference} />
                    <TicketRow
                      label="Issued At"
                      value={
                        ticket.issued_at ? new Date(ticket.issued_at).toLocaleString() : 'Just now'
                      }
                    />
                  </View>
                </View>

                <PrimaryButton label="Rate Your Ride" onPress={openFeedback} />

                <PrimaryButton
                  label="View Travel History"
                  variant="secondary"
                  onPress={() => {
                    feedbackNavigationHandledRef.current = true;
                    router.replace('/travel' as never);
                  }}
                />

                <PrimaryButton label="Scan Another QR" variant="ghost" onPress={reset} />
              </View>
            ) : null}

            {error && !isScannerActive ? (
              <StatusBanner
                tone="error"
                title="Payment Error"
                message={error}
                actionLabel={quote ? 'Retry' : 'Scan Again'}
                onAction={quote ? () => void confirmPayment() : reset}
              />
            ) : null}
          </ScrollView>
        </>
      )}

      {/* MPIN Authorization Modal */}
      <Modal
        visible={mpinModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!paying) {
            setMpinModalVisible(false);
            setMpinInput('');
            setMpinError(null);
          }
        }}
      >
        <KeyboardAvoidingView
          style={styles.mpinOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={[
              styles.mpinSheet,
              { backgroundColor: theme.surfacePrimary, maxHeight: '90%' },
            ]}
            contentContainerStyle={[
              styles.mpinSheetContent,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.mpinHandle, { backgroundColor: theme.border }]} />
            <View style={styles.mpinHeader}>
              <AppText style={[styles.mpinTitle, { color: theme.text }]}>
                Authorize payment
              </AppText>
              <AppText style={[styles.mpinDescription, { color: theme.textSecondary }]}>
                Pay NPR {((quote?.fare.amount_minor ?? 0) / 100).toFixed(2)} from your Gantbya Wallet
              </AppText>
            </View>

            <AppText style={[styles.mpinLabel, { color: theme.textSecondary }]}>
              Enter your 4-digit MPIN
            </AppText>
            <AppTextInput
              accessibilityLabel="Four-digit MPIN"
              style={[
                styles.mpinInput,
                {
                  borderColor: mpinError ? theme.error : theme.border,
                  backgroundColor: theme.surfaceSecondary,
                  color: theme.text,
                },
              ]}
              value={mpinInput}
              onChangeText={(value) => {
                setMpinInput(value.replace(/\D/g, '').slice(0, 4));
                setMpinError(null);
              }}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              autoFocus
              autoComplete="off"
              autoCorrect={false}
              editable={!paying}
              placeholder="••••"
              placeholderTextColor={theme.textMuted}
            />

            {mpinError ? <StatusBanner tone="error" message={mpinError} /> : null}

            <PrimaryButton
              label={`Confirm NPR ${((quote?.fare.amount_minor ?? 0) / 100).toFixed(2)}`}
              loading={paying}
              disabled={paying || mpinInput.length !== 4}
              onPress={() => void submitPayment()}
            />

            <PrimaryButton
              label="Cancel"
              variant="ghost"
              disabled={paying}
              onPress={() => {
                setMpinModalVisible(false);
                setMpinInput('');
                setMpinError(null);
              }}
            />

            <Pressable
              onPress={() => {
                setMpinModalVisible(false);
                setMpinInput('');
                router.push('/security/mpin' as never);
              }}
              style={styles.forgotWrap}
            >
              <AppText style={[styles.forgotMpin, { color: theme.actionPrimary }]}>
                Forgot MPIN?
              </AppText>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function TicketRow({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.ticketRow}>
      <AppText style={[styles.ticketLabel, { color: theme.textMuted }]}>{label}</AppText>
      <AppText
        style={[
          styles.ticketVal,
          {
            color: theme.text,
            fontFamily: emphasis ? FontFamilies.semiBold : FontFamilies.medium,
          },
        ]}
        numberOfLines={2}
      >
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scannerRoot: { flex: 1, backgroundColor: '#000000' },
  cameraStage: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  cameraTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 12,
  },
  cameraHeaderCenter: {
    flex: 1,
    alignItems: 'center',
  },
  cameraHeaderTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    color: '#FFFFFF',
  },
  cameraHeaderSub: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.72)',
  },
  torchButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.medium,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchButtonActive: {
    backgroundColor: 'rgba(251, 191, 36, 0.25)',
    borderColor: '#FBBF24',
  },
  viewfinderOverlay: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'column',
  },
  maskTop: { flex: 1.1, backgroundColor: 'rgba(0,0,0,0.58)' },
  maskMiddleRow: { flexDirection: 'row', height: 244 },
  maskSide: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)' },
  reticleFrame: {
    width: 244,
    height: 244,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderColor: '#169C62',
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 3.5, borderLeftWidth: 3.5, borderTopLeftRadius: 8 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 3.5, borderRightWidth: 3.5, borderTopRightRadius: 8 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3.5, borderLeftWidth: 3.5, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3.5, borderRightWidth: 3.5, borderBottomRightRadius: 8 },
  loadingContainer: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: Radius.medium,
    alignItems: 'center',
    gap: 8,
  },
  loadingReticleText: {
    color: '#FFFFFF',
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  maskBottom: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    alignItems: 'center',
    paddingTop: 18,
    paddingHorizontal: 24,
  },
  cameraInstruction: {
    color: 'rgba(255,255,255,0.85)',
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'center',
  },
  cameraErrorPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 6,
    maxWidth: 320,
  },
  cameraErrorText: {
    color: '#FCA5A5',
    fontSize: 12,
    textAlign: 'center',
  },
  cameraRetryText: {
    color: '#FFFFFF',
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  cameraBottomSheet: {
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  bottomActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bottomActionCopy: {
    flex: 1,
    gap: 1,
  },
  bottomActionTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  bottomActionSub: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  journeyLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  journeyLinkText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  pressed: {
    opacity: 0.72,
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 16,
  },
  permissionContainer: {
    gap: 16,
  },
  permissionCard: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  permIconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    textAlign: 'center',
  },
  permBody: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  section: {
    gap: 14,
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
  },
  quoteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  refText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  routeBlock: {
    gap: 3,
  },
  quoteRouteName: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    letterSpacing: -0.2,
  },
  quoteCompanyBus: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
  },
  stopText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    marginTop: 2,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  driverPhoto: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  driverPhotoFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverCopy: {
    flex: 1,
    gap: 2,
  },
  driverLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  driverName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  amountRows: {
    gap: 8,
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  amountLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
  },
  fareAmount: {
    fontFamily: FontFamilies.bold,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  balanceAmount: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  securityNotice: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
  },
  successHeader: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  successIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  successTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
  },
  ticketAmountHero: {
    fontFamily: FontFamilies.bold,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  ticketRows: {
    gap: 10,
  },
  ticketRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  ticketLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    flex: 1,
  },
  ticketVal: {
    fontSize: 13,
    textAlign: 'right',
    flex: 1.3,
  },
  mpinOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  mpinSheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  mpinSheetContent: {
    gap: 14,
  },
  mpinHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 4,
  },
  mpinHeader: {
    gap: 4,
    alignItems: 'center',
  },
  mpinTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
  },
  mpinDescription: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    textAlign: 'center',
  },
  mpinLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'center',
  },
  mpinInput: {
    height: TouchTargets.input + 4,
    borderRadius: Radius.medium,
    borderWidth: 1,
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 22,
    letterSpacing: 10,
  },
  forgotWrap: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  forgotMpin: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
});
