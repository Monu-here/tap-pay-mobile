import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { AppText } from '@/components/typography/app-text';
import { WalletSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useKeyboardDismissOnBlur } from '@/hooks/use-keyboard-dismiss-on-blur';
import { AddMoneyModal } from '@/features/passenger/components/AddMoneyModal';
import {
  getDashboard,
  getWalletTransactions,
  getWalletStatementSummary,
  type WalletSummary,
  type WalletTransaction,
  type WalletStatementSummary,
} from '@/features/passenger/services/passengerApi';

type ActivityFilter = 'all' | 'fare' | 'load';

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  useKeyboardDismissOnBlur();
  const theme = useTheme();

  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [statementSummary, setStatementSummary] = useState<WalletStatementSummary | null>(null);
  const [transactionCursor, setTransactionCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [rangeFilter, setRangeFilter] = useState<'all' | '30days'>('all');
  const [statementLoading, setStatementLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [addMoneyVisible, setAddMoneyVisible] = useState(false);

  const loadWalletData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [dashRes, txnsRes, summaryRes] = await Promise.all([
        getDashboard(),
        getWalletTransactions({ perPage: 60 }),
        getWalletStatementSummary(),
      ]);

      if (dashRes.ok && dashRes.data) {
        setWallet(dashRes.data.wallet);
      }
      if (txnsRes.ok && txnsRes.data) {
        setTransactions(txnsRes.data.transactions || []);
        setTransactionCursor(typeof txnsRes.meta?.next_cursor === 'string' ? txnsRes.meta.next_cursor : null);
      }
      if (summaryRes.ok && summaryRes.data) {
        setStatementSummary(summaryRes.data);
      }

      const failures = [dashRes, txnsRes, summaryRes].filter((r) => !r.ok);
      if (failures.length > 0) {
        setLoadError(failures[0].message || 'Some wallet data could not be loaded.');
      } else {
        setLoadError(null);
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load statement.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const refreshAfterPayment = useCallback(() => loadWalletData(true), [loadWalletData]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadWalletData();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadWalletData]);

  const filteredTransactions = transactions.filter((t) => {
    if (filter === 'fare') {
      return t.direction === 'debit' || t.type?.toLowerCase().includes('fare');
    }
    if (filter === 'load') {
      return t.direction === 'credit' || t.type?.toLowerCase().includes('load');
    }
    return true;
  });

  const handleApplyRange = async (range: 'all' | '30days') => {
    setRangeFilter(range);
    setStatementLoading(true);
    setLoadError(null);

    let dateFrom: string | undefined;
    if (range === '30days') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      dateFrom = d.toISOString().split('T')[0];
    }

    try {
      const filters = {
        ...(dateFrom ? { date_from: dateFrom } : {}),
        perPage: 60,
      };

      const [rows, summary] = await Promise.all([
        getWalletTransactions(filters),
        getWalletStatementSummary(filters),
      ]);

      if (rows.ok && rows.data) {
        setTransactions(rows.data.transactions || []);
        setTransactionCursor(typeof rows.meta?.next_cursor === 'string' ? rows.meta.next_cursor : null);
      }
      if (summary.ok && summary.data) {
        setStatementSummary(summary.data);
      }
    } catch {
      setLoadError('Failed to filter statement range.');
    } finally {
      setStatementLoading(false);
    }
  };

  const loadMoreTransactions = async () => {
    if (!transactionCursor || statementLoading) return;
    setStatementLoading(true);
    try {
      const result = await getWalletTransactions({
        cursor: transactionCursor,
        perPage: 40,
        ...(rangeFilter === '30days'
          ? {
              date_from: new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
            }
          : {}),
      });

      if (result.ok && result.data) {
        setTransactions((prev) => [...prev, ...result.data.transactions]);
        setTransactionCursor(typeof result.meta?.next_cursor === 'string' ? result.meta.next_cursor : null);
      }
    } catch {
      // Ignored
    } finally {
      setStatementLoading(false);
    }
  };

  const shareStatement = async () => {
    if (transactions.length === 0) {
      Alert.alert('No Statement Entries', 'There are no ledger entries to export.');
      return;
    }

    const lines = [
      'Gantbya Pay Wallet Statement',
      `Available Balance: ${wallet?.balance_formatted || 'Rs. 0.00'}`,
      `Total Top-ups (Credits): ${statementSummary?.total_credits?.formatted || 'Rs. 0.00'}`,
      `Total Fares (Debits): ${statementSummary?.total_debits?.formatted || 'Rs. 0.00'}`,
      '----------------------------------------',
      ...filteredTransactions.map((tx) => {
        const sign = tx.direction === 'credit' ? '+' : '-';
        const formattedAmount = (tx.amount_minor / 100).toFixed(2);
        const dateStr = new Date(tx.created_at).toLocaleDateString();
        return `${dateStr} | ${tx.description || tx.type} | ${sign}Rs. ${formattedAmount} [${tx.status}]`;
      }),
    ];

    try {
      await Share.share({
        title: 'Gantbya Pay Wallet Statement',
        message: lines.join('\n'),
      });
    } catch {
      // Cancelled
    }
  };

  const availableBalance = wallet?.balance_formatted || 'Rs. 0.00';

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 10,
            backgroundColor: theme.surfacePrimary,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View>
          <AppText style={[styles.headerTitle, { color: theme.text }]}>Wallet</AppText>
          <AppText style={[styles.headerSubtitle, { color: theme.textMuted }]}>
            Balance &amp; statement
          </AppText>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share Statement"
            onPress={shareStatement}
            style={({ pressed }) => [
              styles.headerIconBtn,
              { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            <SymbolView
              name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
              size={IconSizes.small}
              tintColor={theme.text}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh Statement"
            onPress={() => void loadWalletData(true)}
            style={({ pressed }) => [
              styles.headerIconBtn,
              { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            <SymbolView
              name={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
              size={IconSizes.small}
              tintColor={theme.text}
            />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadWalletData(true)}
            tintColor={theme.actionPrimary}
          />
        }
      >
        {loading && !refreshing ? (
          <WalletSkeleton />
        ) : (
          <>
            {loadError ? (
              <StatusBanner
                tone="error"
                message={loadError}
                actionLabel="Retry"
                onAction={() => void loadWalletData(true)}
              />
            ) : null}

            {/* Balance & Summary */}
            <View
              style={[
                styles.balancePanel,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
              ]}
            >
              <View style={styles.heroTop}>
                <View style={styles.heroCopy}>
                  <AppText style={[styles.heroLabel, { color: theme.textSecondary }]}>
                    Available balance
                  </AppText>
                  <AppText style={[styles.heroBalance, { color: theme.text }]}>
                    {availableBalance}
                  </AppText>
                </View>

                <PrimaryButton
                  label="Top Up"
                  onPress={() => setAddMoneyVisible(true)}
                  leadingIcon={
                    <SymbolView
                      name={{ ios: 'plus', android: 'add', web: 'add' }}
                      size={IconSizes.small}
                      tintColor="#FFFFFF"
                    />
                  }
                  style={styles.topUpButton}
                />
              </View>

              <View style={[styles.summaryDivider, { backgroundColor: theme.border }]} />

              <View style={styles.statsRow}>
                <View style={styles.statColumn}>
                  <AppText style={[styles.statLabel, { color: theme.textMuted }]}>
                    Total inflow
                  </AppText>
                  <AppText style={[styles.statValue, { color: theme.success }]}>
                    {statementSummary?.total_credits?.formatted || 'Rs. 0.00'}
                  </AppText>
                </View>

                <View style={[styles.statVerticalDivider, { backgroundColor: theme.border }]} />

                <View style={styles.statColumn}>
                  <AppText style={[styles.statLabel, { color: theme.textMuted }]}>
                    Fares &amp; debits
                  </AppText>
                  <AppText style={[styles.statValue, { color: theme.text }]}>
                    {statementSummary?.total_debits?.formatted || 'Rs. 0.00'}
                  </AppText>
                </View>
              </View>
            </View>

            {/* Rewards Row */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open rewards"
              onPress={() => router.push('/passenger/rewards')}
              style={({ pressed }) => [
                styles.rewardsRow,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                pressed && { backgroundColor: theme.surfaceSecondary },
              ]}
            >
              <View style={[styles.rewardsIconBox, { backgroundColor: theme.brandSoft }]}>
                <SymbolView
                  name={{ ios: 'gift', android: 'redeem', web: 'redeem' }}
                  size={IconSizes.medium}
                  tintColor={theme.actionPrimary}
                />
              </View>
              <View style={styles.rewardsCopy}>
                <AppText style={[styles.rewardsTitle, { color: theme.text }]}>
                  Reward points
                </AppText>
                <AppText style={[styles.rewardsSub, { color: theme.textSecondary }]}>
                  Convert earned fare points into wallet balance
                </AppText>
              </View>
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                size={IconSizes.xs}
                tintColor={theme.textMuted}
              />
            </Pressable>

            {/* Filter & Period Controls */}
            <View style={styles.filterSection}>
              <View
                style={[
                  styles.segmentContainer,
                  { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
                ]}
              >
                {(
                  [
                    ['all', 'All'],
                    ['fare', 'Fares'],
                    ['load', 'Top-ups'],
                  ] as const
                ).map(([key, label]) => {
                  const active = filter === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setFilter(key)}
                      style={[
                        styles.segmentButton,
                        active && {
                          backgroundColor: theme.surfacePrimary,
                          borderColor: theme.border,
                          borderWidth: StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <AppText
                        style={[
                          styles.segmentText,
                          {
                            color: active ? theme.actionPrimary : theme.textSecondary,
                            fontFamily: active ? FontFamilies.semiBold : FontFamilies.medium,
                          },
                        ]}
                      >
                        {label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.rangeRow}>
                <AppText style={[styles.rangeLabel, { color: theme.textMuted }]}>Period:</AppText>
                {(
                  [
                    ['all', 'All time'],
                    ['30days', 'Last 30 days'],
                  ] as const
                ).map(([key, label]) => {
                  const active = rangeFilter === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => void handleApplyRange(key)}
                      style={[
                        styles.rangeChip,
                        {
                          backgroundColor: active ? theme.brandSoft : theme.surfacePrimary,
                          borderColor: active ? theme.actionPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText
                        style={[
                          styles.rangeChipText,
                          { color: active ? theme.brandText : theme.textSecondary },
                        ]}
                      >
                        {label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Transactions Section */}
            <View style={styles.listSection}>
              <View style={styles.sectionHeaderRow}>
                <SectionHeader title={`Transactions (${filteredTransactions.length})`} />
                {statementLoading ? (
                  <ActivityIndicator size="small" color={theme.actionPrimary} />
                ) : null}
              </View>

              {filteredTransactions.length > 0 ? (
                <View
                  style={[
                    styles.listCard,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  {filteredTransactions.map((tx, idx) => {
                    const isCredit = tx.direction === 'credit';
                    const sign = isCredit ? '+' : '-';
                    const amountFormatted = (tx.amount_minor / 100).toFixed(2);
                    const isLast = idx === filteredTransactions.length - 1;

                    let dateDisplay = tx.created_at;
                    try {
                      dateDisplay = new Date(tx.created_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      });
                    } catch {
                      // keep original
                    }

                    const statusTone =
                      tx.status === 'successful' || tx.status === 'completed'
                        ? 'success'
                        : tx.status === 'pending'
                          ? 'warning'
                          : 'danger';

                    return (
                      <Pressable
                        key={tx.reference || tx.id}
                        onPress={() => router.push(`/wallet/transaction/${tx.reference}` as any)}
                        style={({ pressed }) => [
                          styles.txRow,
                          !isLast && {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: theme.border,
                          },
                          pressed && { backgroundColor: theme.surfaceSecondary },
                        ]}
                      >
                        <View
                          style={[
                            styles.txIconBox,
                            {
                              backgroundColor: isCredit
                                ? theme.successSoft
                                : theme.surfaceSecondary,
                            },
                          ]}
                        >
                          <SymbolView
                            name={
                              isCredit
                                ? { ios: 'arrow.down.left', android: 'arrow_downward', web: 'arrow_downward' }
                                : { ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' }
                            }
                            size={IconSizes.small}
                            tintColor={isCredit ? theme.success : theme.textSecondary}
                          />
                        </View>

                        <View style={styles.txInfo}>
                          <AppText style={[styles.txTitle, { color: theme.text }]} numberOfLines={1}>
                            {tx.description || (isCredit ? 'Wallet Top-up' : 'Public Bus Fare')}
                          </AppText>
                          <AppText style={[styles.txMeta, { color: theme.textMuted }]} numberOfLines={1}>
                            {dateDisplay} · {tx.reference.slice(-8)}
                          </AppText>
                        </View>

                        <View style={styles.txRight}>
                          <AppText
                            style={[
                              styles.txAmount,
                              { color: isCredit ? theme.success : theme.text },
                            ]}
                          >
                            {sign}Rs. {amountFormatted}
                          </AppText>
                          <StatusBadge label={tx.status} tone={statusTone} />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <EmptyState
                  icon={{ ios: 'doc.text', android: 'receipt', web: 'receipt' }}
                  title="No transactions found"
                  description={
                    filter === 'all'
                      ? 'You have not made any wallet top-ups or bus rides yet.'
                      : `No ${filter === 'fare' ? 'bus fare' : 'top-up'} entries for this period.`
                  }
                  actionLabel="Top Up Wallet"
                  onAction={() => setAddMoneyVisible(true)}
                />
              )}

              {transactionCursor && !loading ? (
                <PrimaryButton
                  label="Load Older Entries"
                  variant="secondary"
                  loading={statementLoading}
                  onPress={loadMoreTransactions}
                />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>

      <AddMoneyModal
        visible={addMoneyVisible}
        wallet={wallet}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 22,
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 16,
  },
  balancePanel: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroCopy: {
    flex: 1,
    gap: 2,
  },
  heroLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  heroBalance: {
    fontFamily: FontFamilies.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  topUpButton: {
    minHeight: 42,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  summaryDivider: {
    height: StyleSheet.hairlineWidth,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statColumn: {
    flex: 1,
    gap: 2,
  },
  statVerticalDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
    marginHorizontal: 14,
  },
  statLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  statValue: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  rewardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rewardsIconBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardsCopy: {
    flex: 1,
    gap: 2,
  },
  rewardsTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  rewardsSub: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  filterSection: {
    gap: 10,
  },
  segmentContainer: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 13,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rangeLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  rangeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  rangeChipText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  listSection: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listCard: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  txIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  txInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  txTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  txMeta: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  txRight: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  txAmount: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
