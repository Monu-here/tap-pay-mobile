import { type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { AppBackButton, type AppBackButtonProps } from '@/components/ui/app-back-button';
import { IconSizes, Radius, ScreenLayout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppScreenHeaderProps = {
  title: string;
  subtitle?: string;
  backButton?: AppBackButtonProps;
  showBack?: boolean;
  rightAction?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function AppScreenHeader({
  title,
  subtitle,
  backButton,
  showBack = true,
  rightAction,
  style,
}: AppScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + Spacing.two,
          backgroundColor: theme.surfacePrimary,
          borderBottomColor: theme.border,
        },
        style,
      ]}
    >
      {showBack ? <AppBackButton {...backButton} /> : <View style={styles.actionSpacer} />}
      <View style={styles.titleContainer}>
        <AppText style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {rightAction ?? <View style={styles.actionSpacer} />}
    </View>
  );
}

export type AppHeaderIconButtonProps = {
  accessibilityLabel: string;
  icon: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
  onPress: () => void;
};

export function AppHeaderIconButton({
  accessibilityLabel,
  icon,
  onPress,
}: AppHeaderIconButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
        pressed && styles.pressed,
      ]}
      hitSlop={6}
    >
      <SymbolView
        name={icon}
        size={IconSizes.medium}
        tintColor={theme.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: ScreenLayout.headerMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: ScreenLayout.horizontalPadding,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
  },
  actionSpacer: {
    width: 40,
    height: 40,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
