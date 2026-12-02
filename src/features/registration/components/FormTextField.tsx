import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type TextInput,
  type TextInputProps,
} from 'react-native';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { IconSizes, Radius, Spacing, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

type SymbolName = { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
type InputInstance = ComponentRef<typeof TextInput>;

export type FormTextFieldProps = TextInputProps & {
  label: string;
  icon?: SymbolName;
  error?: string | null;
  trailing?: ReactNode;
  required?: boolean;
  prefix?: string;
  inputRef?: Ref<InputInstance>;
};

export function FormTextField({
  label,
  icon,
  error,
  trailing,
  required,
  prefix,
  inputRef,
  style,
  onFocus,
  onBlur,
  ...rest
}: FormTextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(error);

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppText style={[styles.fieldLabel, { color: theme.text }]}>{label}</AppText>
        {required ? <AppText style={[styles.requiredMark, { color: theme.error }]}>*</AppText> : null}
      </View>
      <View
        style={[
          styles.fieldInputContainer,
          {
            backgroundColor: theme.surfacePrimary,
            borderColor: hasError
              ? theme.error
              : focused
                ? theme.actionPrimary
                : theme.border,
          },
        ]}
      >
        {icon ? (
          <SymbolView
            name={icon}
            size={IconSizes.small}
            tintColor={hasError ? theme.error : focused ? theme.actionPrimary : theme.textMuted}
          />
        ) : null}
        {prefix ? <AppText style={[styles.prefix, { color: theme.text }]}>{prefix}</AppText> : null}
        <AppTextInput
          ref={inputRef}
          placeholderTextColor={theme.textMuted}
          style={[styles.fieldInput, { color: theme.text }, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {trailing}
      </View>
      {hasError ? <AppText style={[styles.fieldError, { color: theme.error }]}>{error}</AppText> : null}
    </View>
  );
}

export function VisibilityToggle({
  visible,
  onToggle,
}: {
  visible: boolean;
  onToggle: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      hitSlop={8}
      style={styles.visibilityToggle}
    >
      <SymbolView
        name={{
          ios: visible ? 'eye.slash' : 'eye',
          android: visible ? 'visibility_off' : 'visibility',
          web: visible ? 'visibility_off' : 'visibility',
        }}
        size={IconSizes.medium}
        tintColor={theme.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
  },
  fieldLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  requiredMark: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  fieldInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    height: TouchTargets.input,
  },
  fieldInput: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  prefix: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
  },
  fieldError: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    marginTop: 2,
  },
  visibilityToggle: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
