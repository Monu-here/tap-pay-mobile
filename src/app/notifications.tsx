import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotificationSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppText } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import {
  fcmDestination,
  isFcmAvailable,
  registerCurrentDeviceForFcm,
} from '@/features/notifications/fcm';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '@/features/passenger/services/passengerApi';
import { useTheme } from '@/hooks/use-theme';

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [registeringPush, setRegisteringPush] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await getNotifications();
      if (res.ok && res.data) {
        setNotifications(res.data.notifications || []);
        setErrorMsg(null);
      } else {
        setErrorMsg(res.message || 'Could not load notifications.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error loading notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadNotifications();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadNotifications]);

  useEffect(() => {
    let active = true;
    if (isFcmAvailable()) {
      import('@react-native-firebase/messaging')
        .then(({ getMessaging, hasPermission }) => hasPermission(getMessaging()))
        .then((status) => {
          if (active) {
            setPushEnabled(status === 1 || status === 2);
          }
        })
        .catch(() => {});
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadNotifications(true);
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [loadNotifications]);

  const handleMarkRead = async (id: string | number) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)),
    );
    try {
      await markNotificationRead(String(id));
    } catch {
      // Background action
    }
  };

  const handleMarkAllRead = async () => {
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: now })));
    try {
      await markAllNotificationsRead();
    } catch {
      // Background action
    }
  };

  const enablePush = async () => {
    setRegisteringPush(true);
    try {
      const result = await registerCurrentDeviceForFcm(true);
      if (result.ok) {
        setPushEnabled(true);
      } else {
        setErrorMsg(result.message);
      }
    } catch {
      // Ignored
    } finally {
      setRegisteringPush(false);
    }
  };

  const openNotification = async (item: NotificationItem) => {
    if (!item.read_at) await handleMarkRead(item.id);
    const resource = (item.resource ?? item.data?.resource) as Record<string, unknown> | undefined;
    const dest = fcmDestination({
      ...(item.data ?? {}),
      eventType: item.data?.event_type ?? item.type,
      resourceType: typeof resource?.type === 'string' ? resource.type : undefined,
      resourceReference: typeof resource?.reference === 'string' ? resource.reference : undefined,
    });
    if (dest) {
      router.push(dest as never);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return (
    <View style={styles.container}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <AppScreenHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'Gantbya Pay alerts'}
        backButton={{ fallbackHref: '/(tabs)/home' }}
        rightAction={
          unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={handleMarkAllRead}
              style={styles.markAllBtn}
              hitSlop={8}
            >
              <AppText style={styles.markAllText}>Mark all read</AppText>
            </Pressable>
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 36 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadNotifications(true)}
            tintColor={theme.tokens.actionPrimary}
          />
        }
      >
        {loading && !refreshing ? (
          <NotificationSkeleton />
        ) : (
          <>
            <View style={styles.pushBanner}>
              <View style={styles.pushIconWrap}>
                <SymbolView
                  name={{
                    ios: 'bell.badge.fill',
                    android: 'notifications_active',
                    web: 'notifications_active',
                  }}
                  size={18}
                  tintColor={theme.tokens.actionPrimary}
                />
              </View>

              <View style={styles.pushTextGroup}>
                <AppText style={styles.pushTitle}>
                  {pushEnabled ? 'Push alerts active' : 'Enable ride & fare alerts'}
                </AppText>
                <AppText style={styles.pushSubtitle}>
                  {pushEnabled
                    ? 'You receive instant alerts for bus payments and travel updates.'
                    : 'Get notified on bus arrivals, receipts, and security updates.'}
                </AppText>
              </View>

              {!pushEnabled ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void enablePush()}
                  disabled={registeringPush}
                  style={({ pressed }) => [
                    styles.enableBtn,
                    { opacity: pressed || registeringPush ? 0.75 : 1 },
                  ]}
                >
                  {registeringPush ? (
                    <ActivityIndicator size="small" color={theme.tokens.actionPrimaryText} />
                  ) : (
                    <AppText style={styles.enableBtnText}>Enable</AppText>
                  )}
                </Pressable>
              ) : null}
            </View>

            {errorMsg ? (
              <StatusBanner
                tone="error"
                message={errorMsg}
                actionLabel="Retry"
                onAction={() => void loadNotifications(true)}
              />
            ) : null}

            {notifications.length > 0 ? (
              <View style={styles.listCard}>
                {notifications.map((item, idx) => {
                  const isUnread = !item.read_at;

                  let timeFormatted = item.created_at;
                  try {
                    const date = new Date(item.created_at);
                    timeFormatted = date.toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                  } catch {
                    // keep string
                  }

                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => void openNotification(item)}
                      style={({ pressed }) => [
                        styles.notificationItem,
                        idx > 0 && styles.itemDivider,
                        isUnread && styles.notificationUnread,
                        pressed && styles.notificationPressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.iconBox,
                          isUnread ? styles.iconBoxUnread : styles.iconBoxRead,
                        ]}
                      >
                        <SymbolView
                          name={
                            item.type?.includes('payment') || item.type?.includes('wallet')
                              ? { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' }
                              : item.type?.includes('trip') || item.type?.includes('fare')
                                ? { ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' }
                                : { ios: 'bell.fill', android: 'notifications', web: 'notifications' }
                          }
                          size={17}
                          tintColor={isUnread ? theme.tokens.actionPrimary : theme.tokens.textMuted}
                        />
                      </View>

                      <View style={styles.itemBody}>
                        <View style={styles.itemTitleRow}>
                          <AppText
                            style={[
                              styles.itemTitle,
                              { fontFamily: isUnread ? FontFamilies.bold : FontFamilies.semiBold },
                            ]}
                            numberOfLines={1}
                          >
                            {item.title || item.type || 'Notification'}
                          </AppText>
                          {isUnread ? <View style={styles.unreadDot} /> : null}
                        </View>

                        <AppText
                          style={[
                            styles.itemMessage,
                            isUnread && styles.itemMessageUnread,
                          ]}
                          numberOfLines={3}
                        >
                          {item.body || 'Tap to view details.'}
                        </AppText>

                        <AppText style={styles.itemTime}>{timeFormatted}</AppText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <EmptyState
                icon={{
                  ios: 'bell.slash.fill',
                  android: 'notifications_off',
                  web: 'notifications_off',
                }}
                title="No notifications"
                description="Updates about your bus fares, wallet top-ups, and security alerts will appear here."
              />
            )}
          </>
        )}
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
    markAllBtn: {
      paddingHorizontal: Spacing.three,
      paddingVertical: 6,
      borderRadius: Radius.pill,
      backgroundColor: tokens.brandTint,
    },
    markAllText: {
      fontFamily: FontFamilies.semiBold,
      fontSize: 12,
      color: tokens.actionPrimary,
    },
    scrollContent: {
      padding: Spacing.four,
      gap: Spacing.four,
    },
    pushBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: Spacing.three + 2,
      borderRadius: Radius.large,
      backgroundColor: tokens.surfacePrimary,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      gap: Spacing.three,
    },
    pushIconWrap: {
      width: 38,
      height: 38,
      borderRadius: Radius.medium,
      backgroundColor: tokens.brandTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pushTextGroup: {
      flex: 1,
      gap: 2,
    },
    pushTitle: {
      fontFamily: FontFamilies.semiBold,
      fontSize: 14,
      color: tokens.textPrimary,
    },
    pushSubtitle: {
      fontFamily: FontFamilies.regular,
      fontSize: 12,
      lineHeight: 16,
      color: tokens.textSecondary,
    },
    enableBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: Radius.pill,
      backgroundColor: tokens.actionPrimary,
    },
    enableBtnText: {
      fontFamily: FontFamilies.semiBold,
      fontSize: 12,
      color: tokens.actionPrimaryText,
    },
    listCard: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      overflow: 'hidden',
    },
    notificationItem: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      padding: Spacing.four,
      gap: Spacing.three,
    },
    notificationUnread: {
      backgroundColor: tokens.brandTint,
    },
    notificationPressed: {
      backgroundColor: tokens.surfaceSecondary,
    },
    itemDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    iconBox: {
      width: 36,
      height: 36,
      borderRadius: Radius.medium,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    iconBoxUnread: {
      backgroundColor: tokens.surfacePrimary,
    },
    iconBoxRead: {
      backgroundColor: tokens.surfaceSecondary,
    },
    itemBody: {
      flex: 1,
      gap: 3,
    },
    itemTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    itemTitle: {
      fontSize: 14,
      lineHeight: 18,
      color: tokens.textPrimary,
      flex: 1,
    },
    unreadDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: tokens.actionPrimary,
    },
    itemMessage: {
      fontFamily: FontFamilies.regular,
      fontSize: 13,
      lineHeight: 18,
      color: tokens.textSecondary,
    },
    itemMessageUnread: {
      color: tokens.textPrimary,
    },
    itemTime: {
      fontFamily: FontFamilies.regular,
      fontSize: 11,
      color: tokens.textMuted,
      marginTop: 2,
    },
  });
}
