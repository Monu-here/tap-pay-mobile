import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { RewardsSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import {
  getRewardTransactions,
  getRewardsDashboard,
  type RewardTransaction,
  type RewardsDashboard,
} from '@/features/passenger/services/passengerApi';
import { useTheme } from '@/hooks/use-theme';

function transactionLabel(transaction: RewardTransaction): string {
  if (transaction.type === 'earn') return 'Fare reward earned';
  if (transaction.type === 'conversion') return 'Converted to wallet';
  if (transaction.type === 'adjustment') return 'Reward balance adjustment';
  if (transaction.type === 'expiry') return 'Points expired';
  if (transaction.type === 'reversal') return 'Reward reversed';
  return 'Points redeemed';
}

export default function PassengerRewardsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [dashboard, setDashboard] = useState<RewardsDashboard | null>(null);
  const [transactions, setTransactions] = useState<RewardTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRewards = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [balanceResult, historyResult] = await Promise.all([
        getRewardsDashboard(),
        getRewardTransactions(30),
      ]);
      if (!balanceResult.ok || !historyResult.ok) {
        setError(balanceResult.ok ? historyResult.message : balanceResult.message);
        return;
      }
      setDashboard(balanceResult.data);
      setTransactions(historyResult.data.transactions);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load rewards.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRewards();
    }, [loadRewards]),
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="Rewards"
        subtitle="Earn points on eligible QR fares"
        backButton={{ accessibilityLabel: 'Back to wallet', fallbackHref: '/(tabs)/wallet' }}
      />

      {loading && !dashboard ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
          <RewardsSkeleton />
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadRewards(true)}
              tintColor={theme.actionPrimary}
            />
          }
        >
          {error ? (
            <StatusBanner
              tone="error"
              message={error}
              actionLabel="Retry"
              onAction={() => void loadRewards(true)}
            />
          ) : null}

          <View
            style={[
              styles.balanceCard,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <View style={styles.balanceHeading}>
              <View style={[styles.iconBox, { backgroundColor: theme.brandSoft }]}>
                <SymbolView
                  name={{ ios: 'gift', android: 'redeem', web: 'redeem' }}
                  size={IconSizes.medium}
                  tintColor={theme.actionPrimary}
                />
              </View>
              <AppText style={[styles.balanceLabel, { color: theme.textSecondary }]}>
                Available reward points
              </AppText>
            </View>
            <AppText style={[styles.points, { color: theme.text }]}>
              {(dashboard?.available_points ?? 0).toLocaleString()}
            </AppText>
            <AppText style={[styles.equivalent, { color: theme.textSecondary }]}>
              Worth {dashboard?.equivalent_npr_formatted ?? 'Rs. 0.00'} in your wallet
            </AppText>

            <View style={[styles.rateBox, { backgroundColor: theme.surfaceSecondary }]}>
              <AppText style={[styles.rateText, { color: theme.textSecondary }]}>
                {dashboard?.points_per_npr ?? 100} points = NPR 1.00
              </AppText>
              <AppText style={[styles.rateText, { color: theme.textMuted }]}>
                Minimum conversion: {dashboard?.minimum_conversion_points ?? 1} points
              </AppText>
            </View>

            {!dashboard?.rewards_enabled ? (
              <StatusBanner
                tone="warning"
                message="Reward conversions are temporarily unavailable."
              />
            ) : null}

            <PrimaryButton
              label="Convert to Wallet"
              onPress={() => router.push('/passenger/rewards/convert')}
              disabled={
                !dashboard?.rewards_enabled ||
                (dashboard?.available_points ?? 0) < (dashboard?.minimum_conversion_points ?? 1)
              }
            />
          </View>

          <SectionHeader
            title="Reward history"
            subtitle={`${transactions.length} recent entries`}
          />

          {transactions.length === 0 ? (
            <EmptyState
              icon={{ ios: 'gift', android: 'redeem', web: 'redeem' }}
              title="No reward activity yet"
              description="Earned points and wallet conversions will appear here."
            />
          ) : (
            <View
              style={[
                styles.historyCard,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
              ]}
            >
              {transactions.map((transaction, idx) => (
                <View
                  key={transaction.reference}
                  style={[
                    styles.historyRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.historyCopy}>
                    <AppText style={[styles.historyTitle, { color: theme.text }]}>
                      {transactionLabel(transaction)}
                    </AppText>
                    <AppText style={[styles.historyDate, { color: theme.textMuted }]}>
                      {new Date(transaction.created_at).toLocaleString()}
                    </AppText>
                  </View>
                  <AppText
                    style={[
                      styles.historyPoints,
                      {
                        color:
                          transaction.direction === 'credit' ? theme.success : theme.text,
                      },
                    ]}
                  >
                    {transaction.direction === 'credit' ? '+' : '-'}
                    {transaction.points.toLocaleString()}
                  </AppText>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 16 },
  balanceCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.large,
    padding: 18,
    gap: 12,
  },
  balanceHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceLabel: { fontFamily: FontFamilies.medium, fontSize: 13 },
  points: {
    fontFamily: FontFamilies.bold,
    fontSize: 34,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  equivalent: { fontFamily: FontFamilies.regular, fontSize: 14 },
  rateBox: {
    borderRadius: Radius.medium,
    padding: 12,
    gap: 4,
  },
  rateText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  historyCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.card,
    overflow: 'hidden',
  },
  historyRow: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  historyCopy: { flex: 1, gap: 2 },
  historyTitle: { fontFamily: FontFamilies.semiBold, fontSize: 14 },
  historyDate: { fontFamily: FontFamilies.regular, fontSize: 12 },
  historyPoints: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
});
