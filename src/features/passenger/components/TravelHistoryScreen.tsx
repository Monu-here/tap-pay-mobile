import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { AppText } from '@/components/typography/app-text';
import { TransactionSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { getTravelHistory, type TravelRecord } from '@/features/passenger/services/passengerApi';

type TravelHistoryScreenProps = {
  onBack?: () => void;
};

function getStatusTone(status: string): StatusTone {
  switch (status.toLowerCase()) {
    case 'completed':
    case 'paid':
      return 'success';
    case 'pending':
      return 'warning';
    case 'failed':
    case 'cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();

  if (isToday) return `Today, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  if (isYesterday) return `Yesterday, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

function groupTripsByDate(trips: TravelRecord[]): { label: string; trips: TravelRecord[] }[] {
  const groups: Record<string, TravelRecord[]> = {};
  for (const trip of trips) {
    const d = trip.boarded_at ? new Date(trip.boarded_at) : null;
    const now = new Date();
    let label: string;
    if (!d) {
      label = 'Recent';
    } else {
      const isToday = d.toDateString() === now.toDateString();
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      const isYesterday = d.toDateString() === yesterday.toDateString();
      if (isToday) label = 'Today';
      else if (isYesterday) label = 'Yesterday';
      else label = d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    }
    if (!groups[label]) groups[label] = [];
    groups[label].push(trip);
  }
  return Object.entries(groups).map(([label, grpTrips]) => ({ label, trips: grpTrips }));
}

function formatFare(formatted: string | null, minor: number): string {
  if (formatted) return formatted;
  return `NPR ${(minor / 100).toFixed(2)}`;
}

export function TravelHistoryScreen({ onBack = () => router.back() }: TravelHistoryScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  const [trips, setTrips] = useState<TravelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTrips = useCallback(async (page = 1, isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await getTravelHistory(page);
      if (result.ok && result.data) setTrips(result.data.travel_records || []);
      else setError(result.message || 'Travel history could not be loaded.');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Travel history could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void loadTrips());
    return () => cancelAnimationFrame(frame);
  }, [loadTrips]);

  const grouped = groupTripsByDate(trips);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="My Trips"
        subtitle="Travel history & receipts"
        backButton={{ onPress: onBack }}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadTrips(1, true)}
            tintColor={theme.actionPrimary}
          />
        }
      >
        {loading && !refreshing ? <TransactionSkeleton count={4} /> : null}

        {error && !loading ? (
          <StatusBanner
            tone="error"
            title="Could not load trips"
            message={error}
            actionLabel="Retry"
            onAction={() => void loadTrips()}
          />
        ) : null}

        {!loading && !error && trips.length === 0 ? (
          <EmptyState
            icon={{ ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' }}
            title="No trips yet"
            description="Scan a driver QR to pay your fare. Every journey receipt will appear here."
            actionLabel="Scan & Pay"
            onAction={() => router.push('/(tabs)/scan' as any)}
          />
        ) : null}

        {!loading && !error && grouped.map(({ label, trips: groupTrips }) => (
          <View key={label} style={styles.group}>
            <AppText style={[styles.groupLabel, { color: theme.textMuted }]}>{label}</AppText>

            <View
              style={[
                styles.groupCard,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
              ]}
            >
              {groupTrips.map((trip, idx) => (
                <Pressable
                  key={trip.travel_uid || trip.id}
                  onPress={() => router.push(`/travel/${trip.travel_uid}` as any)}
                  style={({ pressed }) => [
                    styles.tripRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.border,
                    },
                    pressed && { backgroundColor: theme.surfaceSecondary },
                  ]}
                >
                  <View style={[styles.tripIconBox, { backgroundColor: theme.brandSoft }]}>
                    <SymbolView
                      name={{ ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' }}
                      size={IconSizes.small}
                      tintColor={theme.actionPrimary}
                    />
                  </View>

                  <View style={styles.tripInfo}>
                    <AppText style={[styles.tripRoute, { color: theme.text }]} numberOfLines={1}>
                      {trip.route_name || 'Bus Journey'}
                    </AppText>
                    {trip.boarding_stop || trip.exit_stop ? (
                      <AppText style={[styles.tripStops, { color: theme.textSecondary }]} numberOfLines={1}>
                        {trip.boarding_stop && trip.exit_stop
                          ? `${trip.boarding_stop} → ${trip.exit_stop}`
                          : trip.boarding_stop || trip.exit_stop}
                      </AppText>
                    ) : trip.bus_number ? (
                      <AppText style={[styles.tripStops, { color: theme.textSecondary }]}>
                        Bus {trip.bus_number}
                      </AppText>
                    ) : null}
                    <AppText style={[styles.tripTime, { color: theme.textMuted }]}>
                      {formatDate(trip.boarded_at)}
                    </AppText>
                  </View>

                  <View style={styles.tripRight}>
                    <AppText style={[styles.tripFare, { color: theme.text }]}>
                      {formatFare(trip.fare_formatted, trip.fare_minor)}
                    </AppText>
                    <StatusBadge
                      label={trip.status.charAt(0).toUpperCase() + trip.status.slice(1)}
                      tone={getStatusTone(trip.status)}
                    />
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 18,
  },
  group: {
    gap: 8,
  },
  groupLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
    letterSpacing: 0.4,
    paddingHorizontal: 4,
  },
  groupCard: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  tripIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tripInfo: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  tripRoute: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  tripStops: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  tripTime: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
    marginTop: 1,
  },
  tripRight: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  tripFare: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
