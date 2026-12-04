import React, { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type TextInput,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { ProfileSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, Spacing, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import {
  changePassword,
  destroySession,
  getSessions,
  logout,
  type UserSessionItem,
} from '@/features/auth/services/auth';
import { getProfile, updateProfile } from '@/features/passenger/services/passengerApi';
import { getSession } from '@/features/auth/session';

type InputInstance = ComponentRef<typeof TextInput>;

function SettingsRow({
  icon,
  title,
  subtitle,
  onPress,
  showDivider = false,
}: {
  icon: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
  title: string;
  subtitle?: string;
  onPress: () => void;
  showDivider?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionRow,
        showDivider && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.border,
        },
        pressed && { backgroundColor: theme.surfaceSecondary },
      ]}
    >
      <View style={[styles.optionIconBox, { backgroundColor: theme.surfaceSecondary }]}>
        <SymbolView name={icon} size={IconSizes.small} tintColor={theme.actionPrimary} />
      </View>
      <View style={styles.optionCopy}>
        <AppText style={[styles.optionTitle, { color: theme.text }]}>{title}</AppText>
        {subtitle ? (
          <AppText style={[styles.optionSubtitle, { color: theme.textSecondary }]}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        size={IconSizes.xs}
        tintColor={theme.textMuted}
      />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const session = getSession();

  const [profileData, setProfileData] = useState<Record<string, unknown> | null>(null);
  const [sessions, setSessions] = useState<UserSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const phoneInputRef = useRef<InputInstance>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [pwdModalVisible, setPwdModalVisible] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const newPasswordInputRef = useRef<InputInstance>(null);
  const confirmPasswordInputRef = useRef<InputInstance>(null);
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);

  const [sessionsModalVisible, setSessionsModalVisible] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);

    try {
      const [profRes, sessRes] = await Promise.all([getProfile(), getSessions()]);

      if (profRes.ok && profRes.data) {
        const u = ((profRes.data as Record<string, unknown>).user || profRes.data) as Record<string, unknown>;
        setProfileData(u);
        setNameInput((u.name as string) || '');
        setPhoneInput((u.phone as string) || '');
      } else {
        setLoadError(profRes.message || 'Unable to load your profile.');
      }
      if (sessRes.ok && sessRes.data) {
        setSessions(sessRes.data.sessions || []);
      } else if (profRes.ok) {
        setLoadError(sessRes.message || 'Unable to load your active sessions.');
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load your profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadData();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadData]);

  const handleSaveProfile = async () => {
    if (!nameInput.trim()) {
      setEditError('Full name is required.');
      return;
    }

    setSavingProfile(true);
    setEditError(null);
    try {
      const res = await updateProfile({
        name: nameInput.trim(),
        phone: phoneInput.trim() || undefined,
      });

      if (res.ok) {
        setEditModalVisible(false);
        await loadData(true);
        Alert.alert('Profile Updated', 'Your profile details have been saved.');
      } else {
        setEditError(res.message || 'Could not update profile details.');
      }
    } catch {
      setEditError('Connection failure. Check your network.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPwd || !newPwd || !confirmPwd) {
      setPwdError('All fields are required.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('New passwords do not match.');
      return;
    }
    if (newPwd.length < 8) {
      setPwdError('Password must be at least 8 characters long.');
      return;
    }

    setChangingPwd(true);
    setPwdError(null);
    setPwdSuccess(null);

    try {
      const res = await changePassword(currentPwd, newPwd, confirmPwd);
      if (res.ok) {
        setPwdSuccess('Password changed successfully.');
        setCurrentPwd('');
        setNewPwd('');
        setConfirmPwd('');
        setTimeout(() => {
          setPwdModalVisible(false);
          setPwdSuccess(null);
        }, 1200);
      } else {
        setPwdError(res.message || 'Unable to update password.');
      }
    } catch {
      setPwdError('Connection error. Please try again.');
    } finally {
      setChangingPwd(false);
    }
  };

  const handleRevokeSession = async (tokenId: number) => {
    Alert.alert(
      'Sign Out Device',
      'Revoke access and log out this device from Gantbya Pay?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out Device',
          style: 'destructive',
          onPress: async () => {
            const res = await destroySession(tokenId);
            if (res.ok) {
              await loadData(true);
            } else {
              Alert.alert('Action Failed', res.message || 'Could not revoke session.');
            }
          },
        },
      ],
    );
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of Gantbya Pay?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/login' as any);
        },
      },
    ]);
  };

  const name = (profileData?.name as string) || session.user?.name || 'Gantbya Commuter';
  const email = (profileData?.email as string) || session.user?.email || '';
  const phone = (profileData?.phone as string) || session.user?.phone || 'No phone added';
  const roleType = (profileData?.type as string) || session.user?.type || 'passenger';
  const avatarInitial = (name.trim().charAt(0) || 'G').toUpperCase();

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
        <AppText style={[styles.headerTitle, { color: theme.text }]}>Profile</AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit Profile"
          onPress={() => setEditModalVisible(true)}
          hitSlop={8}
        >
          <AppText style={[styles.editHeaderText, { color: theme.actionPrimary }]}>Edit</AppText>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(true)}
            tintColor={theme.actionPrimary}
          />
        }
      >
        {loading && !refreshing && !profileData ? (
          <ProfileSkeleton />
        ) : (
          <>
            {loadError ? (
              <StatusBanner
                tone="error"
                message={loadError}
                actionLabel="Retry"
                onAction={() => void loadData(true)}
              />
            ) : null}

            {/* Identity Card */}
            <View
              style={[
                styles.identityCard,
                { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
              ]}
            >
              <View style={[styles.avatarCircle, { backgroundColor: theme.brandSoft }]}>
                <AppText style={[styles.avatarLetter, { color: theme.brandText }]}>
                  {avatarInitial}
                </AppText>
              </View>
              <View style={styles.userInfo}>
                <View style={styles.userNameRow}>
                  <AppText style={[styles.userName, { color: theme.text }]} numberOfLines={1}>
                    {name}
                  </AppText>
                  <StatusBadge label={roleType.replace('_', ' ').toUpperCase()} tone="brand" />
                </View>
                <AppText style={[styles.userMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                  {email || 'No email attached'}
                </AppText>
                <AppText style={[styles.userMeta, { color: theme.textMuted }]}>{phone}</AppText>
              </View>
            </View>

            {/* Management Portal */}
            {roleType === 'super_admin' || roleType === 'company_admin' || roleType === 'driver' ? (
              <View style={styles.section}>
                <AppText style={[styles.sectionHeading, { color: theme.textMuted }]}>
                  WORKSPACE
                </AppText>
                <View
                  style={[
                    styles.optionsGroup,
                    { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                  ]}
                >
                  <SettingsRow
                    icon={{ ios: 'shield.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' }}
                    title={
                      roleType === 'super_admin'
                        ? 'Super Admin Console'
                        : roleType === 'company_admin'
                          ? 'Company Fleet Portal'
                          : 'Driver Trip Console'
                    }
                    subtitle="Open role management portal"
                    onPress={() => {
                      if (roleType === 'super_admin') router.push('/portal/admin' as any);
                      else if (roleType === 'company_admin') router.push('/portal/company' as any);
                      else if (roleType === 'driver') router.push('/portal/driver' as any);
                    }}
                  />
                </View>
              </View>
            ) : null}

            {/* Security & Account */}
            <View style={styles.section}>
              <AppText style={[styles.sectionHeading, { color: theme.textMuted }]}>
                SECURITY
              </AppText>
              <View
                style={[
                  styles.optionsGroup,
                  { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                ]}
              >
                {roleType === 'passenger' || roleType === 'driver' ? (
                  <SettingsRow
                    icon={{ ios: 'lock.shield', android: 'security', web: 'security' }}
                    title="Payment Security & MPIN"
                    subtitle="Manage your 4-digit payment PIN"
                    onPress={() => router.push('/security/mpin' as any)}
                    showDivider
                  />
                ) : null}
                <SettingsRow
                  icon={{ ios: 'key', android: 'vpn_key', web: 'vpn_key' }}
                  title="Change Password"
                  subtitle="Update your account password"
                  onPress={() => setPwdModalVisible(true)}
                  showDivider
                />
                <SettingsRow
                  icon={{ ios: 'laptopcomputer.and.iphone', android: 'devices', web: 'devices' }}
                  title="Logged-in Devices"
                  subtitle={
                    sessions.length > 0
                      ? `${sessions.length} active session${sessions.length === 1 ? '' : 's'}`
                      : 'Manage signed-in devices'
                  }
                  onPress={() => setSessionsModalVisible(true)}
                />
              </View>
            </View>

            {/* Services & Support */}
            <View style={styles.section}>
              <AppText style={[styles.sectionHeading, { color: theme.textMuted }]}>
                SERVICES &amp; SUPPORT
              </AppText>
              <View
                style={[
                  styles.optionsGroup,
                  { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
                ]}
              >
                {roleType === 'passenger' ? (
                  <SettingsRow
                    icon={{ ios: 'creditcard', android: 'credit_card', web: 'credit_card' }}
                    title="Transit Card"
                    subtitle="Manage your NFC transit card"
                    onPress={() => router.push('/(tabs)/cards' as any)}
                    showDivider
                  />
                ) : null}
                {roleType === 'passenger' ? (
                  <SettingsRow
                    icon={{ ios: 'person.text.rectangle', android: 'badge', web: 'badge' }}
                    title="Fare Concession"
                    subtitle="Student and senior citizen discount"
                    onPress={() => router.push('/portal/concession' as any)}
                    showDivider
                  />
                ) : null}
                <SettingsRow
                  icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
                  title="Notifications"
                  subtitle="Fare receipts and ride alerts"
                  onPress={() => router.push('/notifications' as any)}
                  showDivider
                />
                <SettingsRow
                  icon={{ ios: 'questionmark.circle', android: 'help_outline', web: 'help_outline' }}
                  title="Help & Support"
                  subtitle="Payment disputes and inquiries"
                  onPress={() => router.push('/support' as any)}
                />
              </View>
            </View>

            <PrimaryButton
              label="Sign Out"
              variant="outline"
              onPress={handleLogout}
              labelStyle={{ color: theme.danger }}
              style={{ borderColor: `${theme.danger}44` }}
            />

            <AppText style={[styles.versionText, { color: theme.textMuted }]}>
              Gantbya Pay v1.0.0 · Nepal
            </AppText>
          </>
        )}
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={editModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surfacePrimary, maxHeight: '90%' },
            ]}
            contentContainerStyle={[
              styles.modalSheetContent,
              { paddingBottom: insets.bottom + 20 },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modalHeaderRow}>
              <AppText style={[styles.modalTitle, { color: theme.text }]}>
                Edit profile
              </AppText>
              <Pressable onPress={() => setEditModalVisible(false)} hitSlop={8}>
                <SymbolView
                  name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                  size={24}
                  tintColor={theme.textMuted}
                />
              </Pressable>
            </View>

            {editError ? <StatusBanner tone="error" message={editError} /> : null}

            <View style={styles.modalField}>
              <AppText style={[styles.fieldLabel, { color: theme.text }]}>Full name</AppText>
              <AppTextInput
                style={[
                  styles.fieldInput,
                  {
                    backgroundColor: theme.surfaceSecondary,
                    color: theme.text,
                    borderColor: theme.border,
                  },
                ]}
                value={nameInput}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => phoneInputRef.current?.focus()}
                onChangeText={(val) => {
                  setNameInput(val);
                  setEditError(null);
                }}
                placeholder="Enter full name"
                placeholderTextColor={theme.textMuted}
              />
            </View>

            <View style={styles.modalField}>
              <AppText style={[styles.fieldLabel, { color: theme.text }]}>Mobile phone</AppText>
              <AppTextInput
                ref={phoneInputRef}
                style={[
                  styles.fieldInput,
                  {
                    backgroundColor: theme.surfaceSecondary,
                    color: theme.text,
                    borderColor: theme.border,
                  },
                ]}
                value={phoneInput}
                onChangeText={setPhoneInput}
                placeholder="98XXXXXXXX"
                placeholderTextColor={theme.textMuted}
                keyboardType="phone-pad"
              />
            </View>

            <PrimaryButton
              label="Save Changes"
              loading={savingProfile}
              disabled={savingProfile}
              onPress={() => void handleSaveProfile()}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Change Password Modal */}
      <Modal visible={pwdModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surfacePrimary, maxHeight: '90%' },
            ]}
            contentContainerStyle={[
              styles.modalSheetContent,
              { paddingBottom: insets.bottom + 20 },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modalHeaderRow}>
              <AppText style={[styles.modalTitle, { color: theme.text }]}>
                Change password
              </AppText>
              <Pressable onPress={() => setPwdModalVisible(false)} hitSlop={8}>
                <SymbolView
                  name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                  size={24}
                  tintColor={theme.textMuted}
                />
              </Pressable>
            </View>

            {pwdError ? <StatusBanner tone="error" message={pwdError} /> : null}
            {pwdSuccess ? <StatusBanner tone="success" message={pwdSuccess} /> : null}

            <View style={styles.modalField}>
              <AppText style={[styles.fieldLabel, { color: theme.text }]}>Current password</AppText>
              <AppTextInput
                style={[
                  styles.fieldInput,
                  {
                    backgroundColor: theme.surfaceSecondary,
                    color: theme.text,
                    borderColor: theme.border,
                  },
                ]}
                value={currentPwd}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => newPasswordInputRef.current?.focus()}
                onChangeText={setCurrentPwd}
                placeholder="Enter current password"
                placeholderTextColor={theme.textMuted}
                secureTextEntry
              />
            </View>

            <View style={styles.modalField}>
              <AppText style={[styles.fieldLabel, { color: theme.text }]}>New password</AppText>
              <AppTextInput
                ref={newPasswordInputRef}
                style={[
                  styles.fieldInput,
                  {
                    backgroundColor: theme.surfaceSecondary,
                    color: theme.text,
                    borderColor: theme.border,
                  },
                ]}
                value={newPwd}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => confirmPasswordInputRef.current?.focus()}
                onChangeText={setNewPwd}
                placeholder="Min. 8 characters"
                placeholderTextColor={theme.textMuted}
                secureTextEntry
              />
            </View>

            <View style={styles.modalField}>
              <AppText style={[styles.fieldLabel, { color: theme.text }]}>
                Confirm new password
              </AppText>
              <AppTextInput
                ref={confirmPasswordInputRef}
                style={[
                  styles.fieldInput,
                  {
                    backgroundColor: theme.surfaceSecondary,
                    color: theme.text,
                    borderColor: theme.border,
                  },
                ]}
                value={confirmPwd}
                returnKeyType="go"
                onSubmitEditing={() => void handleChangePassword()}
                onChangeText={setConfirmPwd}
                placeholder="Re-enter new password"
                placeholderTextColor={theme.textMuted}
                secureTextEntry
              />
            </View>

            <PrimaryButton
              label="Update Password"
              loading={changingPwd}
              disabled={changingPwd}
              onPress={() => void handleChangePassword()}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Logged-in Devices Modal */}
      <Modal visible={sessionsModalVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: theme.surfacePrimary,
                padding: 20,
                paddingBottom: insets.bottom + 20,
                maxHeight: '80%',
              },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <View>
                <AppText style={[styles.modalTitle, { color: theme.text }]}>
                  Active devices ({sessions.length})
                </AppText>
                <AppText style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
                  Devices signed into your Gantbya Pay account
                </AppText>
              </View>
              <Pressable onPress={() => setSessionsModalVisible(false)} hitSlop={8}>
                <SymbolView
                  name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                  size={24}
                  tintColor={theme.textMuted}
                />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ marginTop: 14 }}>
              {sessions.length > 0 ? (
                sessions.map((sess) => (
                  <View
                    key={sess.id}
                    style={[
                      styles.deviceSessionCard,
                      {
                        backgroundColor: theme.surfaceSecondary,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={styles.deviceSessionLeft}>
                      <SymbolView
                        name={{
                          ios: sess.is_current ? 'laptopcomputer.and.iphone' : 'iphone',
                          android: sess.is_current ? 'devices' : 'smartphone',
                          web: sess.is_current ? 'devices' : 'smartphone',
                        }}
                        size={IconSizes.medium}
                        tintColor={sess.is_current ? theme.actionPrimary : theme.textSecondary}
                      />
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.deviceTitleRow}>
                          <AppText style={[styles.deviceName, { color: theme.text }]} numberOfLines={1}>
                            {sess.name || 'Mobile App'}
                          </AppText>
                          {sess.is_current ? <StatusBadge label="THIS DEVICE" tone="success" /> : null}
                        </View>
                        <AppText style={[styles.deviceMeta, { color: theme.textMuted }]}>
                          Last active:{' '}
                          {sess.last_used_at ? new Date(sess.last_used_at).toLocaleDateString() : 'Now'}
                        </AppText>
                      </View>
                    </View>

                    {!sess.is_current ? (
                      <Pressable
                        onPress={() => void handleRevokeSession(sess.id)}
                        style={[styles.revokeButton, { backgroundColor: theme.dangerSoft }]}
                      >
                        <AppText style={[styles.revokeButtonText, { color: theme.danger }]}>
                          Sign Out
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                ))
              ) : (
                <AppText style={[styles.noDevicesText, { color: theme.textMuted }]}>
                  No active sessions found.
                </AppText>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  editHeaderText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 20,
  },
  identityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontFamily: FontFamilies.bold,
    fontSize: 20,
  },
  userInfo: {
    flex: 1,
    gap: 3,
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  userName: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    letterSpacing: -0.2,
  },
  userMeta: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
  },
  section: {
    gap: 8,
  },
  sectionHeading: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 0.6,
    paddingHorizontal: 4,
  },
  optionsGroup: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  optionIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionCopy: {
    flex: 1,
    gap: 1,
  },
  optionTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  optionSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  versionText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 4,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalSheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
  },
  modalSheetContent: {
    padding: 20,
    gap: 16,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    letterSpacing: -0.2,
  },
  modalSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    marginTop: 2,
  },
  modalField: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  fieldInput: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    height: TouchTargets.input,
    fontSize: 15,
  },
  deviceSessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
    gap: 10,
  },
  deviceSessionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  deviceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  deviceName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  deviceMeta: {
    fontFamily: FontFamilies.regular,
    fontSize: 11,
  },
  revokeButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.small,
  },
  revokeButtonText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 12,
  },
  noDevicesText: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
});
