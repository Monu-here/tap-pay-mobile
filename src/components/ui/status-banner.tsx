import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';

import { AppText } from '@/components/typography/app-text';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type BannerTone = 'error' | 'warning' | 'success' | 'info' | 'neutral';

export type StatusBannerProps = {
  tone?: BannerTone;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
};

const TONE_ICONS: Record<BannerTone, { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }> = {
  error: { ios: 'exclamationmark.circle.fill', android: 'error', web: 'error' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' },
  success: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  info: { ios: 'info.circle.fill', android: 'info', web: 'info' },
  neutral: { ios: 'info.circle', android: 'info_outline', web: 'info_outline' },
};

export function StatusBanner({
  tone = 'info',
  title,
  message,
  actionLabel,
  onAction,
  style,
}: StatusBannerProps) {
  const theme = useTheme();

  const palette = (() => {
    switch (tone) {
      case 'error':
        return { bg: theme.dangerSoft, accent: theme.danger, border: `${theme.danger}33` };
      case 'warning':
        return { bg: theme.warningSoft, accent: theme.warning, border: `${theme.warning}33` };
      case 'success':
        return { bg: theme.successSoft, accent: theme.success, border: `${theme.success}33` };
      case 'info':
        return { bg: theme.infoSoft, accent: theme.info, border: `${theme.info}33` };
      case 'neutral':
      default:
        return { bg: theme.surfaceSecondary, accent: theme.textSecondary, border: theme.border };
    }
  })();

  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      style={[
        styles.container,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      <SymbolView
        name={TONE_ICONS[tone]}
        size={IconSizes.medium}
        tintColor={palette.accent}
        style={styles.icon}
      />
      <View style={styles.copy}>
        {title ? (
          <AppText style={[styles.title, { color: theme.text }]}>{title}</AppText>
        ) : null}
        <AppText style={[styles.message, { color: title ? theme.textSecondary : theme.text }]}>
          {message}
        </AppText>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          hitSlop={8}
          style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
        >
          <AppText style={[styles.actionLabel, { color: palette.accent }]}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  icon: {
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  message: {
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
  },
  actionButton: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 6,
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});
