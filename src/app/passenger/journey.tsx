import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { createIdempotencyKey } from '@/features/auth/services/apiClient';
import {
  boardTransitJourney,
  getCurrentTransitJourney,
  getRouteStops,
  payTransitExit,
  previewTransitExit,
  type ExitFarePreview,
  type PassengerJourney,
  type StopInfo,
  type TransitFareTicket,
} from '@/features/passenger/services/passengerApi';
import { useTheme } from '@/hooks/use-theme';

export default function PassengerJourneyScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [journey, setJourney] = useState<PassengerJourney | null>(null);
  const [stops, setStops] = useState<StopInfo[]>([]);
  const [preview, setPreview] = useState<ExitFarePreview | null>(null);
  const [ticket, setTicket] = useState<TransitFareTicket | null>(null);
  const [selectedSequence, setSelectedSequence] = useState<number | null>(null);
  const [mpin, setMpin] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scanLock = useRef(false);

  const loadJourney = useCallback(async () => {
    const result = await getCurrentTransitJourney();
    if (!result.ok || !result.data) {
      setMessage(result.message || 'Your active journey could not be loaded.');
      return;
    }
    setJourney(result.data.journey);
    if (result.data.journey?.route_id) {
      const routeStops = await getRouteStops(result.data.journey.route_id);
      if (routeStops.ok && routeStops.data) setStops(routeStops.data.stops);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void loadJourney());
    return () => cancelAnimationFrame(frame);
  }, [loadJourney]);

  const board = async (qrPayload: string) => {
    if (scanLock.current || busy) return;
    scanLock.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const result = await boardTransitJourney(qrPayload, createIdempotencyKey());
      if (!result.ok || !result.data) {
        setMessage(result.message || 'The trip could not be started.');
        return;
      }
      await loadJourney();
    } finally {
      setBusy(false);
      scanLock.current = false;
    }
  };

  const previewExit = async (sequence: number) => {
    if (!journey || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await previewTransitExit(journey.travel_uid, sequence);
      if (!result.ok || !result.data) {
        setMessage(result.message || 'The exit fare could not be calculated.');
        return;
      }
      setSelectedSequence(sequence);
      setPreview(result.data.fare_due);
      setJourney((current) =>
        current
          ? {
              ...current,
              status: 'payment_due',
              fare_due_minor: result.data.fare_due.fare.amount_minor,
              exit_stop: result.data.fare_due.exit_stop.name,
              exited_at: new Date().toISOString(),
            }
          : current,
      );
    } finally {
      setBusy(false);
    }
  };

  const pay = async () => {
    if (!journey || !/^\d{4}$/.test(mpin) || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await payTransitExit(journey.travel_uid, mpin, createIdempotencyKey());
      if (!result.ok || !result.data) {
        setMessage(result.message || 'Payment failed. Your fare due remains saved for retry.');
        setMpin('');
        return;
      }
      setTicket(result.data.ticket);
      setMpin('');
    } finally {
      setBusy(false);
    }
  };

  const boardingSequence = journey?.boarding_stop_sequence ?? 0;
  const canChooseExit = journey?.status === 'in_progress' && journey.exit_stop == null;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader title="Bus Journey" subtitle="Board now, pay at exit" />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        {ticket ? (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <AppText style={[styles.heading, { color: theme.text }]}>
              Fare paid · Ticket issued
            </AppText>
            <AppText style={[styles.route, { color: theme.text }]}>
              {ticket.route_name || 'Bus journey'} · Bus {ticket.bus_number || '—'}
            </AppText>
            <AppText style={[styles.detail, { color: theme.textSecondary }]}>
              {ticket.boarding_stop || 'Boarding stop'} → {ticket.exit_stop || 'Exit stop'}
            </AppText>
            {ticket.fare_breakdown ? (
              <AppText style={[styles.detail, { color: theme.textSecondary }]}>
                Regular Rs. {(ticket.fare_breakdown.regular_fare_minor / 100).toFixed(2)}
                {ticket.fare_breakdown.discount_minor > 0
                  ? ` · Discount Rs. ${(ticket.fare_breakdown.discount_minor / 100).toFixed(2)}`
                  : ''}
              </AppText>
            ) : null}
            <AppText style={[styles.amount, { color: theme.text }]}>{ticket.fare_formatted}</AppText>
            <AppText style={[styles.detail, { color: theme.textMuted }]}>
              Ticket {ticket.ticket_number}
            </AppText>
            <PrimaryButton
              label="View Travel History"
              onPress={() => router.replace('/(tabs)/history' as never)}
            />
          </View>
        ) : journey ? (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <AppText style={[styles.heading, { color: theme.text }]}>
              {journey.status === 'payment_due' ? 'Fare due' : 'Journey in progress'}
            </AppText>
            <AppText style={[styles.route, { color: theme.text }]}>
              {journey.route_name || 'Bus journey'} · Bus {journey.bus_number || '—'}
            </AppText>
            <AppText style={[styles.detail, { color: theme.textSecondary }]}>
              Boarded at {journey.boarding_stop || 'your selected stop'}
            </AppText>

            {canChooseExit ? (
              <View style={styles.stopList}>
                <AppText style={[styles.sectionTitle, { color: theme.text }]}>
                  Select your exit stop
                </AppText>
                {stops
                  .filter((stop) => stop.sequence > boardingSequence)
                  .map((stop) => {
                    const selected = selectedSequence === stop.sequence;
                    return (
                      <Pressable
                        accessibilityRole="button"
                        key={`${stop.id}-${stop.sequence}`}
                        onPress={() => void previewExit(stop.sequence)}
                        disabled={busy}
                        style={[
                          styles.stopButton,
                          {
                            backgroundColor: selected ? theme.brandSoft : theme.surfaceSecondary,
                            borderColor: selected ? theme.actionPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText style={[styles.stopName, { color: theme.text }]}>
                          {stop.name}
                        </AppText>
                        <AppText style={[styles.stopSequence, { color: theme.textMuted }]}>
                          Stop {stop.sequence}
                        </AppText>
                      </Pressable>
                    );
                  })}
              </View>
            ) : null}

            {preview || journey.status === 'payment_due' ? (
              <View style={styles.dueBox}>
                <AppText style={[styles.sectionTitle, { color: theme.text }]}>
                  Fare breakdown
                </AppText>
                {preview ? (
                  <>
                    <AppText style={[styles.detail, { color: theme.textSecondary }]}>
                      {preview.boarding_stop.name || 'Boarding point'} →{' '}
                      {preview.exit_stop.name || 'Exit point'}
                    </AppText>
                    <AppText style={[styles.detail, { color: theme.textMuted }]}>
                      {preview.company_name || 'Transport company'} · Bus {preview.bus_number}
                    </AppText>
                    <View style={styles.fareRow}>
                      <AppText style={[styles.detail, { color: theme.textSecondary }]}>
                        Regular fare
                      </AppText>
                      <AppText style={[styles.detail, { color: theme.text }]}>
                        Rs. {(preview.fare.regular_amount_minor / 100).toFixed(2)}
                      </AppText>
                    </View>
                    {preview.fare.concession ? (
                      <>
                        <View style={styles.fareRow}>
                          <AppText style={[styles.detail, { color: theme.textSecondary }]}>
                            {preview.fare.concession.category === 'student'
                              ? 'Student'
                              : 'Senior citizen'}{' '}
                            concession ({preview.fare.concession.discount_percentage}%)
                          </AppText>
                          <AppText style={[styles.discount, { color: theme.success }]}>
                            − Rs. {(preview.fare.discount_minor / 100).toFixed(2)}
                          </AppText>
                        </View>
                        <AppText style={[styles.detail, { color: theme.textMuted }]}>
                          Policy version {preview.fare.concession.policy_version}
                        </AppText>
                      </>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push('/portal/concession' as never)}
                      >
                        <AppText style={[styles.applyConcession, { color: theme.actionPrimary }]}>
                          Apply for a travel concession
                        </AppText>
                      </Pressable>
                    )}
                  </>
                ) : null}

                <AppText style={[styles.sectionTitle, { color: theme.text }]}>
                  Final payable amount
                </AppText>
                <AppText style={[styles.amount, { color: theme.text }]}>
                  {preview?.fare.amount_formatted ||
                    `Rs. ${((journey.fare_due_minor || 0) / 100).toFixed(2)}`}
                </AppText>
                <AppTextInput
                  accessibilityLabel="Four-digit MPIN"
                  value={mpin}
                  onChangeText={(value) => setMpin(value.replace(/\D/g, '').slice(0, 4))}
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={4}
                  placeholder="Enter 4-digit MPIN"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.mpinInput,
                    {
                      borderColor: theme.border,
                      backgroundColor: theme.surfaceSecondary,
                      color: theme.text,
                    },
                  ]}
                />
                <PrimaryButton
                  label={busy ? 'Processing…' : 'Pay Fare & Get Ticket'}
                  loading={busy}
                  onPress={() => void pay()}
                  disabled={busy || mpin.length !== 4}
                />
              </View>
            ) : (
              <AppText style={[styles.detail, { color: theme.textSecondary }]}>
                Choose the stop where you exit to calculate your fare.
              </AppText>
            )}
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <AppText style={[styles.heading, { color: theme.text }]}>
              Scan driver QR to board
            </AppText>
            <AppText style={[styles.detail, { color: theme.textSecondary }]}>
              Your route-based fare is calculated when you select your exit stop.
            </AppText>
            {!permission?.granted ? (
              <PrimaryButton label="Allow Camera Access" onPress={() => void requestPermission()} />
            ) : (
              <View style={styles.camera}>
                <CameraView
                  style={StyleSheet.absoluteFill}
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={busy ? undefined : ({ data }) => void board(data)}
                />
              </View>
            )}
            {busy ? <ActivityIndicator color={theme.actionPrimary} /> : null}
          </View>
        )}
        {message ? <StatusBanner tone="error" message={message} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 16 },
  card: {
    padding: 18,
    gap: 12,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
  },
  heading: { fontFamily: FontFamilies.bold, fontSize: 18 },
  route: { fontFamily: FontFamilies.semiBold, fontSize: 15 },
  detail: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  sectionTitle: { marginTop: 6, fontFamily: FontFamilies.semiBold, fontSize: 14 },
  stopList: { gap: 8 },
  stopButton: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stopName: { fontFamily: FontFamilies.medium, fontSize: 14 },
  stopSequence: { fontFamily: FontFamilies.regular, fontSize: 12 },
  dueBox: { marginTop: 6, gap: 10 },
  fareRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  discount: { fontFamily: FontFamilies.semiBold, fontSize: 13 },
  applyConcession: { fontFamily: FontFamilies.semiBold, fontSize: 13, paddingVertical: 4 },
  amount: {
    fontFamily: FontFamilies.bold,
    fontSize: 26,
    fontVariant: ['tabular-nums'],
  },
  mpinInput: {
    height: TouchTargets.input,
    borderRadius: Radius.medium,
    borderWidth: 1,
    paddingHorizontal: 14,
    letterSpacing: 8,
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 18,
  },
  camera: { height: 340, overflow: 'hidden', borderRadius: Radius.medium, backgroundColor: '#111' },
});
