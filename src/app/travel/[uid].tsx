import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { AppText } from '@/components/typography/app-text';
import { TransactionSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { getTravelRecord } from '@/features/passenger/services/passengerApi';
import { useTheme } from '@/hooks/use-theme';

export default function TravelDetailScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { uid } = useLocalSearchParams<{ uid: string }>();

  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    (async () => {
      setLoading(true);
      try {
        const res = await getTravelRecord(uid);
        if (res.ok && res.data) {
          setRecord(res.data.travel_record);
        } else {
          setError(res.message || 'Travel record not found.');
        }
      } catch {
        setError('Network error fetching receipt.');
      } finally {
        setLoading(false);
      }
    })();
  }, [uid]);

  const fareMinor = record?.fare_minor ?? record?.fare?.amount_minor ?? 0;
  const fareFormatted = record?.fare?.formatted ?? `Rs. ${(fareMinor / 100).toFixed(2)}`;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader title="Journey Receipt" />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
      >
        {loading ? (
          <TransactionSkeleton count={1} />
        ) : error ? (
          <StatusBanner tone="error" message={error} />
        ) : record ? (
          <View
            style={[
              styles.receiptContainer,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <View style={styles.ticketTop}>
              <View style={[styles.iconCircle, { backgroundColor: theme.brandSoft }]}>
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                  size={IconSizes.large}
                  tintColor={theme.actionPrimary}
                />
              </View>
              <AppText style={[styles.paidTitle, { color: theme.textSecondary }]}>
                Transit fare paid
              </AppText>
              <AppText style={[styles.amountLarge, { color: theme.text }]}>
                {fareFormatted}
              </AppText>
              <StatusBadge
                label={record.status?.toUpperCase() || 'COMPLETED'}
                tone="success"
              />
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.ticketBody}>
              <ReceiptRow label="Route" value={record.route?.name || record.route_name || 'Transit Route'} />
              <ReceiptRow label="Bus Number" value={record.bus?.bus_number || record.bus_number || 'Standard Bus'} />
              <ReceiptRow label="Operator" value={record.company?.name || record.company_name || 'Nepal Public Transit'} />
              <ReceiptRow label="From" value={record.boarding_stop?.name || record.boarding_stop || 'Origin'} />
              <ReceiptRow label="To" value={record.exit_stop?.name || record.exit_stop || 'Destination'} />
              {record.distance_km ? (
                <ReceiptRow label="Distance" value={`${record.distance_km} km`} />
              ) : null}
              {record.boarded_at ? (
                <ReceiptRow label="Boarded At" value={new Date(record.boarded_at).toLocaleString()} />
              ) : null}
              <View style={[styles.uidDivider, { borderTopColor: theme.border }]}>
                <ReceiptRow label="Travel UID" value={record.travel_uid || uid} mono />
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function ReceiptRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <AppText style={[styles.label, { color: theme.textMuted }]}>{label}</AppText>
      <AppText
        style={[
          styles.value,
          { color: mono ? theme.textSecondary : theme.text },
          mono && styles.mono,
        ]}
      >
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 16,
  },
  receiptContainer: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  ticketTop: {
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  paidTitle: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  amountLarge: {
    fontFamily: FontFamilies.bold,
    fontSize: 30,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  ticketBody: {
    padding: 20,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  label: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    flex: 1,
  },
  value: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'right',
    flex: 1.4,
  },
  uidDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    marginTop: 4,
  },
  mono: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
