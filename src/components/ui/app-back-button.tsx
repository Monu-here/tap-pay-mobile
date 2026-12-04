import { router, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { IconSizes, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppBackButtonProps = {
  accessibilityLabel?: string;
  fallbackHref?: Href;
  onPress?: () => void;
  disabled?: boolean;
  tone?: 'default' | 'overlay';
  style?: StyleProp<ViewStyle>;
};

export function AppBackButton({
  accessibilityLabel = 'Go back',
  fallbackHref = '/(tabs)/home',
  onPress,
  disabled = false,
  tone = 'default',
  style,
}: AppBackButtonProps) {
  const theme = useTheme();
  const isOverlay = tone === 'overlay';

  const handlePress = () => {
    Keyboard.dismiss();
    if (onPress) {
      onPress();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace(fallbackHref);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isOverlay ? 'rgba(15, 23, 42, 0.55)' : theme.surfaceSecondary,
          borderColor: isOverlay ? 'rgba(255, 255, 255, 0.18)' : theme.border,
        },
        style,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
      hitSlop={6}
    >
      <SymbolView
        name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
        size={IconSizes.medium}
        tintColor={isOverlay ? '#FFFFFF' : theme.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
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
  disabled: {
    opacity: 0.45,
  },
});
