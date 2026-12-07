import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DriverDashboardSkeleton,
  RouteListSkeleton,
  TransactionSkeleton,
} from '@/components/skeletons/ScreenSkeletons';
import { AppText, AppTextInput } from '@/components/typography/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { logout } from '@/features/auth/services/auth';
import { getSession } from '@/features/auth/session';
import {
  createDriverFuelExpense,
  createDriverOperationalReport,
  endTrip,
  getCurrentDriverBus,
  getDriverFuelExpenses,
  getDriverOperationalReports,
  getDriverProfile,
  getDriverRoute,
  getDriverTickets,
  getDriverTrips,
  reportDriverLocation,
  startTrip,
  updateTripProgress,
  type DriverBusInfo,
  type DriverFuelExpense,
  type DriverOperationalReport,
  type DriverOperationalReportPayload,
  type DriverRouteInfo,
  type DriverTicket,
  type DriverTripInfo,
} from '@/features/driver/services/driverApi';
import { useNotificationCount } from '@/features/notifications/useNotificationCount';
import { useKeyboardDismissOnBlur } from '@/hooks/use-keyboard-dismiss-on-blur';
import { useTheme } from '@/hooks/use-theme';

type DriverTab = 'console' | 'route' | 'tickets' | 'account';

export default function DriverConsoleScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  useKeyboardDismissOnBlur();
  const session = getSession();
  const { unreadCount } = useNotificationCount();

  const [currentTab, setCurrentTab] = useState<DriverTab>('console');
  const [bus, setBus] = useState<DriverBusInfo | null>(null);
  const [trips, setTrips] = useState<DriverTripInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'requesting' | 'live' | 'denied' | 'error'>('requesting');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsRetry, setGpsRetry] = useState(0);
  const [appForeground, setAppForeground] = useState(AppState.currentState === 'active');
  const [loadError, setLoadError] = useState<string | null>(null);
  const locationRequestInFlight = useRef(false);
  const [reports, setReports] = useState<DriverOperationalReport[]>([]);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportType, setReportType] = useState<DriverOperationalReportPayload['type']>('incident');
  const [reportCategory, setReportCategory] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportOdometer, setReportOdometer] = useState('');
  const [reportChecklist, setReportChecklist] = useState<Record<string, boolean>>({
    brakes: true,
    tires: true,
    lights: true,
    horn: true,
    mirrors: true,
    emergency_equipment: true,
  });
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [fuelExpenses, setFuelExpenses] = useState<DriverFuelExpense[]>([]);
  const [fuelModalVisible, setFuelModalVisible] = useState(false);
  const [fuelAmount, setFuelAmount] = useState('');
  const [fuelLiters, setFuelLiters] = useState('');
  const [fuelOdometer, setFuelOdometer] = useState('');
  const [fuelStation, setFuelStation] = useState('');
  const [fuelSubmitting, setFuelSubmitting] = useState(false);
  const [fuelError, setFuelError] = useState<string | null>(null);

  const [tickets, setTickets] = useState<DriverTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);

  const [routeInfo, setRouteInfo] = useState<DriverRouteInfo | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const [driverProfile, setDriverProfile] = useState<Record<string, unknown> | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadDriverData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);

    try {
      const [busRes, tripsRes, reportsRes, fuelRes] = await Promise.all([
        getCurrentDriverBus(),
        getDriverTrips(),
        getDriverOperationalReports(),
        getDriverFuelExpenses(),
      ]);

      const errors: string[] = [];
      if (busRes.ok && busRes.data) setBus(busRes.data.bus);
      else if (!busRes.ok) errors.push(busRes.message || 'Could not load your assigned bus.');
      if (tripsRes.ok && tripsRes.data) setTrips(tripsRes.data.trips);
      else if (!tripsRes.ok) errors.push(tripsRes.message || 'Could not load your assigned trips.');
      if (reportsRes.ok && reportsRes.data) setReports(reportsRes.data.reports);
      else if (!reportsRes.ok) errors.push(reportsRes.message || 'Could not load operational reports.');
      if (fuelRes.ok && fuelRes.data) setFuelExpenses(fuelRes.data.expenses);
      else if (!fuelRes.ok) errors.push(fuelRes.message || 'Could not load fuel expenses.');
      setLoadError(errors[0] ?? null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load driver data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const submitFuelExpense = async () => {
    Keyboard.dismiss();
    const amount = fuelAmount.trim();
    const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(amount);
    const amountMinor = match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : 0;
    const litersValue = Number(fuelLiters);
    const odometerValue = Number(fuelOdometer);
    if (
      amountMinor <= 0 ||
      !Number.isFinite(litersValue) ||
      litersValue <= 0 ||
      !Number.isFinite(odometerValue) ||
      odometerValue < 0
    ) {
      setFuelError('Enter a valid amount, fuel quantity, and odometer reading.');
      return;
    }
    setFuelSubmitting(true);
    setFuelError(null);
    try {
      const result = await createDriverFuelExpense({
        amount_minor: amountMinor,
        liters: litersValue,
        odometer_km: odometerValue,
        ...(fuelStation.trim() ? { station: fuelStation.trim() } : {}),
        occurred_at: new Date().toISOString(),
      });
      if (!result.ok || !result.data) {
        setFuelError(result.message || 'Could not record this fuel expense.');
        return;
      }
      setFuelExpenses((current) => [result.data.expense, ...current]);
      setFuelModalVisible(false);
      setFuelAmount('');
      setFuelLiters('');
      setFuelOdometer('');
      setFuelStation('');
      Alert.alert('Fuel recorded', 'The expense was saved against your active assigned vehicle.');
    } catch (error) {
      setFuelError(error instanceof Error ? error.message : 'Network error recording fuel expense.');
    } finally {
      setFuelSubmitting(false);
    }
  };

  const submitOperationalReport = async () => {
    Keyboard.dismiss();
    setReportError(null);
    const inspection = reportType === 'inspection';
    if (!inspection && (reportCategory.trim().length < 2 || reportDescription.trim().length < 5)) {
      setReportError('Choose a category and describe the issue in at least 5 characters.');
      return;
    }
    const odometer = reportOdometer.trim() === '' ? undefined : Number(reportOdometer);
    if (odometer !== undefined && (!Number.isFinite(odometer) || odometer < 0)) {
      setReportError('Enter a valid non-negative odometer reading.');
      return;
    }

    const payload: DriverOperationalReportPayload = {
      type: reportType,
      ...(inspection
        ? { checklist: reportChecklist }
        : { category: reportCategory.trim(), description: reportDescription.trim() }),
      ...(inspection && reportDescription.trim() ? { description: reportDescription.trim() } : {}),
      ...(odometer !== undefined ? { odometer_km: odometer } : {}),
    };

    setReportSubmitting(true);
    try {
      const result = await createDriverOperationalReport(payload);
      if (!result.ok || !result.data) {
        setReportError(result.message || 'Could not submit the operational report.');
        return;
      }
      setReports((current) => [result.data.report, ...current]);
      setReportModalVisible(false);
      setReportCategory('');
      setReportDescription('');
      setReportOdometer('');
      Alert.alert('Report submitted', 'Your company can now review this operational report.');
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Network error submitting report.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    try {
      const res = await getDriverTickets();
      if (res.ok && res.data) {
        setTickets(res.data.tickets || []);
      }
    } catch {
      // Ignored
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  const loadRoute = useCallback(async () => {
    setRouteLoading(true);
    try {
      const res = await getDriverRoute();
      if (res.ok && res.data) {
        setRouteInfo(res.data);
      }
    } catch {
      // Ignored
    } finally {
      setRouteLoading(false);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    try {
      const res = await getDriverProfile();
      if (res.ok && res.data) {
        const u = (res.data as any).user || res.data;
        setDriverProfile(u);
      }
    } catch {
      // Ignored
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadDriverData();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadDriverData]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (currentTab === 'tickets') void loadTickets();
      if (currentTab === 'route') void loadRoute();
      if (currentTab === 'account') void loadProfile();
    });
    return () => cancelAnimationFrame(frame);
  }, [currentTab, loadTickets, loadRoute, loadProfile]);

  const activeTrip =
    trips.find((trip) => trip.status === 'in_progress' && bus !== null && trip.bus_id === bus.id) ??
    null;
  const activeTripId = activeTrip?.id ?? null;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setAppForeground(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let active = true;
    let subscription: Location.LocationSubscription | null = null;

    if (activeTripId === null || !appForeground) {
      return () => {
        active = false;
        subscription?.remove();
      };
    }

    void (async () => {
      try {
        setGpsStatus('requesting');
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!active) return;
        setGpsError(null);
        if (permission.status !== 'granted') {
          setGpsStatus('denied');
          setGpsError('Location permission is needed while this trip is active.');
          return;
        }
        if (!(await Location.hasServicesEnabledAsync())) {
          setGpsStatus('error');
          setGpsError('Device location services are turned off.');
          return;
        }

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 15000,
            distanceInterval: 30,
          },
          async (position) => {
            if (!active || locationRequestInFlight.current) return;
            locationRequestInFlight.current = true;
            try {
              const { latitude, longitude, speed, heading, accuracy } = position.coords;
              const speedKmh = speed === null || speed < 0 ? undefined : Math.max(0, speed * 3.6);
              const headingDegrees = heading === null || heading < 0 ? undefined : heading;
              const accuracyMetres = accuracy === null || accuracy < 0 ? undefined : accuracy;
              const result = await reportDriverLocation(
                latitude,
                longitude,
                speedKmh,
                headingDegrees,
                accuracyMetres,
              );
              if (!active) return;
              if (result.ok) {
                setGpsStatus('live');
                setGpsError(null);
              } else {
                setGpsStatus('error');
                setGpsError(result.message || 'Location update was rejected by the server.');
              }
            } catch (error) {
              if (active) {
                setGpsStatus('error');
                setGpsError(
                  error instanceof Error ? error.message : 'Could not report driver location.',
                );
              }
            } finally {
              locationRequestInFlight.current = false;
            }
          },
        );
      } catch (error) {
        if (active) {
          setGpsStatus('error');
          setGpsError(error instanceof Error ? error.message : 'Location services failed.');
        }
      }
    })();

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [activeTripId, appForeground, gpsRetry]);

  const handleStartTrip = async (tripId: number) => {
    setActionBusyId(tripId);
    try {
      const res = await startTrip(tripId);
      if (res.ok) {
        Alert.alert('Trip started', 'Assigned trip is now in progress.');
        await loadDriverData(true);
      } else {
        Alert.alert('Error', res.message || 'Could not start trip.');
      }
    } catch {
      Alert.alert('Error', 'Connection error.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleNextStop = async (tripId: number) => {
    setActionBusyId(tripId);
    try {
      const current = trips.find((t) => t.id === tripId)?.current_stop_sequence ?? 0;
      const res = await updateTripProgress(tripId, { stop_sequence: current + 1 });
      if (res.ok && res.data) {
        const updatedSequence = res.data.trip.current_stop_sequence ?? current + 1;
        setTrips((currentTrips) =>
          currentTrips.map((trip) =>
            trip.id === tripId
              ? { ...trip, current_stop_sequence: updatedSequence }
              : trip,
          ),
        );
      } else {
        Alert.alert('Error', res.message || 'Could not update stop.');
      }
    } catch {
      Alert.alert('Error', 'Connection error.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleEndTrip = async (tripId: number) => {
    setActionBusyId(tripId);
    try {
      const res = await endTrip(tripId);
      if (res.ok) {
        setGpsError(null);
        Alert.alert('Trip concluded', 'Trip concluded successfully.');
        await loadDriverData(true);
      } else {
        Alert.alert('Error', res.message || 'Could not end trip.');
      }
    } catch {
      Alert.alert('Error', 'Connection error.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Sign out of Driver Console',
      'Your active shift session will be signed out on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            try {
              await logout();
            } finally {
              router.replace('/login');
            }
          },
        },
      ],
    );
  };

  const driverName = (driverProfile as any)?.name || session.user?.name || 'Driver';
  const driverEmail = (driverProfile as any)?.email || session.user?.email || '';
  const driverPhone = (driverProfile as any)?.phone || session.user?.phone || '—';
  const licenseNumber = (driverProfile as any)?.driver?.license_number || 'TAP-DRV-001';
  const companyName =
    bus?.company_name ||
    (driverProfile as any)?.company_memberships?.[0]?.company?.name ||
    'Transport Partner';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.appBadge}>
            <SymbolView
              name={{ ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' }}
              size={18}
              tintColor={theme.tokens.actionPrimary}
            />
          </View>
          <View style={styles.headerTitleWrap}>
            <AppText style={styles.headerTitle}>Driver Console</AppText>
            <AppText style={styles.headerSubtitle} numberOfLines={1}>
              {bus?.bus_number ? `Bus ${bus.bus_number} · ${companyName}` : companyName}
            </AppText>
          </View>
        </View>

        <View style={styles.headerRight}>
          <Pressable
            onPress={() => setGpsRetry((retry) => retry + 1)}
            disabled={!activeTrip || gpsStatus === 'requesting'}
            style={[styles.gpsPill, gpsStatus === 'live' && activeTrip && styles.gpsPillLive]}
          >
            <View
              style={[
                styles.gpsDot,
                gpsStatus === 'live' && activeTrip && styles.gpsDotLive,
              ]}
            />
            <AppText
              style={[
                styles.gpsPillText,
                gpsStatus === 'live' && activeTrip && styles.gpsPillTextLive,
              ]}
            >
              {!activeTrip
                ? 'GPS idle'
                : !appForeground
                  ? 'Paused'
                  : gpsStatus === 'live'
                    ? 'GPS live'
                    : gpsStatus === 'requesting'
                      ? 'GPS…'
                      : gpsStatus === 'denied'
                        ? 'Denied'
                        : 'Retry GPS'}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            onPress={() => router.push('/notifications')}
            style={styles.notificationButton}
          >
            <SymbolView
              name={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
              size={18}
              tintColor={theme.tokens.textPrimary}
            />
            {unreadCount > 0 ? (
              <View style={styles.notificationBadge}>
                <AppText style={styles.notificationBadgeText}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </AppText>
              </View>
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Driver account menu"
            onPress={() => setCurrentTab('account')}
            style={styles.avatarButton}
          >
            <AppText style={styles.avatarText}>
              {driverName.slice(0, 2).toUpperCase()}
            </AppText>
          </Pressable>
        </View>
      </View>

      <View style={styles.contentArea}>
        {currentTab === 'console' && (
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 90 }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadDriverData(true)}
                tintColor={theme.tokens.actionPrimary}
              />
            }
          >
            {loading && !refreshing ? (
              <DriverDashboardSkeleton />
            ) : (
              <>
                {loadError ? (
                  <StatusBanner
                    tone="error"
                    message={loadError}
                    actionLabel="Retry"
                    onAction={() => void loadDriverData(true)}
                  />
                ) : null}
                {gpsError ? <StatusBanner tone="warning" message={gpsError} /> : null}

                <View style={styles.busBanner}>
                  <View style={styles.busTop}>
                    <View style={styles.busInfo}>
                      <AppText style={styles.busLabel}>Assigned vehicle</AppText>
                      <AppText style={styles.busNumber}>
                        {bus?.bus_number || 'No bus assigned'}
                      </AppText>
                      <AppText style={styles.busReg}>
                        {bus
                          ? `${bus.registration_number} · ${bus.capacity} seats`
                          : 'Vehicle details unavailable'}
                      </AppText>
                    </View>
                    <StatusBadge
                      label={activeTrip ? `Trip #${activeTrip.id}` : bus?.status || 'Standby'}
                      tone={activeTrip ? 'success' : 'neutral'}
                    />
                  </View>
                </View>

                <View style={styles.posActionsRow}>
                  <Pressable
                    onPress={() => router.push('/driver/scan' as any)}
                    style={({ pressed }) => [styles.posPrimaryBtn, pressed && styles.pressed]}
                  >
                    <SymbolView
                      name={{
                        ios: 'qrcode.viewfinder',
                        android: 'qr_code_scanner',
                        web: 'qr_code_scanner',
                      }}
                      size={22}
                      tintColor={theme.tokens.actionPrimaryText}
                    />
                    <View style={styles.posTextWrap}>
                      <AppText style={styles.posPrimaryTitle}>Scan Passenger</AppText>
                      <AppText style={styles.posPrimarySub}>Collect fare &amp; ticket</AppText>
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() => router.push('/driver/qr' as any)}
                    style={({ pressed }) => [styles.posSecondaryBtn, pressed && styles.pressed]}
                  >
                    <SymbolView
                      name={{ ios: 'qrcode', android: 'qr_code', web: 'qr_code' }}
                      size={22}
                      tintColor={theme.tokens.actionPrimary}
                    />
                    <View style={styles.posTextWrap}>
                      <AppText style={styles.posSecondaryTitle}>Show Fare QR</AppText>
                      <AppText style={styles.posSecondarySub}>Passenger self-scan</AppText>
                    </View>
                  </Pressable>
                </View>

                <View style={styles.tripsSection}>
                  <SectionHeader
                    title={`Shift trips (${trips.length})`}
                    actionLabel="Refresh"
                    onAction={() => void loadDriverData(true)}
                  />

                  {trips.length > 0 ? (
                    <View style={styles.groupedSurface}>
                      {trips.map((trip, index) => {
                        const isProgress = trip.status === 'in_progress';
                        const isDone = trip.status === 'completed';
                        const isScheduled = trip.status === 'scheduled';
                        const isBusy = actionBusyId === trip.id;

                        return (
                          <View
                            key={trip.id}
                            style={[styles.tripRow, index > 0 && styles.rowDivider]}
                          >
                            <View style={styles.tripHeader}>
                              <View style={styles.routePill}>
                                <AppText style={styles.routePillText}>
                                  {trip.route_code || 'Route'}
                                </AppText>
                              </View>
                              <AppText style={styles.routeTitle} numberOfLines={1}>
                                {trip.route_name || `Trip #${trip.id}`}
                              </AppText>
                              <StatusBadge
                                label={trip.status.replaceAll('_', ' ')}
                                tone={
                                  isProgress ? 'success' : isDone ? 'neutral' : 'info'
                                }
                              />
                            </View>

                            <AppText style={styles.tripTime}>
                              {trip.bus_number || bus?.bus_number || 'Assigned bus'} ·{' '}
                              {trip.started_at
                                ? `Started ${new Date(trip.started_at).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}`
                                : 'Scheduled'}
                              {trip.current_stop_sequence !== undefined && isProgress
                                ? ` · Stop #${trip.current_stop_sequence}`
                                : ''}
                            </AppText>

                            <View style={styles.tripActions}>
                              {isScheduled ? (
                                <Pressable
                                  disabled={isBusy}
                                  onPress={() => void handleStartTrip(trip.id)}
                                  style={[styles.btnAction, styles.btnStart]}
                                >
                                  <SymbolView
                                    name={{
                                      ios: 'play.fill',
                                      android: 'play_arrow',
                                      web: 'play_arrow',
                                    }}
                                    size={15}
                                    tintColor={theme.tokens.actionPrimaryText}
                                  />
                                  <AppText style={styles.btnActionStartText}>Start trip</AppText>
                                </Pressable>
                              ) : null}

                              {isProgress ? (
                                <>
                                  <Pressable
                                    disabled={isBusy}
                                    onPress={() => void handleNextStop(trip.id)}
                                    style={[styles.btnAction, styles.btnSecondaryAction]}
                                  >
                                    <SymbolView
                                      name={{
                                        ios: 'mappin.and.ellipse',
                                        android: 'pin_drop',
                                        web: 'pin_drop',
                                      }}
                                      size={15}
                                      tintColor={theme.tokens.textPrimary}
                                    />
                                    <AppText style={styles.btnActionText}>Next stop</AppText>
                                  </Pressable>

                                  <Pressable
                                    disabled={isBusy}
                                    onPress={() => void handleEndTrip(trip.id)}
                                    style={[styles.btnAction, styles.btnDangerAction]}
                                  >
                                    <SymbolView
                                      name={{ ios: 'stop.fill', android: 'stop', web: 'stop' }}
                                      size={15}
                                      tintColor={theme.tokens.danger}
                                    />
                                    <AppText style={styles.btnDangerText}>End trip</AppText>
                                  </Pressable>
                                </>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <EmptyState
                      icon={{ ios: 'steeringwheel', android: 'drive_eta', web: 'drive_eta' }}
                      title="No trips assigned"
                      description="Contact your transport operator to assign scheduled shifts."
                    />
                  )}
                </View>

                <View style={styles.tripsSection}>
                  <SectionHeader title="Vehicle operations" />
                  <View style={styles.groupedSurface}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setReportType('inspection');
                        setReportError(null);
                        setReportModalVisible(true);
                      }}
                      style={styles.opRow}
                    >
                      <View style={styles.opIconBox}>
                        <SymbolView
                          name={{ ios: 'checklist', android: 'fact_check', web: 'fact_check' }}
                          size={17}
                          tintColor={theme.tokens.actionPrimary}
                        />
                      </View>
                      <View style={styles.opCopy}>
                        <AppText style={styles.opTitle}>Vehicle inspection</AppText>
                        <AppText style={styles.opSubtitle}>Submit pre-shift safety checklist</AppText>
                      </View>
                      <SymbolView
                        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                        size={14}
                        tintColor={theme.tokens.textMuted}
                      />
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setReportType('incident');
                        setReportError(null);
                        setReportModalVisible(true);
                      }}
                      style={[styles.opRow, styles.rowDivider]}
                    >
                      <View style={styles.opIconBox}>
                        <SymbolView
                          name={{
                            ios: 'exclamationmark.triangle',
                            android: 'warning',
                            web: 'warning',
                          }}
                          size={17}
                          tintColor={theme.tokens.warning}
                        />
                      </View>
                      <View style={styles.opCopy}>
                        <AppText style={styles.opTitle}>Report an issue</AppText>
                        <AppText style={styles.opSubtitle}>
                          Incident, breakdown, or route disruption
                        </AppText>
                      </View>
                      <SymbolView
                        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                        size={14}
                        tintColor={theme.tokens.textMuted}
                      />
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setFuelError(null);
                        setFuelModalVisible(true);
                      }}
                      style={[styles.opRow, styles.rowDivider]}
                    >
                      <View style={styles.opIconBox}>
                        <SymbolView
                          name={{ ios: 'fuelpump', android: 'local_gas_station', web: 'local_gas_station' }}
                          size={17}
                          tintColor={theme.tokens.textSecondary}
                        />
                      </View>
                      <View style={styles.opCopy}>
                        <AppText style={styles.opTitle}>Record fuel expense</AppText>
                        <AppText style={styles.opSubtitle}>
                          Log fuel &amp; odometer for this vehicle
                        </AppText>
                      </View>
                      <SymbolView
                        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                        size={14}
                        tintColor={theme.tokens.textMuted}
                      />
                    </Pressable>
                  </View>
                </View>

                {fuelExpenses.length > 0 ? (
                  <View style={styles.tripsSection}>
                    <SectionHeader title="Recent fuel expenses" />
                    <View style={styles.groupedSurface}>
                      {fuelExpenses.slice(0, 5).map((expense, index) => (
                        <View
                          key={expense.id}
                          style={[styles.ledgerRow, index > 0 && styles.rowDivider]}
                        >
                          <View style={styles.opCopy}>
                            <AppText style={styles.opTitle}>
                              {expense.bus_number || bus?.bus_number || 'Assigned bus'}
                            </AppText>
                            <AppText style={styles.opSubtitle}>
                              {expense.liters} L · {expense.odometer_km} km ·{' '}
                              {new Date(expense.occurred_at).toLocaleDateString()}
                            </AppText>
                          </View>
                          <AppText style={styles.ledgerAmount}>
                            Rs. {(expense.amount_minor / 100).toFixed(2)}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {reports.length > 0 ? (
                  <View style={styles.tripsSection}>
                    <SectionHeader title="Operational reports" />
                    <View style={styles.groupedSurface}>
                      {reports.slice(0, 8).map((report, index) => (
                        <View
                          key={report.id}
                          style={[styles.reportRow, index > 0 && styles.rowDivider]}
                        >
                          <View style={styles.sectionHeaderRow}>
                            <AppText style={styles.opTitle}>
                              {report.type.replaceAll('_', ' ')}
                            </AppText>
                            <StatusBadge label={report.status} tone="neutral" />
                          </View>
                          <AppText style={styles.opSubtitle}>
                            {report.bus_number || bus?.bus_number || 'Assigned vehicle'}
                            {report.created_at
                              ? ` · ${new Date(report.created_at).toLocaleString()}`
                              : ''}
                          </AppText>
                          {report.description ? (
                            <AppText style={styles.reportDesc}>{report.description}</AppText>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
        )}

        {currentTab === 'route' && (
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 90 }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={routeLoading}
                onRefresh={() => void loadRoute()}
                tintColor={theme.tokens.actionPrimary}
              />
            }
          >
            <SectionHeader title="Assigned route & stops" />

            {routeLoading && !routeInfo ? (
              <RouteListSkeleton count={2} />
            ) : routeInfo?.route ? (
              <>
                <View style={styles.busBanner}>
                  <AppText style={styles.routeHeaderName}>{routeInfo.route.name}</AppText>
                  {routeInfo.route.code ? (
                    <AppText style={styles.routeHeaderCode}>
                      Route {routeInfo.route.code}
                    </AppText>
                  ) : null}
                  <AppText style={styles.busReg}>
                    Bus {routeInfo.bus.bus_number} ({routeInfo.bus.registration_number})
                  </AppText>
                </View>

                <View style={styles.groupedSurface}>
                  <View style={styles.listPanelHeader}>
                    <AppText style={styles.opTitle}>
                      Ordered stops ({routeInfo.route.stops.length})
                    </AppText>
                  </View>
                  {routeInfo.route.stops.map((stop, idx) => (
                    <View key={stop.id} style={[styles.stopItem, styles.rowDivider]}>
                      <View style={styles.stopSequenceCircle}>
                        <AppText style={styles.stopSequenceText}>{stop.sequence ?? idx + 1}</AppText>
                      </View>
                      <View style={styles.opCopy}>
                        <AppText style={styles.opTitle}>{stop.name}</AppText>
                        {stop.latitude && stop.longitude ? (
                          <AppText style={styles.opSubtitle}>
                            {stop.latitude.toFixed(4)}, {stop.longitude.toFixed(4)}
                          </AppText>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <EmptyState
                icon={{ ios: 'map', android: 'map', web: 'map' }}
                title="No route assigned"
                description="Assigned route stops will appear here once scheduled by your operator."
              />
            )}
          </ScrollView>
        )}

        {currentTab === 'tickets' && (
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 90 }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={ticketsLoading}
                onRefresh={() => void loadTickets()}
                tintColor={theme.tokens.actionPrimary}
              />
            }
          >
            <SectionHeader
              title={`Validated tickets (${tickets.length})`}
              actionLabel="Refresh"
              onAction={() => void loadTickets()}
            />

            {ticketsLoading && tickets.length === 0 ? (
              <TransactionSkeleton count={4} />
            ) : tickets.length > 0 ? (
              <View style={styles.groupedSurface}>
                {tickets.map((tkt, idx) => (
                  <View key={tkt.id} style={[styles.ticketRow, idx > 0 && styles.rowDivider]}>
                    <View style={styles.opCopy}>
                      <View style={styles.ticketTopLine}>
                        <AppText style={styles.opTitle}>{tkt.passenger_name}</AppText>
                        <StatusBadge label="PAID" tone="success" />
                      </View>
                      <AppText style={styles.opSubtitle}>
                        {tkt.ticket_number} · {tkt.route_name}
                      </AppText>
                      {tkt.tapped_at ? (
                        <AppText style={styles.opSubtitle}>
                          {new Date(tkt.tapped_at).toLocaleTimeString()}
                        </AppText>
                      ) : null}
                    </View>
                    <AppText style={styles.ledgerAmount}>{tkt.fare_formatted}</AppText>
                  </View>
                ))}
              </View>
            ) : (
              <EmptyState
                icon={{ ios: 'ticket', android: 'receipt', web: 'receipt' }}
                title="No fare tickets yet"
                description="Passenger fares collected on your shift will appear here."
              />
            )}
          </ScrollView>
        )}

        {currentTab === 'account' && (
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 90 }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={profileLoading}
                onRefresh={() => void loadProfile()}
                tintColor={theme.tokens.actionPrimary}
              />
            }
          >
            <View style={styles.profileHeaderCard}>
              <View style={styles.profileAvatarLarge}>
                <AppText style={styles.profileAvatarText}>
                  {driverName.slice(0, 2).toUpperCase()}
                </AppText>
              </View>
              <View style={styles.profileMetaWrap}>
                <AppText style={styles.profileName}>{driverName}</AppText>
                <AppText style={styles.profileRole}>{companyName}</AppText>
              </View>
              <StatusBadge label="Active driver" tone="success" />
            </View>

            <View style={styles.groupedSurface}>
              <View style={styles.detailRow}>
                <AppText style={styles.detailLabel}>Email</AppText>
                <AppText style={styles.detailValue}>{driverEmail || '—'}</AppText>
              </View>
              <View style={[styles.detailRow, styles.rowDivider]}>
                <AppText style={styles.detailLabel}>Phone</AppText>
                <AppText style={styles.detailValue}>{driverPhone}</AppText>
              </View>
              <View style={[styles.detailRow, styles.rowDivider]}>
                <AppText style={styles.detailLabel}>License</AppText>
                <AppText style={styles.detailValue}>{licenseNumber}</AppText>
              </View>
              <View style={[styles.detailRow, styles.rowDivider]}>
                <AppText style={styles.detailLabel}>Assigned bus</AppText>
                <AppText style={styles.detailValue}>{bus?.bus_number || 'None'}</AppText>
              </View>
              <View style={[styles.detailRow, styles.rowDivider]}>
                <AppText style={styles.detailLabel}>Registration</AppText>
                <AppText style={styles.detailValue}>{bus?.registration_number || '—'}</AppText>
              </View>
            </View>

            <View style={styles.groupedSurface}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/security/mpin' as never)}
                style={styles.opRow}
              >
                <View style={styles.opIconBox}>
                  <SymbolView
                    name={{ ios: 'lock.shield.fill', android: 'security', web: 'security' }}
                    size={17}
                    tintColor={theme.tokens.actionPrimary}
                  />
                </View>
                <View style={styles.opCopy}>
                  <AppText style={styles.opTitle}>Security &amp; MPIN</AppText>
                  <AppText style={styles.opSubtitle}>Set or update your 4-digit MPIN</AppText>
                </View>
                <SymbolView
                  name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                  size={14}
                  tintColor={theme.tokens.textMuted}
                />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/support' as never)}
                style={[styles.opRow, styles.rowDivider]}
              >
                <View style={styles.opIconBox}>
                  <SymbolView
                    name={{
                      ios: 'questionmark.circle',
                      android: 'help_outline',
                      web: 'help_outline',
                    }}
                    size={17}
                    tintColor={theme.tokens.textSecondary}
                  />
                </View>
                <View style={styles.opCopy}>
                  <AppText style={styles.opTitle}>Help &amp; support</AppText>
                  <AppText style={styles.opSubtitle}>Contact Eyatra support team</AppText>
                </View>
                <SymbolView
                  name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                  size={14}
                  tintColor={theme.tokens.textMuted}
                />
              </Pressable>
            </View>

            <PrimaryButton
              title="Sign out"
              variant="outline"
              onPress={handleLogout}
            />
          </ScrollView>
        )}
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Pressable
          onPress={() => setCurrentTab('console')}
          style={styles.bottomTabItem}
        >
          <SymbolView
            name={{ ios: 'steeringwheel', android: 'drive_eta', web: 'drive_eta' }}
            size={21}
            tintColor={currentTab === 'console' ? theme.tokens.actionPrimary : theme.tokens.textMuted}
          />
          <AppText
            style={[
              styles.bottomTabText,
              currentTab === 'console' && styles.bottomTabTextActive,
            ]}
          >
            Shift
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setCurrentTab('route')}
          style={styles.bottomTabItem}
        >
          <SymbolView
            name={{ ios: 'map.fill', android: 'map', web: 'map' }}
            size={21}
            tintColor={currentTab === 'route' ? theme.tokens.actionPrimary : theme.tokens.textMuted}
          />
          <AppText
            style={[
              styles.bottomTabText,
              currentTab === 'route' && styles.bottomTabTextActive,
            ]}
          >
            Route
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show passenger fare QR"
          onPress={() => router.push('/driver/qr' as any)}
          style={styles.bottomTabItem}
        >
          <View style={styles.bottomQrPill}>
            <SymbolView
              name={{ ios: 'qrcode', android: 'qr_code', web: 'qr_code' }}
              size={22}
              tintColor={theme.tokens.actionPrimaryText}
            />
          </View>
          <AppText style={styles.bottomTabText}>QR Pass</AppText>
        </Pressable>

        <Pressable
          onPress={() => setCurrentTab('tickets')}
          style={styles.bottomTabItem}
        >
          <SymbolView
            name={{ ios: 'ticket.fill', android: 'receipt', web: 'receipt' }}
            size={21}
            tintColor={currentTab === 'tickets' ? theme.tokens.actionPrimary : theme.tokens.textMuted}
          />
          <AppText
            style={[
              styles.bottomTabText,
              currentTab === 'tickets' && styles.bottomTabTextActive,
            ]}
          >
            Tickets
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setCurrentTab('account')}
          style={styles.bottomTabItem}
        >
          <SymbolView
            name={{ ios: 'person.crop.circle.fill', android: 'account_circle', web: 'account_circle' }}
            size={21}
            tintColor={currentTab === 'account' ? theme.tokens.actionPrimary : theme.tokens.textMuted}
          />
          <AppText
            style={[
              styles.bottomTabText,
              currentTab === 'account' && styles.bottomTabTextActive,
            ]}
          >
            Account
          </AppText>
        </Pressable>
      </View>

      <Modal
        visible={reportModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => {
          Keyboard.dismiss();
          setReportModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalKeyboardArea}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <View style={styles.reportModalOverlay}>
              <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
              <ScrollView
                style={styles.reportModalScroll}
                contentContainerStyle={[
                  styles.reportModalContent,
                  { paddingBottom: Math.max(insets.bottom, Spacing.four) + Spacing.two },
                ]}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                automaticallyAdjustKeyboardInsets
              >
                <View style={styles.modalHandle} />
                <View style={styles.sectionHeaderRow}>
                  <AppText style={styles.reportModalTitle}>
                    {reportType === 'inspection' ? 'Vehicle inspection' : 'Operational report'}
                  </AppText>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      Keyboard.dismiss();
                      setReportModalVisible(false);
                    }}
                  >
                    <AppText style={styles.closeLink}>Close</AppText>
                  </Pressable>
                </View>

                <View style={styles.reportTypeChoices}>
                  {([
                    ['incident', 'Incident'],
                    ['vehicle_issue', 'Vehicle issue'],
                    ['route_disruption', 'Route disruption'],
                    ['inspection', 'Inspection'],
                  ] as const).map(([type, label]) => {
                    const selected = reportType === type;
                    return (
                      <Pressable
                        key={type}
                        onPress={() => setReportType(type)}
                        style={[styles.reportTypeChoice, selected && styles.reportTypeChoiceActive]}
                      >
                        <AppText
                          style={[
                            styles.reportTypeChoiceText,
                            selected && styles.reportTypeChoiceTextActive,
                          ]}
                        >
                          {label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {reportType === 'inspection' ? (
                  <View style={styles.checklistCard}>
                    {Object.entries(reportChecklist).map(([key, checked], index) => (
                      <View key={key} style={[styles.checklistRow, index > 0 && styles.rowDivider]}>
                        <AppText style={styles.checklistLabel}>{key.replaceAll('_', ' ')}</AppText>
                        <Switch
                          value={checked}
                          trackColor={{
                            false: theme.tokens.border,
                            true: theme.tokens.actionPrimary,
                          }}
                          onValueChange={(value) =>
                            setReportChecklist((current) => ({ ...current, [key]: value }))
                          }
                          accessibilityLabel={`${key.replaceAll('_', ' ')} inspection result`}
                        />
                      </View>
                    ))}
                  </View>
                ) : (
                  <>
                    <AppTextInput
                      style={styles.reportInput}
                      placeholder="Issue category (e.g. breakdown, safety)"
                      placeholderTextColor={theme.tokens.textMuted}
                      value={reportCategory}
                      onChangeText={setReportCategory}
                      accessibilityLabel="Operational report category"
                    />
                    <AppTextInput
                      style={[styles.reportInput, styles.reportDescriptionInput]}
                      placeholder="Describe what happened and where"
                      placeholderTextColor={theme.tokens.textMuted}
                      value={reportDescription}
                      onChangeText={setReportDescription}
                      multiline
                      accessibilityLabel="Operational report description"
                    />
                  </>
                )}

                {reportType === 'inspection' ? (
                  <AppTextInput
                    style={[styles.reportInput, styles.reportDescriptionInput]}
                    placeholder="Inspection notes or defects (optional)"
                    placeholderTextColor={theme.tokens.textMuted}
                    value={reportDescription}
                    onChangeText={setReportDescription}
                    multiline
                    accessibilityLabel="Inspection notes"
                  />
                ) : null}

                <AppTextInput
                  style={styles.reportInput}
                  placeholder="Odometer reading in km (optional)"
                  placeholderTextColor={theme.tokens.textMuted}
                  value={reportOdometer}
                  onChangeText={setReportOdometer}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Odometer reading in kilometres"
                />
                {reportError ? <StatusBanner tone="error" message={reportError} /> : null}
                <PrimaryButton
                  title="Submit report"
                  onPress={() => void submitOperationalReport()}
                  loading={reportSubmitting}
                />
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={fuelModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => {
          Keyboard.dismiss();
          setFuelModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalKeyboardArea}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <View style={styles.reportModalOverlay}>
              <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
              <ScrollView
                style={styles.reportModalScroll}
                contentContainerStyle={[
                  styles.reportModalContent,
                  { paddingBottom: Math.max(insets.bottom, Spacing.four) + Spacing.two },
                ]}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                automaticallyAdjustKeyboardInsets
              >
                <View style={styles.modalHandle} />
                <View style={styles.sectionHeaderRow}>
                  <AppText style={styles.reportModalTitle}>Record fuel expense</AppText>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      Keyboard.dismiss();
                      setFuelModalVisible(false);
                    }}
                  >
                    <AppText style={styles.closeLink}>Close</AppText>
                  </Pressable>
                </View>
                <AppText style={styles.reportModalHint}>
                  Assigned automatically to your active vehicle and verified against odometer history.
                </AppText>
                <AppTextInput
                  style={styles.reportInput}
                  placeholder="Amount in NPR"
                  placeholderTextColor={theme.tokens.textMuted}
                  value={fuelAmount}
                  onChangeText={setFuelAmount}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Fuel expense amount in rupees"
                />
                <AppTextInput
                  style={styles.reportInput}
                  placeholder="Fuel quantity in litres"
                  placeholderTextColor={theme.tokens.textMuted}
                  value={fuelLiters}
                  onChangeText={setFuelLiters}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Fuel quantity in litres"
                />
                <AppTextInput
                  style={styles.reportInput}
                  placeholder="Odometer in km"
                  placeholderTextColor={theme.tokens.textMuted}
                  value={fuelOdometer}
                  onChangeText={setFuelOdometer}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Fuel odometer in kilometres"
                />
                <AppTextInput
                  style={styles.reportInput}
                  placeholder="Fuel station (optional)"
                  placeholderTextColor={theme.tokens.textMuted}
                  value={fuelStation}
                  onChangeText={setFuelStation}
                  accessibilityLabel="Fuel station name"
                />
                {fuelError ? <StatusBanner tone="error" message={fuelError} /> : null}
                <PrimaryButton
                  title="Save fuel expense"
                  onPress={() => void submitFuelExpense()}
                  loading={fuelSubmitting}
                />
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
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
    pressed: {
      opacity: 0.85,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: tokens.border,
      backgroundColor: tokens.surfacePrimary,
      gap: Spacing.two,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two + 2,
      flex: 1,
    },
    headerTitleWrap: {
      flex: 1,
    },
    appBadge: {
      width: 36,
      height: 36,
      borderRadius: Radius.medium,
      backgroundColor: tokens.brandTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 16,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    headerSubtitle: {
      fontSize: 12,
      color: tokens.textSecondary,
      fontFamily: FontFamilies.regular,
    },
    headerRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    notificationButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.surfaceSecondary,
      position: 'relative',
    },
    notificationBadge: {
      position: 'absolute',
      top: -2,
      right: -2,
      minWidth: 16,
      height: 16,
      paddingHorizontal: 3,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.actionPrimary,
    },
    notificationBadgeText: {
      color: tokens.actionPrimaryText,
      fontSize: 9,
      fontFamily: FontFamilies.bold,
    },
    gpsPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: Radius.pill,
      backgroundColor: tokens.surfaceSecondary,
    },
    gpsPillLive: {
      backgroundColor: tokens.brandTint,
    },
    gpsDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: tokens.textMuted,
    },
    gpsDotLive: {
      backgroundColor: tokens.actionPrimary,
    },
    gpsPillText: {
      fontSize: 11,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textSecondary,
    },
    gpsPillTextLive: {
      color: tokens.actionPrimary,
    },
    avatarButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: tokens.surfaceSecondary,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
    },
    avatarText: {
      fontSize: 12,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    contentArea: {
      flex: 1,
    },
    scrollContent: {
      padding: Spacing.four,
      gap: Spacing.four,
    },
    busBanner: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      padding: Spacing.four,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      gap: 4,
    },
    busTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: Spacing.three,
    },
    busInfo: {
      flex: 1,
      gap: 2,
    },
    busLabel: {
      fontSize: 12,
      fontFamily: FontFamilies.medium,
      color: tokens.textSecondary,
    },
    busNumber: {
      fontSize: 20,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    busReg: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
      marginTop: 2,
    },
    posActionsRow: {
      flexDirection: 'row',
      gap: Spacing.three,
    },
    posPrimaryBtn: {
      flex: 1,
      backgroundColor: tokens.actionPrimary,
      borderRadius: Radius.large,
      padding: Spacing.three + 2,
      gap: Spacing.two + 2,
    },
    posSecondaryBtn: {
      flex: 1,
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      padding: Spacing.three + 2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      gap: Spacing.two + 2,
    },
    posTextWrap: {
      gap: 1,
    },
    posPrimaryTitle: {
      fontSize: 14,
      fontFamily: FontFamilies.bold,
      color: tokens.actionPrimaryText,
    },
    posPrimarySub: {
      fontSize: 11,
      fontFamily: FontFamilies.regular,
      color: 'rgba(255, 255, 255, 0.85)',
    },
    posSecondaryTitle: {
      fontSize: 14,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    posSecondarySub: {
      fontSize: 11,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
    },
    groupedSurface: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      overflow: 'hidden',
    },
    rowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    opRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three + 2,
      gap: Spacing.three,
    },
    opIconBox: {
      width: 34,
      height: 34,
      borderRadius: Radius.medium,
      backgroundColor: tokens.surfaceSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    opCopy: {
      flex: 1,
      gap: 2,
    },
    opTitle: {
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
      textTransform: 'capitalize',
    },
    opSubtitle: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
    },
    ledgerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: Spacing.three,
    },
    ledgerAmount: {
      fontSize: 14,
      fontFamily: FontFamilies.bold,
      fontVariant: ['tabular-nums'],
      color: tokens.textPrimary,
    },
    reportRow: {
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: 4,
    },
    reportDesc: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textPrimary,
      marginTop: 2,
    },
    tripsSection: {
      gap: Spacing.two + 2,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.two,
    },
    tripRow: {
      padding: Spacing.four,
      gap: Spacing.two + 2,
    },
    tripHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    routePill: {
      backgroundColor: tokens.brandTint,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: Radius.xs,
    },
    routePillText: {
      fontSize: 11,
      fontFamily: FontFamilies.bold,
      color: tokens.actionPrimary,
    },
    routeTitle: {
      fontSize: 15,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
      flex: 1,
    },
    tripTime: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
    },
    tripActions: {
      flexDirection: 'row',
      gap: Spacing.two,
      marginTop: 2,
    },
    btnAction: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: 42,
      borderRadius: Radius.medium,
    },
    btnStart: {
      backgroundColor: tokens.actionPrimary,
    },
    btnActionStartText: {
      fontSize: 13,
      fontFamily: FontFamilies.bold,
      color: tokens.actionPrimaryText,
    },
    btnSecondaryAction: {
      backgroundColor: tokens.surfaceSecondary,
      borderWidth: 1,
      borderColor: tokens.border,
    },
    btnActionText: {
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
    },
    btnDangerAction: {
      backgroundColor: tokens.dangerSoft,
    },
    btnDangerText: {
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
      color: tokens.danger,
    },
    routeHeaderName: {
      fontSize: 18,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    routeHeaderCode: {
      fontSize: 13,
      color: tokens.actionPrimary,
      fontFamily: FontFamilies.semiBold,
    },
    listPanelHeader: {
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
    },
    stopItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.three,
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
    },
    stopSequenceCircle: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: tokens.brandTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stopSequenceText: {
      fontSize: 12,
      fontFamily: FontFamilies.bold,
      fontVariant: ['tabular-nums'],
      color: tokens.actionPrimary,
    },
    ticketRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: Spacing.three,
    },
    ticketTopLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    profileHeaderCard: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      padding: Spacing.four,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      gap: Spacing.three,
    },
    profileAvatarLarge: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: tokens.brandTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    profileAvatarText: {
      fontSize: 18,
      fontFamily: FontFamilies.bold,
      color: tokens.actionPrimary,
    },
    profileMetaWrap: {
      flex: 1,
      gap: 2,
    },
    profileName: {
      fontSize: 17,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    profileRole: {
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
    },
    detailRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three + 2,
      gap: Spacing.three,
    },
    detailLabel: {
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      color: tokens.textSecondary,
    },
    detailValue: {
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
      textAlign: 'right',
      flexShrink: 1,
    },
    bottomBar: {
      flexDirection: 'row',
      backgroundColor: tokens.surfacePrimary,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
      overflow: 'visible',
      paddingTop: 8,
      paddingHorizontal: 6,
    },
    bottomTabItem: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'visible',
      gap: 3,
      paddingVertical: 2,
    },
    bottomQrPill: {
      width: 52,
      height: 52,
      borderRadius: 26,
      marginTop: -24,
      borderWidth: 3.5,
      borderColor: tokens.surfacePrimary,
      backgroundColor: tokens.actionPrimary,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.14,
      shadowRadius: 6,
      elevation: 4,
    },
    bottomTabText: {
      fontSize: 11,
      fontFamily: FontFamilies.medium,
      color: tokens.textMuted,
    },
    bottomTabTextActive: {
      color: tokens.actionPrimary,
      fontFamily: FontFamilies.semiBold,
    },
    reportModalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    modalKeyboardArea: {
      flex: 1,
    },
    reportModalScroll: {
      maxHeight: '90%',
    },
    reportModalContent: {
      gap: Spacing.three,
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
      borderTopLeftRadius: Radius.sheet,
      borderTopRightRadius: Radius.sheet,
      backgroundColor: tokens.surfacePrimary,
    },
    modalHandle: {
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: tokens.border,
      marginBottom: Spacing.one,
    },
    reportModalTitle: {
      color: tokens.textPrimary,
      fontSize: 18,
      fontFamily: FontFamilies.bold,
    },
    closeLink: {
      fontSize: 14,
      color: tokens.actionPrimary,
      fontFamily: FontFamilies.semiBold,
    },
    reportModalHint: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      lineHeight: 18,
    },
    reportTypeChoices: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.two,
    },
    reportTypeChoice: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
    },
    reportTypeChoiceActive: {
      backgroundColor: tokens.actionPrimary,
      borderColor: tokens.actionPrimary,
    },
    reportTypeChoiceText: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.semiBold,
    },
    reportTypeChoiceTextActive: {
      color: tokens.actionPrimaryText,
    },
    checklistCard: {
      paddingHorizontal: Spacing.four,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      borderRadius: Radius.medium,
      backgroundColor: tokens.surfaceSecondary,
    },
    checklistRow: {
      minHeight: 46,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    checklistLabel: {
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      textTransform: 'capitalize',
    },
    reportInput: {
      minHeight: 46,
      paddingHorizontal: Spacing.md,
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: tokens.border,
      color: tokens.textPrimary,
      backgroundColor: tokens.surfaceSecondary,
      fontSize: 14,
      fontFamily: FontFamilies.regular,
    },
    reportDescriptionInput: {
      minHeight: 92,
      paddingTop: Spacing.md,
      textAlignVertical: 'top',
    },
  });
}
