import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SupportSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import {
  createSupportTicket,
  getSupportTicket,
  getSupportTickets,
  replyToSupportTicket,
  type SupportTicket,
} from '@/features/passenger/services/passengerApi';
import { useKeyboardDismissOnBlur } from '@/hooks/use-keyboard-dismiss-on-blur';
import { useTheme } from '@/hooks/use-theme';

const CATEGORIES: { id: SupportTicket['category']; label: string }[] = [
  { id: 'payment_dispute', label: 'Payment dispute' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'card', label: 'Transit card' },
  { id: 'journey', label: 'Journey' },
  { id: 'account', label: 'Account' },
  { id: 'other', label: 'Other' },
];

function statusLabel(status: SupportTicket['status']): string {
  return status.replaceAll('_', ' ');
}

function statusTone(status: SupportTicket['status']) {
  if (status === 'resolved' || status === 'closed') return 'success' as const;
  if (status === 'in_progress' || status === 'open') return 'info' as const;
  return 'neutral' as const;
}

export default function SupportScreen() {
  const insets = useSafeAreaInsets();
  useKeyboardDismissOnBlur();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createVisible, setCreateVisible] = useState(false);
  const [category, setCategory] = useState<SupportTicket['category']>('other');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);

  const loadTickets = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const result = await getSupportTickets();
      if (!result.ok || !result.data) {
        setLoadError(result.message || 'Could not load your support requests.');
        return;
      }
      setTickets(result.data.tickets);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Network error loading support requests.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadTickets();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadTickets]);

  const openTicket = async (ticket: SupportTicket) => {
    setLoadError(null);
    const result = await getSupportTicket(ticket.reference);
    if (!result.ok || !result.data) {
      setLoadError(result.message || 'Could not load this support request.');
      return;
    }
    setSelected(result.data.ticket);
  };

  const submitTicket = async () => {
    Keyboard.dismiss();
    setFormError(null);
    if (subject.trim().length < 5 || message.trim().length < 10) {
      setFormError('Add a subject and at least 10 characters describing the issue.');
      return;
    }
    if (category === 'payment_dispute' && transactionReference.trim().length !== 26) {
      setFormError('Enter the 26-character Gantbya Pay transaction reference for the payment.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createSupportTicket({
        category,
        subject: subject.trim(),
        message: message.trim(),
        ...(category === 'payment_dispute'
          ? { transaction_reference: transactionReference.trim() }
          : {}),
      });
      if (!result.ok || !result.data) {
        setFormError(result.message || 'Could not submit your request.');
        return;
      }
      setCreateVisible(false);
      setSubject('');
      setMessage('');
      setTransactionReference('');
      await loadTickets(true);
      setSelected(result.data.ticket);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Network error submitting your request.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitReply = async () => {
    Keyboard.dismiss();
    if (!selected || reply.trim().length < 2) {
      Alert.alert('Reply required', 'Enter a message before sending your reply.');
      return;
    }
    setReplying(true);
    try {
      const result = await replyToSupportTicket(selected.reference, reply.trim());
      if (!result.ok || !result.data) {
        Alert.alert('Reply not sent', result.message || 'Please try again.');
        return;
      }
      setSelected(result.data.ticket);
      setReply('');
      await loadTickets(true);
    } catch (error) {
      Alert.alert('Reply not sent', error instanceof Error ? error.message : 'Network error.');
    } finally {
      setReplying(false);
    }
  };

  const closeCreate = () => {
    if (submitting) return;
    Keyboard.dismiss();
    if (subject || message || transactionReference) {
      Alert.alert('Discard this request?', 'Your unsent support request will be discarded.', [
        { text: 'Continue editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            setSubject('');
            setMessage('');
            setTransactionReference('');
            setFormError(null);
            setCreateVisible(false);
          },
        },
      ]);
      return;
    }
    setCreateVisible(false);
  };

  return (
    <View style={styles.container}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <AppScreenHeader
        title={selected ? 'Support request' : 'Help & support'}
        backButton={{
          onPress: selected ? () => setSelected(null) : undefined,
          fallbackHref: '/(tabs)/home',
        }}
        rightAction={
          !selected ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setFormError(null);
                setCreateVisible(true);
              }}
              style={styles.newButton}
            >
              <AppText style={styles.newButtonText}>New</AppText>
            </Pressable>
          ) : null
        }
      />

      {selected ? (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.ticketHeaderCard}>
            <View style={styles.ticketHeaderTop}>
              <AppText style={styles.ticketSubject}>{selected.subject}</AppText>
              <StatusBadge label={statusLabel(selected.status)} tone={statusTone(selected.status)} />
            </View>
            <AppText style={styles.ticketMeta}>
              #{selected.reference} ·{' '}
              {CATEGORIES.find((item) => item.id === selected.category)?.label ?? selected.category}
            </AppText>
            {selected.transaction_reference ? (
              <AppText style={styles.ticketMeta}>
                Payment reference: {selected.transaction_reference}
              </AppText>
            ) : null}
          </View>

          <View style={styles.messagesList}>
            {(selected.messages ?? []).map((item) => (
              <View
                key={item.id}
                style={[styles.messageCard, item.is_staff && styles.staffMessage]}
              >
                <View style={styles.messageHeaderRow}>
                  <AppText style={[styles.messageAuthor, item.is_staff && styles.staffAuthor]}>
                    {item.is_staff ? 'Gantbya Pay Support' : 'You'}
                  </AppText>
                  <AppText style={styles.ticketMeta}>
                    {item.created_at ? new Date(item.created_at).toLocaleString() : 'Time unavailable'}
                  </AppText>
                </View>
                <AppText style={styles.messageBody}>{item.body}</AppText>
              </View>
            ))}
          </View>

          {selected.status === 'closed' ? (
            <StatusBanner
              tone="neutral"
              message="This request is closed. Create a new request if you need more help."
            />
          ) : (
            <View style={styles.replyBox}>
              <AppTextInput
                accessibilityLabel="Support reply"
                style={[styles.input, styles.replyInput]}
                value={reply}
                onChangeText={setReply}
                placeholder="Write a reply…"
                placeholderTextColor={theme.tokens.textMuted}
                multiline
                maxLength={2000}
                textAlignVertical="top"
              />
              <PrimaryButton
                title="Send reply"
                onPress={() => void submitReply()}
                loading={replying}
                disabled={replying || !reply.trim()}
              />
            </View>
          )}
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          automaticallyAdjustKeyboardInsets
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadTickets(true)}
              tintColor={theme.tokens.actionPrimary}
            />
          }
        >
          <AppText style={styles.intro}>
            Report payment disputes, transit card issues, or account questions directly to Gantbya Pay Support.
          </AppText>

          {loading && !refreshing ? <SupportSkeleton /> : null}
          {loadError ? (
            <StatusBanner
              tone="error"
              message={loadError}
              actionLabel="Retry"
              onAction={() => void loadTickets(true)}
            />
          ) : null}

          {!loading && !loadError && tickets.length === 0 ? (
            <EmptyState
              icon={{ ios: 'bubble.left.and.bubble.right', android: 'support_agent', web: 'support_agent' }}
              title="No support requests yet"
              description="Tap New above whenever you need help from our support team."
              actionLabel="Create request"
              onAction={() => {
                setFormError(null);
                setCreateVisible(true);
              }}
            />
          ) : null}

          {tickets.length > 0 ? (
            <View style={styles.groupedSurface}>
              {tickets.map((ticket, index) => (
                <Pressable
                  key={ticket.reference}
                  accessibilityRole="button"
                  onPress={() => void openTicket(ticket)}
                  style={[styles.ticketRow, index > 0 && styles.rowDivider]}
                >
                  <View style={styles.ticketRowMain}>
                    <AppText style={styles.ticketSubject}>{ticket.subject}</AppText>
                    <AppText style={styles.ticketMeta}>
                      {CATEGORIES.find((item) => item.id === ticket.category)?.label ?? ticket.category}{' '}
                      · #{ticket.reference}
                    </AppText>
                    {ticket.transaction_reference ? (
                      <AppText style={styles.ticketMeta}>Payment {ticket.transaction_reference}</AppText>
                    ) : null}
                  </View>
                  <StatusBadge label={statusLabel(ticket.status)} tone={statusTone(ticket.status)} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}

      <Modal visible={createVisible} transparent animationType="slide" onRequestClose={closeCreate}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalOverlayContent}>
            <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} />
            <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, Spacing.four) }]}>
              <View style={styles.modalHandle} />
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderText}>
                  <AppText style={styles.modalTitle}>New support request</AppText>
                  <AppText style={styles.helperText}>
                    Our team reviews requests and responds directly in this thread.
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close support form"
                  onPress={closeCreate}
                  hitSlop={8}
                >
                  <SymbolView
                    name={{ ios: 'xmark', android: 'close', web: 'close' }}
                    size={20}
                    tintColor={theme.tokens.textSecondary}
                  />
                </Pressable>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                automaticallyAdjustKeyboardInsets
                contentContainerStyle={styles.formContent}
              >
                <AppText style={styles.fieldLabel}>Issue category</AppText>
                <View style={styles.categoryWrap}>
                  {CATEGORIES.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: category === item.id }}
                      onPress={() => setCategory(item.id)}
                      style={[styles.categoryChip, category === item.id && styles.categoryChipSelected]}
                    >
                      <AppText
                        style={[
                          styles.categoryText,
                          category === item.id && styles.categoryTextSelected,
                        ]}
                      >
                        {item.label}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                {category === 'payment_dispute' ? (
                  <>
                    <AppText style={styles.fieldLabel}>Gantbya Pay transaction reference</AppText>
                    <AppTextInput
                      accessibilityLabel="Transaction reference"
                      style={styles.input}
                      value={transactionReference}
                      onChangeText={setTransactionReference}
                      placeholder="26-character wallet reference"
                      placeholderTextColor={theme.tokens.textMuted}
                      autoCapitalize="characters"
                      maxLength={26}
                    />
                  </>
                ) : null}
                <AppText style={styles.fieldLabel}>Subject</AppText>
                <AppTextInput
                  accessibilityLabel="Support request subject"
                  style={styles.input}
                  value={subject}
                  onChangeText={setSubject}
                  placeholder="Briefly describe the issue"
                  placeholderTextColor={theme.tokens.textMuted}
                  maxLength={120}
                />
                <AppText style={styles.fieldLabel}>Details</AppText>
                <AppTextInput
                  accessibilityLabel="Support request details"
                  style={[styles.input, styles.messageInput]}
                  value={message}
                  onChangeText={setMessage}
                  placeholder="Include dates and relevant details. Do not include passwords or OTPs."
                  placeholderTextColor={theme.tokens.textMuted}
                  multiline
                  maxLength={2000}
                  textAlignVertical="top"
                />
                {formError ? <StatusBanner tone="error" message={formError} /> : null}
                <PrimaryButton
                  title="Submit request"
                  onPress={() => void submitTicket()}
                  loading={submitting}
                />
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>) {
  const { tokens } = theme;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: tokens.background },
    newButton: {
      paddingVertical: 6,
      paddingHorizontal: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: Radius.pill,
      backgroundColor: tokens.actionPrimary,
    },
    newButtonText: {
      color: tokens.actionPrimaryText,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    content: { padding: Spacing.four, gap: Spacing.four },
    intro: {
      color: tokens.textSecondary,
      fontSize: 14,
      fontFamily: FontFamilies.regular,
      lineHeight: 20,
    },
    groupedSurface: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      overflow: 'hidden',
    },
    ticketRow: {
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three + 2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.three,
    },
    rowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    ticketRowMain: { flex: 1, gap: 3 },
    ticketSubject: {
      color: tokens.textPrimary,
      fontSize: 15,
      fontFamily: FontFamilies.semiBold,
      flexShrink: 1,
    },
    ticketMeta: {
      color: tokens.textMuted,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
    },
    helperText: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      lineHeight: 18,
    },
    ticketHeaderCard: {
      padding: Spacing.four,
      gap: Spacing.one + 2,
      borderRadius: Radius.large,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      backgroundColor: tokens.surfacePrimary,
    },
    ticketHeaderTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: Spacing.two,
    },
    messagesList: {
      gap: Spacing.three,
    },
    messageCard: {
      padding: Spacing.three + 2,
      gap: Spacing.one + 2,
      borderRadius: Radius.medium,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      backgroundColor: tokens.surfacePrimary,
    },
    staffMessage: {
      backgroundColor: tokens.brandTint,
      borderColor: tokens.actionPrimary,
    },
    messageHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: Spacing.two,
    },
    messageAuthor: {
      color: tokens.textPrimary,
      fontFamily: FontFamilies.semiBold,
      fontSize: 12,
    },
    staffAuthor: {
      color: tokens.actionPrimary,
    },
    messageBody: {
      color: tokens.textPrimary,
      fontSize: 14,
      fontFamily: FontFamilies.regular,
      lineHeight: 20,
    },
    replyBox: { gap: Spacing.three, paddingTop: Spacing.one },
    input: {
      minHeight: 46,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
      color: tokens.textPrimary,
      fontSize: 14,
      fontFamily: FontFamilies.regular,
    },
    replyInput: {
      minHeight: 86,
      backgroundColor: tokens.surfacePrimary,
    },
    messageInput: { minHeight: 112 },
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    modalOverlayContent: { flex: 1, justifyContent: 'flex-end' },
    modalCard: {
      maxHeight: '90%',
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
      borderTopLeftRadius: Radius.sheet,
      borderTopRightRadius: Radius.sheet,
      backgroundColor: tokens.surfacePrimary,
    },
    modalHandle: {
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: tokens.border,
      marginBottom: Spacing.three,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: Spacing.three,
      paddingBottom: Spacing.three,
    },
    modalHeaderText: { flex: 1, gap: 2 },
    modalTitle: {
      color: tokens.textPrimary,
      fontSize: 18,
      fontFamily: FontFamilies.bold,
    },
    formContent: { gap: Spacing.three, paddingBottom: Spacing.lg },
    fieldLabel: {
      color: tokens.textPrimary,
      fontFamily: FontFamilies.semiBold,
      fontSize: 13,
      marginTop: Spacing.one,
    },
    categoryWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
    categoryChip: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
    },
    categoryChipSelected: {
      backgroundColor: tokens.actionPrimary,
      borderColor: tokens.actionPrimary,
    },
    categoryText: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.medium,
    },
    categoryTextSelected: {
      color: tokens.actionPrimaryText,
      fontFamily: FontFamilies.semiBold,
    },
  });
}
