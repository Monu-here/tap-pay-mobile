import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppHeaderIconButton, AppScreenHeader } from '@/components/ui/app-screen-header';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import {
  collectDriverPayment,
  getCurrentDriverBus,
  getDriverTrips,
  type CollectPaymentResult,
  type DriverBusInfo,
} from '@/features/driver/services/driverApi';
import { useKeyboardDismissOnBlur } from '@/hooks/use-keyboard-dismiss-on-blur';
import { useTheme } from '@/hooks/use-theme';

export default function DriverScanScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  useKeyboardDismissOnBlur();
  const [permission, requestPermission] = useCameraPermissions();

  const [bus, setBus] = useState<DriverBusInfo | null>(null);
  const [activeTrip, setActiveTrip] = useState(false);
  const [tripLoading, setTripLoading] = useState(true);
  const [tripMessage, setTripMessage] = useState<string | null>(null);
  const [scanned, setScanned] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [ticketResult, setTicketResult] = useState<CollectPaymentResult['ticket'] | null>(null);
  const [errorResult, setErrorResult] = useState<string | null>(null);
  const [manualInputModal, setManualInputModal] = useState(false);
  const [manualPayloadInput, setManualPayloadInput] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([getCurrentDriverBus(), getDriverTrips()])
      .then(([busResult, tripsResult]) => {
        if (!active) return;
        if (!busResult.ok || !busResult.data) {
          setTripMessage(busResult.message || 'Could not verify your assigned bus.');
          return;
        }
        setBus(busResult.data.bus);
        if (!busResult.data.bus) {
          setTripMessage('No bus is currently assigned to your driver account.');
          return;
        }
        if (!tripsResult.ok || !tripsResult.data) {
          setTripMessage(tripsResult.message || 'Could not verify your active trip.');
          return;
        }
        const hasActiveTrip = tripsResult.data.trips.some(
          (trip) => trip.status === 'in_progress' && trip.bus_id === busResult.data?.bus?.id,
        );
        setActiveTrip(hasActiveTrip);
        setTripMessage(
          hasActiveTrip ? null : 'Start an assigned trip before scanning passenger QR codes.',
        );
      })
      .catch((error) => {
        if (active) {
          setTripMessage(
            error instanceof Error ? error.message : 'Unable to verify driver trip status.',
          );
        }
      })
      .finally(() => {
        if (active) setTripLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const processQrPayload = useCallback(
    async (payload: string) => {
      if (!activeTrip) {
        setErrorResult('Fare collection requires your own active trip.');
        return;
      }
      if (processing) return;
      setProcessing(true);
      setErrorResult(null);
      setTicketResult(null);

      try {
        const res = await collectDriverPayment({
          qr_payload: payload.trim(),
        });

        if (res.ok && res.data?.ticket) {
          setTicketResult(res.data.ticket);
        } else {
          setErrorResult(res.message || 'Payment collection failed. Please verify QR.');
        }
      } catch {
        setErrorResult('Network failure communicating with validator server.');
      } finally {
        setProcessing(false);
      }
    },
    [activeTrip, processing],
  );

  const onBarcodeScanned = ({ data }: { data: string }) => {
    if (scanned || processing || ticketResult || errorResult) return;
    setScanned(true);
    void processQrPayload(data);
  };

  const resetScanner = () => {
    setScanned(false);
    setTicketResult(null);
    setErrorResult(null);
    setManualPayloadInput('');
    setManualInputModal(false);
  };

  const handleManualSubmit = () => {
    if (!manualPayloadInput.trim()) return;
    Keyboard.dismiss();
    setManualInputModal(false);
    setScanned(true);
    void processQrPayload(manualPayloadInput.trim());
  };

  return (
    <View style={styles.container}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <AppScreenHeader
        title="Scan Passenger QR"
        subtitle={bus ? `Bus ${bus.bus_number}` : 'Driver POS'}
        backButton={{ fallbackHref: '/portal/driver' }}
        rightAction={
          activeTrip ? (
            <AppHeaderIconButton
              accessibilityLabel="Enter QR payload manually"
              icon={{ ios: 'keyboard', android: 'keyboard', web: 'keyboard' }}
              onPress={() => setManualInputModal(true)}
            />
          ) : null
        }
      />

      <View style={styles.cameraWrapper}>
        {tripLoading ? (
          <View style={styles.permissionBox}>
            <ActivityIndicator size="large" color={theme.tokens.actionPrimary} />
            <AppText style={styles.permText}>Checking assigned bus and active trip…</AppText>
          </View>
        ) : !activeTrip ? (
          <View style={styles.permissionBox}>
            <EmptyState
              icon={{ ios: 'steeringwheel', android: 'drive_eta', web: 'drive_eta' }}
              title="No active trip"
              description={tripMessage || 'Start an assigned trip before collecting fares.'}
            />
          </View>
        ) : !permission ? (
          <View style={styles.permissionBox}>
            <ActivityIndicator size="large" color={theme.tokens.actionPrimary} />
            <AppText style={styles.permText}>Requesting camera permission…</AppText>
          </View>
        ) : !permission.granted ? (
          <View style={styles.permissionBox}>
            <EmptyState
              icon={{ ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' }}
              title="Camera access required"
              description="Gantbya Pay needs camera permission to scan passenger transit QR codes on boarding."
            />
            <View style={styles.permActions}>
              <PrimaryButton title="Grant camera access" onPress={() => void requestPermission()} />
              <Pressable onPress={() => setManualInputModal(true)} style={styles.textBtn}>
                <AppText style={styles.textBtnText}>Enter QR payload manually</AppText>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.cameraContainer}>
            <CameraView
              style={StyleSheet.absoluteFill}
              barcodeScannerSettings={{
                barcodeTypes: ['qr'],
              }}
              onBarcodeScanned={scanned ? undefined : onBarcodeScanned}
            />

            <View style={styles.reticleOverlay}>
              <View style={styles.reticleFrame}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />

                {processing ? (
                  <View style={styles.processingCover}>
                    <ActivityIndicator size="large" color="#FFFFFF" />
                    <AppText style={styles.processingText}>Verifying fare token…</AppText>
                  </View>
                ) : null}
              </View>
              <AppText style={styles.reticlePrompt}>
                Align passenger QR inside the frame
              </AppText>
            </View>
          </View>
        )}
      </View>

      <View
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, Spacing.three) },
        ]}
      >
        <View style={styles.busInfoRow}>
          <SymbolView
            name={{ ios: 'shield.lefthalf.filled', android: 'verified_user', web: 'verified_user' }}
            size={15}
            tintColor={theme.tokens.actionPrimary}
          />
          <AppText style={styles.bottomBarText}>
            Server cryptographic verification · Anti-replay guard active
          </AppText>
        </View>
      </View>

      <Modal
        visible={ticketResult !== null || errorResult !== null}
        animationType="slide"
        transparent
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {ticketResult ? (
              <>
                <View style={[styles.resultIconCircle, styles.resultIconSuccess]}>
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    size={28}
                    tintColor={theme.tokens.actionPrimary}
                  />
                </View>
                <AppText style={styles.resultTitle}>Fare collected</AppText>
                <AppText style={styles.resultTicketNumber}>{ticketResult.ticket_number}</AppText>

                <View style={styles.ticketDetailsBox}>
                  <View style={styles.ticketRow}>
                    <AppText style={styles.ticketLabel}>Passenger</AppText>
                    <AppText style={styles.ticketValue}>{ticketResult.passenger_name}</AppText>
                  </View>
                  <View style={[styles.ticketRow, styles.rowDivider]}>
                    <AppText style={styles.ticketLabel}>Fare collected</AppText>
                    <AppText style={styles.ticketFareValue}>
                      {ticketResult.fare_formatted}
                    </AppText>
                  </View>
                  {ticketResult.balance_remaining_formatted ? (
                    <View style={[styles.ticketRow, styles.rowDivider]}>
                      <AppText style={styles.ticketLabel}>Remaining balance</AppText>
                      <AppText style={styles.ticketValue}>
                        {ticketResult.balance_remaining_formatted}
                      </AppText>
                    </View>
                  ) : null}
                  <View style={[styles.ticketRow, styles.rowDivider]}>
                    <AppText style={styles.ticketLabel}>Issued at</AppText>
                    <AppText style={styles.ticketValue}>
                      {new Date(ticketResult.issued_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </AppText>
                  </View>
                </View>

                <View style={styles.modalActionFull}>
                  <PrimaryButton title="Scan next passenger" onPress={resetScanner} />
                </View>
              </>
            ) : errorResult ? (
              <>
                <View style={[styles.resultIconCircle, styles.resultIconDanger]}>
                  <SymbolView
                    name={{ ios: 'xmark', android: 'close', web: 'close' }}
                    size={28}
                    tintColor={theme.tokens.danger}
                  />
                </View>
                <AppText style={styles.resultTitle}>Boarding rejected</AppText>
                <View style={styles.errorBannerWrap}>
                  <StatusBanner tone="error" message={errorResult} />
                </View>

                <View style={styles.rejectionNoticeBox}>
                  <AppText style={styles.rejectionNoticeText}>
                    • No fare was deducted from the passenger wallet.
                  </AppText>
                  <AppText style={styles.rejectionNoticeText}>
                    • Ask the passenger to refresh their QR pass or top up.
                  </AppText>
                </View>

                <View style={styles.modalActionFull}>
                  <PrimaryButton title="Dismiss & scan again" onPress={resetScanner} />
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={manualInputModal}
        animationType="fade"
        transparent
        onRequestClose={() => {
          Keyboard.dismiss();
          setManualInputModal(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalKeyboardArea}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalBackdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
            <ScrollView
              style={styles.manualModalScroll}
              contentContainerStyle={styles.manualModalScrollContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              automaticallyAdjustKeyboardInsets
            >
              <View style={styles.manualModalCard}>
                <AppText style={styles.manualModalTitle}>Manual QR payload</AppText>
                <AppText style={styles.manualModalSub}>
                  Paste or enter the encoded passenger QR token for validation:
                </AppText>

                <AppTextInput
                  style={styles.manualInput}
                  value={manualPayloadInput}
                  onChangeText={setManualPayloadInput}
                  placeholder="Paste QR payload..."
                  placeholderTextColor={theme.tokens.textMuted}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleManualSubmit}
                />

                <View style={styles.manualModalActions}>
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setManualInputModal(false);
                    }}
                    style={styles.manualCancelBtn}
                  >
                    <AppText style={styles.manualCancelBtnText}>Cancel</AppText>
                  </Pressable>
                  <Pressable onPress={handleManualSubmit} style={styles.manualSubmitBtn}>
                    <AppText style={styles.manualSubmitBtnText}>Verify &amp; collect</AppText>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>) {
  const { tokens } = theme;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: tokens.background,
    },
    cameraWrapper: {
      flex: 1,
      backgroundColor: '#0B0F14',
    },
    cameraContainer: {
      flex: 1,
    },
    reticleOverlay: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.48)',
    },
    reticleFrame: {
      width: 248,
      height: 248,
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
    },
    corner: {
      position: 'absolute',
      width: 30,
      height: 30,
      borderColor: tokens.actionPrimary,
    },
    cornerTL: { top: 0, left: 0, borderTopWidth: 3.5, borderLeftWidth: 3.5, borderTopLeftRadius: 12 },
    cornerTR: { top: 0, right: 0, borderTopWidth: 3.5, borderRightWidth: 3.5, borderTopRightRadius: 12 },
    cornerBL: { bottom: 0, left: 0, borderBottomWidth: 3.5, borderLeftWidth: 3.5, borderBottomLeftRadius: 12 },
    cornerBR: { bottom: 0, right: 0, borderBottomWidth: 3.5, borderRightWidth: 3.5, borderBottomRightRadius: 12 },
    processingCover: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(11, 15, 20, 0.82)',
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      padding: Spacing.md,
    },
    processingText: {
      marginTop: Spacing.sm,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
      color: '#FFFFFF',
      textAlign: 'center',
    },
    reticlePrompt: {
      marginTop: Spacing.lg,
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      color: '#F8FAFC',
      backgroundColor: 'rgba(15, 23, 42, 0.72)',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: Radius.pill,
      overflow: 'hidden',
    },
    permissionBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: Spacing.five,
      gap: Spacing.four,
      backgroundColor: tokens.background,
    },
    permActions: {
      width: '100%',
      gap: Spacing.two,
    },
    permText: {
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
    },
    textBtn: {
      paddingVertical: Spacing.two,
      alignItems: 'center',
    },
    textBtnText: {
      fontSize: 13,
      color: tokens.actionPrimary,
      fontFamily: FontFamilies.semiBold,
    },
    bottomBar: {
      backgroundColor: tokens.surfacePrimary,
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    busInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
      justifyContent: 'center',
    },
    bottomBarText: {
      fontSize: 12,
      fontFamily: FontFamilies.medium,
      color: tokens.textSecondary,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: Spacing.four,
    },
    modalCard: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.sheet,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      padding: Spacing.five,
      alignItems: 'center',
    },
    resultIconCircle: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: Spacing.three,
    },
    resultIconSuccess: {
      backgroundColor: tokens.brandTint,
    },
    resultIconDanger: {
      backgroundColor: tokens.dangerSoft,
    },
    resultTitle: {
      fontSize: 18,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    resultTicketNumber: {
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      fontVariant: ['tabular-nums'],
      color: tokens.textSecondary,
      marginTop: 2,
    },
    errorBannerWrap: {
      width: '100%',
      marginTop: Spacing.three,
    },
    ticketDetailsBox: {
      width: '100%',
      backgroundColor: tokens.surfaceSecondary,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      borderRadius: Radius.medium,
      marginTop: Spacing.four,
      overflow: 'hidden',
    },
    ticketRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: Spacing.three,
    },
    rowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    ticketLabel: {
      fontSize: 12,
      color: tokens.textSecondary,
      fontFamily: FontFamilies.medium,
    },
    ticketValue: {
      fontSize: 13,
      color: tokens.textPrimary,
      fontFamily: FontFamilies.semiBold,
    },
    ticketFareValue: {
      fontSize: 15,
      color: tokens.actionPrimary,
      fontFamily: FontFamilies.bold,
      fontVariant: ['tabular-nums'],
    },
    rejectionNoticeBox: {
      width: '100%',
      backgroundColor: tokens.surfaceSecondary,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      borderRadius: Radius.medium,
      padding: Spacing.three + 2,
      marginTop: Spacing.three,
      gap: 4,
    },
    rejectionNoticeText: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
      lineHeight: 18,
    },
    modalActionFull: {
      width: '100%',
      marginTop: Spacing.four,
    },
    manualModalCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      padding: Spacing.four,
    },
    modalKeyboardArea: {
      flex: 1,
    },
    manualModalScroll: {
      flex: 1,
    },
    manualModalScrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: Spacing.four,
    },
    manualModalTitle: {
      fontSize: 16,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    manualModalSub: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
      marginTop: 4,
      lineHeight: 18,
    },
    manualInput: {
      marginTop: Spacing.md,
      backgroundColor: tokens.surfaceSecondary,
      borderWidth: 1,
      borderColor: tokens.border,
      borderRadius: Radius.medium,
      padding: Spacing.md,
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      color: tokens.textPrimary,
      minHeight: 90,
      textAlignVertical: 'top',
    },
    manualModalActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: Spacing.sm,
      marginTop: Spacing.lg,
    },
    manualCancelBtn: {
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm + 2,
      borderRadius: Radius.medium,
      backgroundColor: tokens.surfaceSecondary,
      borderWidth: 1,
      borderColor: tokens.border,
    },
    manualCancelBtnText: {
      fontSize: 13,
      color: tokens.textSecondary,
      fontFamily: FontFamilies.semiBold,
    },
    manualSubmitBtn: {
      backgroundColor: tokens.actionPrimary,
      paddingHorizontal: Spacing.lg,
      paddingVertical: Spacing.sm + 2,
      borderRadius: Radius.medium,
    },
    manualSubmitBtnText: {
      fontSize: 13,
      fontFamily: FontFamilies.bold,
      color: tokens.actionPrimaryText,
    },
  });
}
