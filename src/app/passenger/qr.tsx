import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';

import { AppText } from '@/components/typography/app-text';
import { TransitPassSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppHeaderIconButton, AppScreenHeader } from '@/components/ui/app-screen-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { getPassengerQr, type PassengerQrData } from '@/features/passenger/services/passengerApi';
import { getSession } from '@/features/auth/session';
import { useTheme } from '@/hooks/use-theme';

export default function PassengerQrScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const session = getSession();

  const [qrData, setQrData] = useState<PassengerQrData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(120);

  const fetchQr = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await getPassengerQr();
      if (res.ok && res.data) {
        setQrData(res.data);
        setSecondsRemaining(res.data.expires_in_seconds || 120);
      } else {
        setError(res.message || 'Unable to generate your transit QR pass.');
      }
    } catch {
      setError('Connection error. Check your network and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void fetchQr();
    });
    return () => cancelAnimationFrame(frame);
  }, [fetchQr]);

  useEffect(() => {
    if (!qrData || loading) return;

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          void fetchQr();
          return 120;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [qrData, loading, fetchQr]);

  const passengerName = qrData?.passenger_name || session.user?.name || 'Passenger';
  const cardUid = qrData?.card_uid || '';
  const maskedCode = qrData?.masked_code || '••••';
  const isActive = qrData?.status === 'active';

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="My QR Pass"
        subtitle="Gantbya Pay transit token"
        backButton={{ fallbackHref: '/(tabs)/home' }}
        rightAction={
          <AppHeaderIconButton
            accessibilityLabel="Refresh transit pass"
            icon={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
            onPress={() => void fetchQr()}
          />
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {loading && !qrData ? (
          <TransitPassSkeleton />
        ) : (
          <>
            <View
              style={[
                styles.passCard,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
              ]}
            >
              {/* Identity Header */}
              <View style={styles.identityRow}>
                <View style={styles.identityBlock}>
                  <AppText style={[styles.infoLabel, { color: theme.textMuted }]}>PASSENGER</AppText>
                  <AppText style={[styles.infoValue, { color: theme.text }]} numberOfLines={1}>
                    {passengerName}
                  </AppText>
                </View>

                <View style={styles.identityRight}>
                  <StatusBadge
                    label={isActive ? 'ACTIVE' : (qrData?.status?.toUpperCase() || 'INACTIVE')}
                    tone={isActive ? 'success' : 'neutral'}
                  />
                  <AppText style={[styles.cardCodeText, { color: theme.textSecondary }]}>
                    {maskedCode}
                  </AppText>
                </View>
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />

              {/* High-contrast QR Presentation */}
              <View style={styles.qrSection}>
                {error ? (
                  <StatusBanner
                    tone="error"
                    message={error}
                    actionLabel="Retry"
                    onAction={() => void fetchQr()}
                  />
                ) : qrData ? (
                  <View style={styles.qrWrapper}>
                    <View style={[styles.qrFrame, { borderColor: theme.border }]}>
                      <QRCode
                        value={qrData.qr_payload}
                        size={220}
                        backgroundColor="#FFFFFF"
                        color="#0F172A"
                      />
                    </View>
                    <AppText style={[styles.scanNotice, { color: theme.textSecondary }]}>
                      Show this QR code to the driver when boarding or paying your fare.
                    </AppText>
                  </View>
                ) : null}
              </View>

              {/* Refresh Progress */}
              {!loading && !error && qrData ? (
                <View style={styles.timerRow}>
                  <View style={[styles.timerTrack, { backgroundColor: theme.surfaceSecondary }]}>
                    <View
                      style={[
                        styles.timerProgress,
                        {
                          width: `${Math.min(100, (secondsRemaining / 120) * 100)}%`,
                          backgroundColor: theme.actionPrimary,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.timerDetails}>
                    <AppText style={[styles.timerText, { color: theme.textSecondary }]}>
                      Auto-refreshes in{' '}
                      <AppText style={[styles.timerSeconds, { color: theme.text }]}>
                        {secondsRemaining}s
                      </AppText>
                    </AppText>
                    <Pressable onPress={() => void fetchQr()} hitSlop={8}>
                      <AppText style={[styles.manualRefreshText, { color: theme.actionPrimary }]}>
                        Refresh now
                      </AppText>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {cardUid ? (
                <View style={[styles.footerRow, { borderTopColor: theme.border }]}>
                  <AppText style={[styles.footerLabel, { color: theme.textMuted }]}>CARD UID</AppText>
                  <AppText style={[styles.footerUid, { color: theme.textSecondary }]}>
                    {cardUid}
                  </AppText>
                </View>
              ) : null}
            </View>

            <View style={styles.notesBlock}>
              <AppText style={[styles.notesTitle, { color: theme.text }]}>
                How this pass works
              </AppText>
              <AppText style={[styles.noteItem, { color: theme.textSecondary }]}>
                • Each code is dynamically signed and refreshes automatically every 2 minutes.
              </AppText>
              <AppText style={[styles.noteItem, { color: theme.textSecondary }]}>
                • Fare is deducted directly from your Gantbya Wallet after driver validation.
              </AppText>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 20,
  },
  passCard: {
    borderRadius: Radius.large,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 16,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  identityBlock: {
    flex: 1,
    gap: 2,
  },
  identityRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  infoLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  infoValue: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
  },
  cardCodeText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  qrSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  qrWrapper: {
    alignItems: 'center',
    gap: 14,
  },
  qrFrame: {
    padding: 18,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scanNotice: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 260,
  },
  timerRow: {
    gap: 8,
  },
  timerTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  timerProgress: {
    height: '100%',
  },
  timerDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timerText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  timerSeconds: {
    fontFamily: FontFamilies.semiBold,
    fontVariant: ['tabular-nums'],
  },
  manualRefreshText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  footerUid: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  notesBlock: {
    gap: 6,
    paddingHorizontal: 4,
  },
  notesTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  noteItem: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
  },
});
