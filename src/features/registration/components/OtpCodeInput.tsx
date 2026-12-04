import { forwardRef, useImperativeHandle, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

type InputInstance = ComponentRef<typeof TextInput>;

export type OtpCodeInputHandle = {
  focus: () => void;
};

export type OtpCodeInputProps = {
  value: string;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  hasError?: boolean;
  length?: number;
};

export const OtpCodeInput = forwardRef<OtpCodeInputHandle, OtpCodeInputProps>(
  function OtpCodeInput(
    {
      value,
      onChange,
      onComplete,
      disabled = false,
      autoFocus = false,
      hasError = false,
      length = 6,
    },
    ref,
  ) {
    const theme = useTheme();
    const inputRef = useRef<InputInstance>(null);
    const [focused, setFocused] = useState(false);

    useImperativeHandle(ref, () => ({
      focus: () => inputRef.current?.focus(),
    }));

    const handleChange = (text: string) => {
      const digits = text.replace(/\D/g, '').slice(0, length);
      onChange(digits);
      if (digits.length === length) onComplete(digits);
    };

    return (
      <View style={styles.container}>
        <Pressable
          accessibilityLabel="Verification code input"
          hitSlop={8}
          onPress={() => inputRef.current?.focus()}
          style={styles.boxes}
        >
          {Array.from({ length }).map((_, index) => {
            const filled = Boolean(value[index]);
            const isCurrent = focused && index === Math.min(value.length, length - 1);
            return (
              <View
                key={index}
                style={[
                  styles.box,
                  {
                    backgroundColor: filled ? theme.surfacePrimary : theme.surfaceSecondary,
                    borderColor: hasError
                      ? theme.error
                      : isCurrent || filled
                        ? theme.actionPrimary
                        : theme.border,
                  },
                ]}
              >
                <AppText style={[styles.boxText, { color: theme.text }]}>
                  {value[index] ?? ''}
                </AppText>
              </View>
            );
          })}
        </Pressable>

        <AppTextInput
          ref={inputRef}
          value={value}
          onChangeText={handleChange}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={length}
          autoFocus={autoFocus}
          editable={!disabled}
          selectionColor={theme.actionPrimary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => {
            if (value.length === length) onComplete(value);
          }}
          style={styles.hiddenInput}
          caretHidden
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    gap: Spacing.two,
  },
  boxes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  box: {
    flex: 1,
    height: 54,
    borderRadius: Radius.medium,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxText: {
    fontFamily: FontFamilies.bold,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 54,
    opacity: 0,
  },
});
