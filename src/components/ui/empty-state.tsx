import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';

import { AppText } from '@/components/typography/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type EmptyStateProps = {
  icon?: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  style,
}: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.surfacePrimary,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: theme.surfaceSecondary }]}>
          <SymbolView
            name={icon}
            size={IconSizes.large}
            tintColor={theme.textMuted}
          />
        </View>
      ) : null}
      <AppText style={[styles.title, { color: theme.text }]}>{title}</AppText>
      {description ? (
        <AppText style={[styles.description, { color: theme.textSecondary }]}>
          {description}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <PrimaryButton
          label={actionLabel}
          onPress={onAction}
          variant="secondary"
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 280,
  },
  button: {
    marginTop: 8,
    minHeight: 42,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
});
