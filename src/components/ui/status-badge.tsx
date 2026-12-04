import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/typography/app-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand';

export function StatusBadge({
  label,
  tone = 'neutral',
  style,
}: {
  label: string;
  tone?: StatusTone;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();

  const colors = (() => {
    switch (tone) {
      case 'success':
        return { bg: theme.successSoft, text: theme.success };
      case 'warning':
        return { bg: theme.warningSoft, text: theme.warning };
      case 'danger':
        return { bg: theme.dangerSoft, text: theme.danger };
      case 'info':
        return { bg: theme.infoSoft, text: theme.info };
      case 'brand':
        return { bg: theme.brandSoft, text: theme.brandText };
      case 'neutral':
      default:
        return { bg: theme.surfaceSecondary, text: theme.textSecondary };
    }
  })();

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }, style]}>
      <AppText style={[styles.text, { color: colors.text }]} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.xs,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
