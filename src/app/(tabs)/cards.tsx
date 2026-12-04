import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { TransactionSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import {
  activateCard,
  blockCard,
  deactivateCard,
  getCards,
  issueCard,
  reportLostCard,
  type BlockCardPayload,
  type CardSummary,
} from '@/features/passenger/services/passengerApi';

type ReasonOption = {
  code: BlockCardPayload['reason_code'];
  label: string;
  desc: string;
};

const BLOCK_REASONS: ReasonOption[] = [
  { code: 'lost', label: 'Card Lost', desc: 'Misplaced or can no longer find the card' },
  { code: 'stolen', label: 'Card Stolen', desc: 'Card was taken or stolen by someone else' },
  { code: 'suspicious', label: 'Suspicious Activity', desc: 'Unusual or unauthorized transit charges' },
  { code: 'damaged', label: 'Card Damaged', desc: 'Hardware chip cracked or no longer reading' },
  { code: 'temporary', label: 'Temporarily Block', desc: 'Pause usage while not travelling' },
  { code: 'other', label: 'Other Reason', desc: 'Specify your own reason' },
];

const CARD = {
  active: '#0D4F33',
  inactive: '#334155',
  blocked: '#1E293B',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.72)',
  textMuted: 'rgba(255,255,255,0.52)',
  chip: '#CBD5E1',
  chipBlocked: '#64748B',
  chipLine: 'rgba(15,23,42,0.28)',
  pill: 'rgba(255,255,255,0.16)',
};

function getReasonLabel(code?: string | null, fallbackReason?: string | null): string {
  if (!code && !fallbackReason) return 'Temporarily Blocked';
  const found = BLOCK_REASONS.find((r) => r.code === code);
  if (found) return found.label;
  if (fallbackReason) return fallbackReason;
  return code ? code.replace(/_/g, ' ').toUpperCase() : 'Blocked';
}

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  busy?: boolean;
  footer?: ReactNode;
  children: ReactNode;
};

function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  busy = false,
  footer,
  children,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const theme = useTheme();

  const closeIfIdle = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={closeIfIdle}
    >
      <KeyboardAvoidingView
        style={styles.sheetRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={closeIfIdle}>
          <View style={styles.backdrop} />
        </Pressable>

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surfacePrimary,
              borderColor: theme.border,
              maxHeight: height * 0.9,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={[styles.sheetHandle, { backgroundColor: theme.border }]} />

          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderText}>
              <AppText style={[styles.modalTitle, { color: theme.text }]}>{title}</AppText>
              {subtitle ? (
                <AppText style={[styles.modalSubtitle, { color: theme.textMuted }]} numberOfLines={1}>
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            <Pressable disabled={busy} onPress={closeIfIdle} hitSlop={10}>
              <SymbolView
                name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                size={24}
                tintColor={theme.textMuted}
              />
            </Pressable>
          </View>

          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetScrollContent}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>

          {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function CardVisual({
  card,
  serial,
  isActive,
  isBlocked,
}: {
  card: CardSummary;
  serial: string;
  isActive: boolean;
  isBlocked: boolean;
}) {
  const bg = isBlocked ? CARD.blocked : isActive ? CARD.active : CARD.inactive;
  const dotColor = isBlocked ? '#94A3B8' : isActive ? '#4ADE80' : '#CBD5E1';

  return (
    <View style={[styles.nfcCardVisual, { backgroundColor: bg }]}>
      <View style={styles.cardVisualTop}>
        <View>
          <AppText style={styles.cardBrand}>GANTBYA PAY</AppText>
          <AppText style={styles.cardType}>NFC TRANSIT CARD</AppText>
        </View>
        <SymbolView
          name={{
            ios: isBlocked ? 'lock.fill' : 'wave.3.right',
            android: isBlocked ? 'lock' : 'nfc',
            web: isBlocked ? 'lock' : 'nfc',
          }}
          size={24}
          tintColor={CARD.textPrimary}
        />
      </View>

      <View style={[styles.chip, isBlocked && styles.chipBlocked]}>
        <View style={styles.chipLineH1} />
        <View style={styles.chipLineH2} />
        <View style={styles.chipLineV} />
      </View>

      <AppText style={[styles.cardVisualNumber, isBlocked && styles.dimText]} numberOfLines={1}>
        {serial}
      </AppText>

      <View style={styles.cardVisualBottom}>
        <View style={styles.cardLabelWrap}>
          <AppText style={styles.cardVisualLabelSmall}>CARD LABEL</AppText>
          <AppText style={styles.cardVisualName} numberOfLines={1}>
            {card.label || 'Gantbya Transit'}
          </AppText>
        </View>
        <View style={styles.visualBadge}>
          <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
          <AppText style={styles.visualBadgeText}>
            {card.status === 'inactive'
              ? 'DEACTIVATED'
              : (card.status_label || card.status).toUpperCase()}
          </AppText>
        </View>
      </View>
    </View>
  );
}

function ControlButton({
  label,
  ios,
  android,
  onPress,
  disabled,
  tint,
  style,
}: {
  label: string;
  ios: string;
  android: string;
  onPress: () => void;
  disabled?: boolean;
  tint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.controlBtn,
        { backgroundColor: theme.surfacePrimary, borderColor: theme.border },
        style,
        disabled && styles.buttonDisabled,
        pressed && !disabled && { backgroundColor: theme.surfaceSecondary },
      ]}
    >
      <SymbolView
        name={{ ios: ios as any, android: android as any, web: android as any }}
        size={IconSizes.medium}
        tintColor={tint || theme.text}
      />
      <AppText style={[styles.controlBtnText, { color: theme.text }]}>{label}</AppText>
    </Pressable>
  );
}

export default function CardsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  const [cards, setCards] = useState<CardSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const issueInProgress = useRef(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [manageCardVisible, setManageCardVisible] = useState(false);
  const [cardToManage, setCardToManage] = useState<CardSummary | null>(null);
  const cardActionInProgress = useRef(false);
  const blockInProgress = useRef(false);

  const [registerModalVisible, setRegisterModalVisible] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);

  const [blockModalVisible, setBlockModalVisible] = useState(false);
  const [cardToBlock, setCardToBlock] = useState<CardSummary | null>(null);
  const [selectedReasonCode, setSelectedReasonCode] = useState<BlockCardPayload['reason_code']>('temporary');
  const [reasonDetailsInput, setReasonDetailsInput] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState(false);

  const loadCards = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await getCards();
      if (res.ok && res.data) {
        setCards((res.data.cards || []).slice(0, 1));
      }
    } catch {
      // Ignored
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadCards();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadCards]);

  const handleRegisterSubmit = async () => {
    if (issueInProgress.current) return;
    if (cards.length > 0) {
      setRegisterError('Each passenger can have only one registered transit card.');
      return;
    }

    setRegisterError(null);
    issueInProgress.current = true;
    setRegistering(true);

    try {
      const res = await issueCard();
      if (res.ok) {
        setRegisterModalVisible(false);
        await loadCards(true);
      } else {
        setRegisterError(res.message || 'Unable to register card.');
      }
    } catch {
      setRegisterError('Network failure. Please try again.');
    } finally {
      issueInProgress.current = false;
      setRegistering(false);
    }
  };

  const handleOpenBlockModal = (card: CardSummary) => {
    setManageCardVisible(false);
    setCardToManage(null);
    setCardToBlock(card);
    setSelectedReasonCode('temporary');
    setReasonDetailsInput('');
    setBlockError(null);
    setBlockModalVisible(true);
  };

  const handleCloseBlockModal = () => {
    setBlockModalVisible(false);
    setCardToBlock(null);
  };

  const handleConfirmBlockSubmit = async () => {
    if (!cardToBlock || blockInProgress.current) return;

    if (selectedReasonCode === 'other' && !reasonDetailsInput.trim()) {
      setBlockError('Please provide an explanation for choosing "Other Reason".');
      return;
    }

    setBlockError(null);
    blockInProgress.current = true;
    setBlocking(true);

    try {
      const res = await blockCard(cardToBlock.id, {
        reason_code: selectedReasonCode,
        reason_details: reasonDetailsInput.trim() || undefined,
      });

      if (res.ok) {
        setBlockModalVisible(false);
        setCardToBlock(null);
        await loadCards(true);
        Alert.alert('Card Blocked', 'Your card has been blocked from transit taps and payments.');
      } else {
        setBlockError(res.message || 'Could not block card. Please try again.');
      }
    } catch {
      setBlockError('Connection error while contacting server. Please retry.');
    } finally {
      blockInProgress.current = false;
      setBlocking(false);
    }
  };

  const handleCardAction = async (cardId: number, action: 'activate' | 'deactivate' | 'report-lost') => {
    if (cardActionInProgress.current) return;
    cardActionInProgress.current = true;
    setActionLoadingId(cardId);
    try {
      let res;
      if (action === 'activate') res = await activateCard(cardId);
      else if (action === 'deactivate') res = await deactivateCard(cardId);
      else if (action === 'report-lost') res = await reportLostCard(cardId);

      if (res?.ok) {
        setManageCardVisible(false);
        setCardToManage(null);
        await loadCards(true);
        if (action === 'report-lost') {
          Alert.alert('Card Reported Lost', 'Your card has been reported lost and can no longer be used.');
        } else if (action === 'deactivate') {
          Alert.alert('Card Deactivated', 'Your card is deactivated. You can reactivate it later.');
        } else {
          Alert.alert('Card Activated', 'Your card is active and ready to use.');
        }
      } else {
        Alert.alert('Action Failed', res?.message || 'Could not complete action.');
      }
    } catch {
      Alert.alert('Error', 'Connection error performing card action.');
    } finally {
      cardActionInProgress.current = false;
      setActionLoadingId(null);
    }
  };

  const handleReportLostPress = (card: CardSummary) => {
    Alert.alert(
      'Report Lost Card',
      'Report this card as lost? It will be blocked immediately and cannot be reactivated.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Report Lost', style: 'destructive', onPress: () => void handleCardAction(card.id, 'report-lost') },
      ],
    );
  };

  const handleDeactivatePress = (card: CardSummary) => {
    Alert.alert(
      'Deactivate Transit Card',
      'This temporarily disables the card. You can reactivate it later.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Deactivate', style: 'destructive', onPress: () => void handleCardAction(card.id, 'deactivate') },
      ],
    );
  };

  const handleActivatePress = (card: CardSummary) => {
    const isBlocked = card.status === 'blocked';
    Alert.alert(
      isBlocked ? 'Unblock Transit Card' : 'Activate Transit Card',
      isBlocked
        ? 'Unblock this card and allow it to be used for transit payments again?'
        : 'Activate this card for transit payments?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isBlocked ? 'Unblock' : 'Activate',
          onPress: () => void handleCardAction(card.id, 'activate'),
        },
      ],
    );
  };

  const openCardManagement = (card: CardSummary) => {
    setCardToManage(card);
    setManageCardVisible(true);
  };

  const closeCardManagement = () => {
    setManageCardVisible(false);
    setCardToManage(null);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppScreenHeader
        title="Transit Card"
        subtitle={cards.length > 0 ? '1 card linked' : 'No card issued'}
        backButton={{ fallbackHref: '/(tabs)/home' }}
        rightAction={
          !loading && cards.length === 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setRegisterModalVisible(true)}
              style={[styles.issueHeaderBtn, { backgroundColor: theme.actionPrimary }]}
            >
              <AppText style={styles.issueHeaderText}>Issue</AppText>
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadCards(true)}
            tintColor={theme.actionPrimary}
          />
        }
      >
        {loading && !refreshing ? (
          <TransactionSkeleton count={2} />
        ) : cards.length > 0 ? (
          <View style={styles.cardsContainer}>
            {cards.slice(0, 1).map((card) => {
              const isActive = card.status === 'active';
              const isBlocked = card.status === 'blocked';
              const isLost = card.status === 'lost';
              const isBusy = actionLoadingId === card.id;
              const displaySerial =
                card.masked_code ||
                (card.last_four
                  ? `•••• •••• •••• ${card.last_four}`
                  : card.card_uid || card.uid || 'TRANSIT CARD');

              return (
                <View key={card.id} style={styles.cardItem}>
                  <CardVisual
                    card={card}
                    serial={displaySerial}
                    isActive={isActive}
                    isBlocked={isBlocked || isLost}
                  />

                  {isBlocked ? (
                    <StatusBanner
                      tone="warning"
                      title="Card Blocked"
                      message={`Reason: ${getReasonLabel(card.blocked_reason_code, card.status_reason)}${
                        card.blocked_reason_details ? ` — "${card.blocked_reason_details}"` : ''
                      }. Use Manage Card to unblock it.`}
                    />
                  ) : null}

                  {isLost ? (
                    <StatusBanner
                      tone="error"
                      title="Card Reported Lost"
                      message="This card is permanently restricted and cannot be reactivated. Contact support for help."
                    />
                  ) : null}

                  {card.status === 'inactive' ? (
                    <StatusBanner
                      tone="neutral"
                      title="Card Deactivated"
                      message="This card cannot be used for transit payments until reactivated."
                    />
                  ) : null}

                  {!isLost ? (
                    <View style={styles.cardControls}>
                      {isActive && card.is_usable !== false ? (
                        <PrimaryButton
                          label="Show QR Pass"
                          onPress={() => router.push('/passenger/qr' as never)}
                          style={{ flex: 1 }}
                        />
                      ) : null}
                      <PrimaryButton
                        label={isBusy ? 'Updating…' : 'Manage Card'}
                        variant="secondary"
                        disabled={isBusy}
                        onPress={() => openCardManagement(card)}
                        style={{ flex: 1 }}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState
            icon={{ ios: 'wave.3.right', android: 'nfc', web: 'nfc' }}
            title="No transit card"
            description="Issue a Gantbya Pay transit card to your account and activate it for bus rides."
            actionLabel="Issue Transit Card"
            onAction={() => setRegisterModalVisible(true)}
          />
        )}
      </ScrollView>

      <BottomSheet
        visible={manageCardVisible}
        onClose={closeCardManagement}
        busy={actionLoadingId !== null}
        title="Manage transit card"
        subtitle={
          cardToManage?.masked_code ||
          (cardToManage?.last_four
            ? `Card ending in ${cardToManage.last_four}`
            : cardToManage?.card_uid || cardToManage?.uid || 'Selected Card')
        }
      >
        {cardToManage ? (
          <>
            <AppText style={[styles.manageCardStatus, { color: theme.textSecondary }]}>
              Status:{' '}
              {cardToManage.status === 'inactive'
                ? 'Deactivated'
                : cardToManage.status_label || cardToManage.status}
            </AppText>
            <View style={styles.manageActions}>
              {cardToManage.status === 'active' && cardToManage.is_usable !== false ? (
                <ControlButton
                  label="Show QR"
                  ios="qrcode"
                  android="qr_code"
                  tint={theme.actionPrimary}
                  style={styles.manageAction}
                  onPress={() => {
                    closeCardManagement();
                    router.push('/passenger/qr' as never);
                  }}
                />
              ) : null}
              {cardToManage.status === 'active' ? (
                <ControlButton
                  label="Deactivate"
                  ios="pause.circle"
                  android="pause_circle"
                  tint={theme.textSecondary}
                  disabled={actionLoadingId === cardToManage.id}
                  style={styles.manageAction}
                  onPress={() => handleDeactivatePress(cardToManage)}
                />
              ) : null}
              {cardToManage.status === 'inactive' || cardToManage.status === 'pending' ? (
                <ControlButton
                  label="Activate"
                  ios="play.circle"
                  android="play_circle"
                  tint={theme.actionPrimary}
                  disabled={actionLoadingId === cardToManage.id}
                  style={styles.manageAction}
                  onPress={() => handleActivatePress(cardToManage)}
                />
              ) : null}
              {cardToManage.status === 'blocked' ? (
                <ControlButton
                  label="Unblock"
                  ios="lock.open"
                  android="lock_open"
                  tint={theme.actionPrimary}
                  disabled={actionLoadingId === cardToManage.id}
                  style={styles.manageAction}
                  onPress={() => handleActivatePress(cardToManage)}
                />
              ) : null}
              {['active', 'inactive', 'pending'].includes(cardToManage.status) ? (
                <>
                  <ControlButton
                    label="Block"
                    ios="lock"
                    android="lock"
                    tint={theme.warning}
                    disabled={actionLoadingId === cardToManage.id}
                    style={styles.manageAction}
                    onPress={() => handleOpenBlockModal(cardToManage)}
                  />
                  <ControlButton
                    label="Report Lost"
                    ios="exclamationmark.triangle"
                    android="warning"
                    tint={theme.danger}
                    disabled={actionLoadingId === cardToManage.id}
                    style={styles.manageAction}
                    onPress={() => handleReportLostPress(cardToManage)}
                  />
                </>
              ) : null}
            </View>
            {actionLoadingId === cardToManage.id ? (
              <View style={styles.busyRow}>
                <ActivityIndicator size="small" color={theme.actionPrimary} />
                <AppText style={[styles.busyText, { color: theme.textSecondary }]}>
                  Updating card…
                </AppText>
              </View>
            ) : null}
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={blockModalVisible}
        onClose={handleCloseBlockModal}
        busy={blocking}
        title="Block transit card"
        subtitle={
          cardToBlock?.masked_code ||
          (cardToBlock?.last_four
            ? `Card ending in ${cardToBlock.last_four}`
            : cardToBlock?.card_uid || cardToBlock?.uid || 'Selected Card')
        }
        footer={
          <View style={styles.blockActions}>
            <PrimaryButton
              label="Cancel"
              variant="secondary"
              disabled={blocking}
              onPress={handleCloseBlockModal}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              label="Confirm Block"
              variant="danger"
              loading={blocking}
              disabled={blocking}
              onPress={handleConfirmBlockSubmit}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <AppText style={[styles.reasonSectionLabel, { color: theme.text }]}>
          Select a reason
        </AppText>

        <View style={styles.reasonsList}>
          {BLOCK_REASONS.map((reason) => {
            const isSelected = selectedReasonCode === reason.code;
            return (
              <Pressable
                key={reason.code}
                disabled={blocking}
                onPress={() => {
                  setSelectedReasonCode(reason.code);
                  setBlockError(null);
                }}
                style={[
                  styles.reasonCard,
                  {
                    backgroundColor: isSelected ? theme.brandSoft : theme.surfaceSecondary,
                    borderColor: isSelected ? theme.actionPrimary : theme.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.radioCircle,
                    { borderColor: isSelected ? theme.actionPrimary : theme.border },
                  ]}
                >
                  {isSelected ? (
                    <View style={[styles.radioInner, { backgroundColor: theme.actionPrimary }]} />
                  ) : null}
                </View>
                <View style={styles.reasonTextWrap}>
                  <AppText style={[styles.reasonLabelText, { color: theme.text }]}>
                    {reason.label}
                  </AppText>
                  <AppText style={[styles.reasonDescText, { color: theme.textSecondary }]}>
                    {reason.desc}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.field}>
          <AppText style={[styles.fieldLabel, { color: theme.text }]}>
            {selectedReasonCode === 'other'
              ? 'Reason explanation (required)'
              : 'Additional details (optional)'}
          </AppText>
          <AppTextInput
            style={[
              styles.textArea,
              {
                backgroundColor: theme.surfaceSecondary,
                borderColor: theme.border,
                color: theme.text,
              },
            ]}
            value={reasonDetailsInput}
            onChangeText={(val) => {
              setReasonDetailsInput(val);
              setBlockError(null);
            }}
            placeholder={
              selectedReasonCode === 'other'
                ? 'Explain why you are blocking this card'
                : 'Add optional context'
            }
            placeholderTextColor={theme.textMuted}
            multiline
            numberOfLines={3}
            editable={!blocking}
          />
        </View>

        {blockError ? <StatusBanner tone="error" message={blockError} /> : null}
      </BottomSheet>

      <BottomSheet
        visible={registerModalVisible}
        onClose={() => setRegisterModalVisible(false)}
        busy={registering}
        title="Issue transit card"
        footer={
          <PrimaryButton
            label={registering ? 'Issuing…' : 'Issue Card'}
            loading={registering}
            onPress={handleRegisterSubmit}
            disabled={registering}
          />
        }
      >
        <View style={styles.form}>
          <AppText style={[styles.fieldHelp, { color: theme.textSecondary }]}>
            Issue a Gantbya Pay transit card to your account. You can activate it right after.
          </AppText>
          {registerError ? <StatusBanner tone="error" message={registerError} /> : null}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  issueHeaderBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.medium,
  },
  issueHeaderText: {
    color: '#FFFFFF',
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 16,
  },
  cardsContainer: {
    gap: 16,
  },
  cardItem: {
    gap: 14,
  },
  nfcCardVisual: {
    minHeight: 196,
    borderRadius: Radius.large,
    padding: 20,
    justifyContent: 'space-between',
  },
  cardVisualTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardBrand: {
    color: CARD.textPrimary,
    fontFamily: FontFamilies.bold,
    fontSize: 14,
    letterSpacing: 1.2,
  },
  cardType: {
    color: CARD.textSecondary,
    fontFamily: FontFamilies.medium,
    fontSize: 10,
    letterSpacing: 1.4,
    marginTop: 2,
  },
  chip: {
    width: 40,
    height: 30,
    borderRadius: 6,
    backgroundColor: CARD.chip,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipBlocked: {
    backgroundColor: CARD.chipBlocked,
  },
  chipLineH1: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: CARD.chipLine,
  },
  chipLineH2: {
    position: 'absolute',
    top: 20,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: CARD.chipLine,
  },
  chipLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: CARD.chipLine,
  },
  cardVisualNumber: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 17,
    letterSpacing: 1.8,
    color: CARD.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  dimText: {
    color: CARD.textSecondary,
  },
  cardVisualBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 12,
  },
  cardLabelWrap: {
    flex: 1,
  },
  cardVisualLabelSmall: {
    fontFamily: FontFamilies.medium,
    fontSize: 9,
    letterSpacing: 1.2,
    color: CARD.textMuted,
  },
  cardVisualName: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    color: CARD.textPrimary,
    marginTop: 2,
  },
  visualBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: CARD.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  visualBadgeText: {
    color: CARD.textPrimary,
    fontFamily: FontFamilies.semiBold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  cardControls: {
    flexDirection: 'row',
    gap: 10,
  },
  manageCardStatus: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    marginBottom: Spacing.three,
  },
  manageActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  manageAction: {
    minWidth: '47%',
    flex: 1,
  },
  controlBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  controlBtnText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    textAlign: 'center',
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  busyText: {
    fontSize: 12,
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 12,
  },
  modalHeaderText: {
    flex: 1,
  },
  modalTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
  },
  modalSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    marginTop: 2,
  },
  sheetScroll: {
    flexShrink: 1,
  },
  sheetScrollContent: {
    paddingBottom: 14,
  },
  sheetFooter: {
    paddingTop: 8,
  },
  reasonSectionLabel: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
    marginBottom: 8,
  },
  reasonsList: {
    gap: 8,
    marginBottom: 14,
  },
  reasonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  reasonTextWrap: {
    flex: 1,
  },
  reasonLabelText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  reasonDescText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    marginTop: 1,
  },
  form: {
    gap: 12,
  },
  field: {
    gap: 6,
    marginBottom: 12,
  },
  fieldLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  fieldHelp: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  textArea: {
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 80,
    textAlignVertical: 'top',
    fontSize: 14,
    borderWidth: 1,
  },
  blockActions: {
    flexDirection: 'row',
    gap: 10,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
