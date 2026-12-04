import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/typography/app-text';
import { Radius, TouchTargets } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

export type PrimaryButtonProps = Omit<PressableProps, 'style'> & {
  label?: string;
  title?: string;
  variant?: ButtonVariant;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  leadingIcon?: ReactNode;
};

export function PrimaryButton({
  label,
  title,
  variant = 'primary',
  loading = false,
  style,
  labelStyle,
  leadingIcon,
  disabled = false,
  ...rest
}: PrimaryButtonProps) {
  const theme = useTheme();
  const text = label ?? title ?? '';
  const isDisabled = disabled || loading;

  const containerColors = (() => {
    if (isDisabled) {
      return {
        backgroundColor: theme.surfaceSecondary,
        borderColor: theme.border,
        borderWidth: variant === 'ghost' ? 0 : 1,
      };
    }
    switch (variant) {
      case 'secondary':
        return {
          backgroundColor: theme.surfaceSecondary,
          borderColor: theme.border,
          borderWidth: 1,
        };
      case 'outline':
        return {
          backgroundColor: 'transparent',
          borderColor: theme.border,
          borderWidth: 1,
        };
      case 'danger':
        return {
          backgroundColor: theme.danger,
          borderColor: theme.danger,
          borderWidth: 0,
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderWidth: 0,
        };
      case 'primary':
      default:
        return {
          backgroundColor: theme.actionPrimary,
          borderColor: theme.actionPrimary,
          borderWidth: 0,
        };
    }
  })();

  const textColor = (() => {
    if (isDisabled) return theme.textMuted;
    switch (variant) {
      case 'secondary':
      case 'outline':
        return theme.text;
      case 'ghost':
        return theme.actionPrimary;
      case 'danger':
      case 'primary':
      default:
        return theme.actionPrimaryText;
    }
  })();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        containerColors,
        style,
        pressed && !isDisabled && styles.pressed,
      ]}
      disabled={isDisabled}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {leadingIcon}
          <AppText style={[styles.label, { color: textColor }, labelStyle]}>
            {text}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TouchTargets.button,
    borderRadius: Radius.medium,
    paddingVertical: 13,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  pressed: {
    opacity: 0.86,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
