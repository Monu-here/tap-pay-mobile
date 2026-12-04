import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverQrSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppText } from '@/components/typography/app-text';
import { AppHeaderIconButton, AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { getActiveTripQr, type DriverTripQr } from '@/features/driver/services/driverApi';
import { useKeyboardDismissOnBlur } from '@/hooks/use-keyboard-dismiss-on-blur';
import { useTheme } from '@/hooks/use-theme';

export default function DriverTripQrScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  useKeyboardDismissOnBlur();

  const [qr, setQr] = useState<DriverTripQr | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getActiveTripQr();
      if (result.ok && result.data) {
        setQr(result.data);
        setError(null);
      } else {
        setQr(null);
        setError(result.message || 'Unable to generate a trip payment QR.');
      }
    } catch (requestError) {
      setQr(null);
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to generate a trip payment QR.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initialLoad = setTimeout(() => {
      if (active) void refresh();
    }, 0);
    const interval = setInterval(() => {
      if (active) void refresh();
    }, 90_000);
    return () => {
      active = false;
      clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, [refresh]);

  return (
    <View style={styles.container}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="Passenger Fare QR"
        subtitle="Active trip collection pass"
        backButton={{ fallbackHref: '/portal/driver' }}
        rightAction={
          <AppHeaderIconButton
            accessibilityLabel="Refresh trip QR"
            icon={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
            onPress={() => void refresh()}
          />
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, Spacing.four) + Spacing.four },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {loading && !qr ? <DriverQrSkeleton /> : null}

        {qr ? (
          <>
            <View style={styles.qrFrameCard}>
              <View style={styles.qrCard}>
                <QRCode
                  value={qr.qr_payload}
                  size={220}
                  backgroundColor="#FFFFFF"
                  color="#0F172A"
                />
              </View>
              <AppText style={styles.scanHint}>
                Ask passengers to scan this code with Gantbya Pay to pay their fare.
              </AppText>
            </View>

            <View style={styles.detailsCard}>
              <View style={styles.detailRow}>
                <AppText style={styles.detailLabel}>Route</AppText>
                <AppText style={styles.detailValue}>{qr.route_name || 'Active Route'}</AppText>
              </View>
              <View style={[styles.detailRow, styles.rowDivider]}>
                <AppText style={styles.detailLabel}>Bus</AppText>
                <AppText style={styles.detailValue}>{qr.bus_number || '—'}</AppText>
              </View>
              <View style={[styles.detailRow, styles.rowDivider]}>
                <AppText style={styles.detailLabel}>Trip ref</AppText>
                <AppText style={styles.detailValueMono}>{qr.trip_reference}</AppText>
              </View>
            </View>

            <AppText style={styles.expiry}>
              Refreshes every 90 seconds. Token valid for {qr.expires_in_seconds}s.
            </AppText>

            <View style={styles.actionWrap}>
              <PrimaryButton
                title={loading ? 'Refreshing…' : 'Refresh QR Code'}
                onPress={() => void refresh()}
                loading={loading}
              />
            </View>
          </>
        ) : null}

        {error ? (
          <View style={styles.errorWrap}>
            <StatusBanner
              tone="error"
              message={error}
              actionLabel="Retry"
              onAction={() => void refresh()}
            />
          </View>
        ) : null}
      </ScrollView>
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
    content: {
      flexGrow: 1,
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.five,
      gap: Spacing.four,
    },
    qrFrameCard: {
      width: '100%',
      backgroundColor: tokens.surfacePrimary,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      borderRadius: Radius.large,
      padding: Spacing.five,
      alignItems: 'center',
      gap: Spacing.four,
    },
    qrCard: {
      padding: Spacing.four,
      borderRadius: Radius.medium,
      backgroundColor: '#FFFFFF',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: '#E2E8F0',
    },
    scanHint: {
      color: tokens.textSecondary,
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      textAlign: 'center',
      lineHeight: 19,
      maxWidth: 280,
    },
    detailsCard: {
      width: '100%',
      backgroundColor: tokens.surfacePrimary,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      borderRadius: Radius.large,
      overflow: 'hidden',
    },
    detailRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three + 2,
      gap: Spacing.three,
    },
    rowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    detailLabel: {
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      color: tokens.textSecondary,
    },
    detailValue: {
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
      flexShrink: 1,
      textAlign: 'right',
    },
    detailValueMono: {
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      fontVariant: ['tabular-nums'],
      color: tokens.textPrimary,
    },
    expiry: {
      color: tokens.textMuted,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      fontVariant: ['tabular-nums'],
      textAlign: 'center',
      lineHeight: 18,
    },
    actionWrap: {
      width: '100%',
      paddingTop: Spacing.one,
    },
    errorWrap: {
      width: '100%',
    },
  });
}
