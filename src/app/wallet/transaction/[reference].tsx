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
import { getWalletTransaction } from '@/features/passenger/services/passengerApi';
import { useTheme } from '@/hooks/use-theme';

export default function TransactionDetailScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { reference } = useLocalSearchParams<{ reference: string }>();

  const [loading, setLoading] = useState(true);
  const [txn, setTxn] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!reference) return;
    (async () => {
      setLoading(true);
      try {
        const res = await getWalletTransaction(reference);
        if (res.ok && res.data) {
          setTxn(res.data.transaction);
        } else {
          setError(res.message || 'Transaction not found.');
        }
      } catch {
        setError('Connection error fetching transaction.');
      } finally {
        setLoading(false);
      }
    })();
  }, [reference]);

  const isCredit = txn?.direction === 'credit';
  const amountMinor = txn?.amount_minor ?? txn?.amount?.amount_minor ?? 0;
  const amountFormatted = txn?.amount?.formatted ?? `Rs. ${(amountMinor / 100).toFixed(2)}`;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader title="Transaction Detail" />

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
        ) : txn ? (
          <View
            style={[
              styles.receiptCard,
              { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <View
                style={[
                  styles.statusIconBox,
                  { backgroundColor: isCredit ? theme.successSoft : theme.surfaceSecondary },
                ]}
              >
                <SymbolView
                  name={{
                    ios: isCredit ? 'arrow.down.left' : 'arrow.up.right',
                    android: isCredit ? 'arrow_downward' : 'arrow_upward',
                    web: isCredit ? 'arrow_downward' : 'arrow_upward',
                  }}
                  size={IconSizes.large}
                  tintColor={isCredit ? theme.success : theme.text}
                />
              </View>
              <AppText style={[styles.transactionTitle, { color: theme.textSecondary }]}>
                {txn.description || txn.type}
              </AppText>
              <AppText
                style={[
                  styles.amountValue,
                  { color: isCredit ? theme.success : theme.text },
                ]}
              >
                {isCredit ? '+' : '-'}{amountFormatted}
              </AppText>
              <StatusBadge
                label={txn.status?.toUpperCase() || 'SUCCESSFUL'}
                tone={
                  txn.status === 'successful' || txn.status === 'completed'
                    ? 'success'
                    : txn.status === 'pending'
                      ? 'warning'
                      : 'danger'
                }
              />
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.detailsGroup}>
              <DetailRow label="Reference" value={txn.reference || reference} mono />
              <DetailRow label="Type" value={txn.type_label || txn.type} />
              <DetailRow label="Direction" value={txn.direction_label || txn.direction} />
              <DetailRow label="Currency" value={txn.currency || 'NPR'} />
              {txn.balance_before ? (
                <DetailRow
                  label="Balance Before"
                  value={
                    txn.balance_before.formatted ||
                    `Rs. ${(txn.balance_before.amount_minor / 100).toFixed(2)}`
                  }
                />
              ) : null}
              {txn.balance_after ? (
                <DetailRow
                  label="Balance After"
                  value={
                    txn.balance_after.formatted ||
                    `Rs. ${(txn.balance_after.amount_minor / 100).toFixed(2)}`
                  }
                />
              ) : null}
              {txn.card ? (
                <DetailRow
                  label="Transit Card"
                  value={txn.card.masked_code || txn.card.card_uid}
                />
              ) : null}
              <DetailRow
                label="Timestamp"
                value={txn.created_at ? new Date(txn.created_at).toLocaleString() : 'Not available'}
              />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function DetailRow({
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
    <View style={styles.detailRow}>
      <AppText style={[styles.rowLabel, { color: theme.textMuted }]}>{label}</AppText>
      <AppText
        style={[
          styles.rowValue,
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
  receiptCard: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cardHeader: {
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  statusIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  transactionTitle: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'center',
  },
  amountValue: {
    fontFamily: FontFamilies.bold,
    fontSize: 30,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  detailsGroup: {
    padding: 20,
    gap: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    flex: 1,
  },
  rowValue: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    textAlign: 'right',
    flex: 1.4,
  },
  mono: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
