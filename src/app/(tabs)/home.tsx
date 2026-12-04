import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import * as Location from 'expo-location';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { DashboardSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { AddMoneyModal } from '@/features/passenger/components/AddMoneyModal';
import {
  getDashboard,
  getUnreadNotificationCount,
  type DashboardData,
  type WalletTransaction,
} from '@/features/passenger/services/passengerApi';
import { getSession } from '@/features/auth/session';
import {
  getNearbyBuses,
  type PublicNearbyBus,
} from '@/features/transit/services/transitApi';

type QuickActionItem = {
  label: string;
  icon: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
  onPress: () => void;
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const session = getSession();

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [nearbyBuses, setNearbyBuses] = useState<PublicNearbyBus[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(true);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [locationPermissionGranted, setLocationPermissionGranted] = useState<boolean | null>(null);
  const [locationCanAskAgain, setLocationCanAskAgain] = useState(true);
  const nearbyLastRequestedAt = useRef(0);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [busSearchQuery, setBusSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [addMoneyVisible, setAddMoneyVisible] = useState(false);

  const loadNearbyBuses = useCallback(async (_force = false, requestPermission = false) => {
    nearbyLastRequestedAt.current = Date.now();
    setNearbyLoading(true);
    setNearbyError(null);

    try {
      const permission = requestPermission
        ? await Location.requestForegroundPermissionsAsync()
        : await Location.getForegroundPermissionsAsync();
      setLocationPermissionGranted(permission.granted);
      setLocationCanAskAgain(permission.canAskAgain);

      if (!permission.granted) {
        setNearbyBuses([]);
        setNearbyError('Allow location access to see buses near you.');
        return;
      }
      if (!(await Location.hasServicesEnabledAsync())) {
        setNearbyBuses([]);
        setNearbyError('Location services are turned off. Enable GPS to find nearby buses.');
        return;
      }

      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const result = await getNearbyBuses(
        current.coords.latitude,
        current.coords.longitude,
        5,
      );
      if (!result.ok || !result.data) {
        setNearbyBuses([]);
        setNearbyError(result.message || 'Nearby bus information is unavailable right now.');
        return;
      }
      setNearbyBuses(result.data.buses);
    } catch (loadError) {
      setNearbyError(
        loadError instanceof Error
          ? loadError.message
          : 'Unable to retrieve nearby buses. Check your location and connection.',
      );
    } finally {
      setNearbyLoading(false);
    }
  }, []);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [dashRes, notifRes] = await Promise.allSettled([
        getDashboard(),
        getUnreadNotificationCount(),
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value.ok && dashRes.value.data) {
        setDashboard(dashRes.value.data);
        setDashboardError(null);
      } else {
        setDashboardError(
          dashRes.status === 'fulfilled'
            ? dashRes.value.message || 'Unable to load your dashboard.'
            : dashRes.reason instanceof Error
              ? dashRes.reason.message
              : 'Unable to load your dashboard.',
        );
      }
      if (notifRes.status === 'fulfilled' && notifRes.value.ok && notifRes.value.data) {
        setUnreadNotifications(notifRes.value.data.unread_count);
      }
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : 'Unable to load your dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const refreshAfterPayment = useCallback(() => fetchData(true), [fetchData]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void fetchData();
      void loadNearbyBuses(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [fetchData, loadNearbyBuses]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void fetchData(true);
        void loadNearbyBuses();
      }
    });
    return () => subscription.remove();
  }, [fetchData, loadNearbyBuses]);

  const handleRefresh = useCallback(() => {
    void fetchData(true);
    void loadNearbyBuses(true);
  }, [fetchData, loadNearbyBuses]);

  const userName =
    session.user?.name || (dashboard?.user as { name?: string } | undefined)?.name || 'Passenger';
  const userType = session.user?.type || (dashboard?.user as { type?: string } | undefined)?.type;
  const isPrivileged =
    userType === 'super_admin' ||
    userType === 'company_admin' ||
    userType === 'driver';

  const firstName = userName.split(' ')[0];
  const initial = (firstName.charAt(0) || 'G').toUpperCase();

  const formatNpr = (formatted?: string | null, minor?: number): string => {
    if (formatted) {
      if (formatted.startsWith('NPR') || formatted.startsWith('Rs.')) return formatted;
      return `NPR ${formatted}`;
    }
    if (typeof minor === 'number') {
      return `NPR ${(minor / 100).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    return 'NPR 0.00';
  };

  const searchBuses = () => {
    const query = busSearchQuery.trim();
    if (!query) return;
    router.push({
      pathname: '/(tabs)/transit',
      params: { query },
    } as any);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const primaryCard = dashboard?.primary_card ?? null;
  const cardNumberText = primaryCard
    ? primaryCard.masked_code ||
      (primaryCard.last_four
        ? `•••• •••• ${primaryCard.last_four}`
        : primaryCard.card_uid || primaryCard.uid || 'Transit Card Linked')
    : 'Link an NFC transit card';

  const quickActions: QuickActionItem[] = [
    {
      label: 'My QR',
      icon: { ios: 'qrcode', android: 'qr_code', web: 'qr_code' },
      onPress: () => router.push('/passenger/qr' as any),
    },
    {
      label: 'Live Map',
      icon: { ios: 'location.north.line', android: 'near_me', web: 'near_me' },
      onPress: () => router.push('/passenger/tracking' as any),
    },
    {
      label: 'Routes',
      icon: { ios: 'map', android: 'map', web: 'map' },
      onPress: () => router.push('/(tabs)/transit' as any),
    },
    {
      label: 'Transit Card',
      icon: { ios: 'creditcard', android: 'credit_card', web: 'credit_card' },
      onPress: () => router.push('/(tabs)/cards' as any),
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + 10,
            backgroundColor: theme.surfacePrimary,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View style={styles.headerTopRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            onPress={() => router.push('/(tabs)/profile' as any)}
            style={styles.userButton}
          >
            <View style={[styles.avatar, { backgroundColor: theme.brandSoft }]}>
              <AppText style={[styles.avatarText, { color: theme.brandText }]}>{initial}</AppText>
            </View>
            <View style={styles.greetingWrap}>
              <AppText style={[styles.greetingText, { color: theme.textMuted }]}>
                {getGreeting()}
              </AppText>
              <AppText style={[styles.userNameText, { color: theme.text }]} numberOfLines={1}>
                {firstName}
              </AppText>
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => router.push('/notifications' as any)}
            style={[
              styles.notifButton,
              { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
            ]}
            hitSlop={8}
          >
            <SymbolView
              name={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
              size={IconSizes.medium}
              tintColor={theme.text}
            />
            {unreadNotifications > 0 ? (
              <View style={[styles.notifBadge, { backgroundColor: theme.actionPrimary }]}>
                <AppText style={styles.notifBadgeText}>
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Search Bar */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
          ]}
        >
          <SymbolView
            name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
            size={IconSizes.small}
            tintColor={theme.textMuted}
          />
          <AppTextInput
            accessibilityLabel="Search buses and routes"
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search buses, stops, or routes"
            placeholderTextColor={theme.textMuted}
            value={busSearchQuery}
            onChangeText={setBusSearchQuery}
            onSubmitEditing={searchBuses}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {busSearchQuery.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setBusSearchQuery('')}
              hitSlop={6}
            >
              <SymbolView
                name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                size={IconSizes.small}
                tintColor={theme.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.actionPrimary}
          />
        }
      >
        {loading && !refreshing && !dashboard ? (
          <DashboardSkeleton />
        ) : (
          <>
            {dashboardError ? (
              <StatusBanner
                tone="error"
                message={dashboardError}
                actionLabel="Retry"
                onAction={() => void fetchData(true)}
              />
            ) : null}

            {/* Privileged Role Switcher */}
            {isPrivileged ? (
              <Pressable
                onPress={() => {
                  if (userType === 'super_admin') router.push('/portal/admin' as any);
                  else if (userType === 'company_admin') router.push('/portal/company' as any);
                  else if (userType === 'driver') router.push('/portal/driver' as any);
                }}
                style={[
                  styles.portalRow,
                  { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                ]}
              >
                <SymbolView
                  name={{ ios: 'shield.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' }}
                  size={IconSizes.medium}
                  tintColor={theme.actionPrimary}
                />
                <AppText style={[styles.portalRowText, { color: theme.text }]}>
                  Open{' '}
                  {userType === 'super_admin'
                    ? 'Super Admin'
                    : userType === 'company_admin'
                      ? 'Company Fleet'
                      : 'Driver'}{' '}
                  Portal
                </AppText>
                <SymbolView
                  name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                  size={IconSizes.xs}
                  tintColor={theme.textMuted}
                />
              </Pressable>
            ) : null}

            {/* Gantbya Pay Transit & Wallet Card */}
            <View
              style={[
                styles.transitCard,
                { backgroundColor: theme.isDark ? '#0B462E' : '#0B5E3C' },
              ]}
            >
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardBrandGroup}>
                  <AppText style={styles.cardBrandTitle}>GANTBYA PAY</AppText>
                  <AppText style={styles.cardSubtitle} numberOfLines={1}>
                    {primaryCard?.label || 'Wallet & Transit Card'}
                  </AppText>
                </View>

                <View style={styles.cardHeaderRight}>
                  {primaryCard ? (
                    <View style={styles.cardStatusPill}>
                      <View
                        style={[
                          styles.cardStatusDot,
                          {
                            backgroundColor:
                              primaryCard.status === 'active' ? '#4ADE80' : '#CBD5E1',
                          },
                        ]}
                      />
                      <AppText style={styles.cardStatusText}>
                        {(primaryCard.status_label || primaryCard.status || 'Active').toUpperCase()}
                      </AppText>
                    </View>
                  ) : null}
                  <View style={styles.cardChip}>
                    <View style={styles.cardChipLineH} />
                    <View style={styles.cardChipLineV} />
                  </View>
                </View>
              </View>

              <View style={styles.cardBalanceBlock}>
                <View style={styles.walletTopRow}>
                  <AppText style={styles.cardBalanceLabel}>Available Balance</AppText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={balanceVisible ? 'Hide balance' : 'Show balance'}
                    onPress={() => setBalanceVisible((prev) => !prev)}
                    hitSlop={10}
                  >
                    <SymbolView
                      name={{
                        ios: balanceVisible ? 'eye' : 'eye.slash',
                        android: balanceVisible ? 'visibility' : 'visibility_off',
                        web: balanceVisible ? 'visibility' : 'visibility_off',
                      }}
                      size={IconSizes.small}
                      tintColor="rgba(255,255,255,0.82)"
                    />
                  </Pressable>
                </View>

                <AppText style={styles.cardBalanceAmount} numberOfLines={1}>
                  {balanceVisible
                    ? formatNpr(dashboard?.wallet.balance_formatted, dashboard?.wallet.balance_minor)
                    : 'NPR ••••••'}
                </AppText>
              </View>

              <View style={styles.cardFooterRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Manage transit card"
                  onPress={() => router.push('/(tabs)/cards' as any)}
                  style={({ pressed }) => [styles.cardNumberBtn, pressed && styles.pressed]}
                  hitSlop={6}
                >
                  <SymbolView
                    name={{
                      ios: primaryCard ? 'wave.3.right' : 'creditcard',
                      android: primaryCard ? 'nfc' : 'credit_card',
                      web: primaryCard ? 'nfc' : 'credit_card',
                    }}
                    size={IconSizes.small}
                    tintColor="rgba(255,255,255,0.88)"
                  />
                  <AppText style={styles.cardNumberText} numberOfLines={1}>
                    {cardNumberText}
                  </AppText>
                  <SymbolView
                    name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                    size={12}
                    tintColor="rgba(255,255,255,0.72)"
                  />
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Top up wallet"
                  onPress={() => setAddMoneyVisible(true)}
                  style={({ pressed }) => [styles.cardTopUpBtn, pressed && styles.pressed]}
                >
                  <SymbolView
                    name={{ ios: 'plus', android: 'add', web: 'add' }}
                    size={14}
                    tintColor="#0B5E3C"
                  />
                  <AppText style={styles.cardTopUpText}>Top Up</AppText>
                </Pressable>
              </View>
            </View>

            {/* Quick Actions Strip */}
            <View style={styles.quickActionsRow}>
              {quickActions.map((item) => (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  onPress={item.onPress}
                  style={({ pressed }) => [styles.quickActionItem, pressed && styles.pressed]}
                >
                  <View
                    style={[
                      styles.quickActionCircle,
                      { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                    ]}
                  >
                    <SymbolView
                      name={item.icon}
                      size={IconSizes.medium}
                      tintColor={theme.actionPrimary}
                    />
                  </View>
                  <AppText style={[styles.quickActionLabel, { color: theme.text }]} numberOfLines={1}>
                    {item.label}
                  </AppText>
                </Pressable>
              ))}
            </View>

            {/* Nearby Buses */}
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Nearby buses"
                actionLabel="Full map"
                onAction={() => router.push('/passenger/tracking' as any)}
              />

              {nearbyLoading ? (
                <View
                  style={[
                    styles.inlineLoadingRow,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  <ActivityIndicator size="small" color={theme.actionPrimary} />
                  <AppText style={[styles.inlineLoadingText, { color: theme.textSecondary }]}>
                    Finding buses near your location…
                  </AppText>
                </View>
              ) : nearbyError ? (
                <StatusBanner
                  tone="neutral"
                  message={nearbyError}
                  actionLabel={
                    locationPermissionGranted === false && !locationCanAskAgain
                      ? 'Settings'
                      : locationPermissionGranted === true
                        ? 'Retry'
                        : 'Enable'
                  }
                  onAction={() => {
                    if (locationPermissionGranted === false && !locationCanAskAgain) {
                      void Linking.openSettings();
                    } else {
                      void loadNearbyBuses(true, locationPermissionGranted !== true);
                    }
                  }}
                />
              ) : nearbyBuses.length > 0 ? (
                <View
                  style={[
                    styles.listContainer,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  {nearbyBuses.slice(0, 4).map((bus, idx) => (
                    <Pressable
                      key={bus.bus_id}
                      onPress={() => router.push('/passenger/tracking' as any)}
                      style={({ pressed }) => [
                        styles.listRow,
                        idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                        pressed && { backgroundColor: theme.surfaceSecondary },
                      ]}
                    >
                      <View style={[styles.rowIconBox, { backgroundColor: theme.brandSoft }]}>
                        <SymbolView
                          name={{ ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' }}
                          size={IconSizes.small}
                          tintColor={theme.actionPrimary}
                        />
                      </View>
                      <View style={styles.rowBody}>
                        <View style={styles.busTopRow}>
                          <AppText style={[styles.rowTitle, { color: theme.text }]}>
                            Bus {bus.bus_number}
                          </AppText>
                          {typeof bus.distance_km === 'number' ? (
                            <AppText style={[styles.distanceText, { color: theme.textMuted }]}>
                              {bus.distance_km.toFixed(1)} km
                            </AppText>
                          ) : null}
                        </View>
                        <AppText style={[styles.rowSub, { color: theme.textSecondary }]} numberOfLines={1}>
                          {bus.route.name || 'Active route'}
                          {bus.route.destination ? ` → ${bus.route.destination}` : ''}
                        </AppText>
                      </View>
                      <SymbolView
                        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                        size={IconSizes.xs}
                        tintColor={theme.textMuted}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <EmptyState
                  icon={{ ios: 'bus', android: 'directions_bus', web: 'directions_bus' }}
                  title="No nearby buses"
                  description="No active buses found within 5 km of your location."
                  actionLabel="Browse routes"
                  onAction={() => router.push('/(tabs)/transit' as any)}
                />
              )}
            </View>

            {/* Recent Activity */}
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Recent activity"
                actionLabel="See all"
                onAction={() => router.push('/(tabs)/wallet' as any)}
              />

              {dashboard?.recent_transactions && dashboard.recent_transactions.length > 0 ? (
                <View
                  style={[
                    styles.listContainer,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  {dashboard.recent_transactions.slice(0, 4).map((txn: WalletTransaction, idx) => {
                    const isCredit = txn.direction === 'credit';
                    return (
                      <Pressable
                        key={txn.reference}
                        onPress={() => router.push(`/wallet/transaction/${txn.reference}` as any)}
                        style={({ pressed }) => [
                          styles.listRow,
                          idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                          pressed && { backgroundColor: theme.surfaceSecondary },
                        ]}
                      >
                        <View
                          style={[
                            styles.rowIconBox,
                            { backgroundColor: isCredit ? theme.successSoft : theme.surfaceSecondary },
                          ]}
                        >
                          <SymbolView
                            name={{
                              ios: isCredit ? 'arrow.down.left' : 'arrow.up.right',
                              android: isCredit ? 'arrow_downward' : 'arrow_upward',
                              web: isCredit ? 'arrow_downward' : 'arrow_upward',
                            }}
                            size={IconSizes.small}
                            tintColor={isCredit ? theme.success : theme.textSecondary}
                          />
                        </View>
                        <View style={styles.rowBody}>
                          <AppText style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                            {txn.description || txn.type}
                          </AppText>
                          <AppText style={[styles.rowSub, { color: theme.textMuted }]} numberOfLines={1}>
                            {txn.reference}
                          </AppText>
                        </View>
                        <AppText
                          style={[
                            styles.txnAmount,
                            { color: isCredit ? theme.success : theme.text },
                          ]}
                        >
                          {isCredit ? '+' : '-'}NPR {(txn.amount_minor / 100).toFixed(2)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <EmptyState
                  icon={{ ios: 'clock', android: 'history', web: 'history' }}
                  title="No activity yet"
                  description="Your bus fare payments and wallet top-ups will appear here."
                />
              )}
            </View>
          </>
        )}
      </ScrollView>

      <AddMoneyModal
        visible={addMoneyVisible}
        wallet={dashboard?.wallet ?? null}
        onClose={() => setAddMoneyVisible(false)}
        onPaymentVerified={refreshAfterPayment}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  userButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
  },
  greetingWrap: {
    flex: 1,
  },
  greetingText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  userNameText: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
    letterSpacing: -0.2,
  },
  notifButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    borderRadius: 7,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontFamily: FontFamilies.bold,
    fontSize: 9,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 22,
  },
  portalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  portalRowText: {
    flex: 1,
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  transitCard: {
    borderRadius: Radius.large,
    padding: 18,
    gap: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardBrandGroup: {
    flex: 1,
    gap: 2,
  },
  cardBrandTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.78)',
  },
  cardSubtitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  cardStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  cardStatusText: {
    fontFamily: FontFamilies.bold,
    fontSize: 10,
    letterSpacing: 0.4,
    color: '#FFFFFF',
  },
  cardChip: {
    width: 32,
    height: 22,
    borderRadius: 5,
    backgroundColor: '#D1D5DB',
    position: 'relative',
    overflow: 'hidden',
  },
  cardChipLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 10,
    height: 1,
    backgroundColor: 'rgba(15,23,42,0.28)',
  },
  cardChipLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 11,
    width: 1,
    backgroundColor: 'rgba(15,23,42,0.28)',
  },
  cardBalanceBlock: {
    gap: 4,
  },
  walletTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardBalanceLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
  },
  cardBalanceAmount: {
    fontFamily: FontFamilies.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    color: '#FFFFFF',
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  cardNumberBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  cardNumberText: {
    flexShrink: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
    color: 'rgba(255,255,255,0.92)',
  },
  cardTopUpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radius.pill,
  },
  cardTopUpText: {
    fontFamily: FontFamilies.bold,
    fontSize: 12,
    color: '#0B5E3C',
  },
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  quickActionItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  quickActionCircle: {
    width: 48,
    height: 48,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  sectionBlock: {
    gap: 10,
  },
  inlineLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inlineLoadingText: {
    fontSize: 13,
  },
  listContainer: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  busTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  distanceText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rowSub: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  txnAmount: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
});
