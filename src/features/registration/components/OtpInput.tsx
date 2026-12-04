import { forwardRef, useImperativeHandle, useRef, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppTextInput } from '@/components/typography/app-text';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

type InputInstance = ComponentRef<typeof TextInput>;

export type OtpInputRef = {
  focus: () => void;
  clear: () => void;
};

export type OtpInputProps = {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  hasError?: boolean;
  editable?: boolean;
};

export const OtpInput = forwardRef<OtpInputRef, OtpInputProps>(function OtpInput(
  { value, onChange, length = 6, hasError = false, editable = true },
  ref,
) {
  const theme = useTheme();
  const inputs = useRef<(InputInstance | null)[]>([]);

  const focusBox = (index: number) => {
    inputs.current[index]?.focus();
  };

  useImperativeHandle(ref, () => ({
    focus: () => focusBox(0),
    clear: () => {
      onChange('');
      focusBox(0);
    },
  }));

  const applyCode = (code: string) => {
    onChange(code);
    const nextIndex = Math.min(code.length, length - 1);
    focusBox(nextIndex);
  };

  const handleChangeText = (text: string, index: number) => {
    if (text.length > 1) {
      const digits = text.replace(/\D/g, '').slice(0, length);
      if (digits) applyCode(digits);
      return;
    }

    const digit = text.replace(/\D/g, '');
    if (!digit) {
      const next = value.slice(0, index) + value.slice(index + 1);
      onChange(next);
      return;
    }

    const next = (value.slice(0, index) + digit + value.slice(index + 1)).slice(0, length);
    applyCode(next);
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key !== 'Backspace') return;
    if (value[index]) return;
    if (index > 0) {
      const next = value.slice(0, index - 1) + value.slice(index);
      onChange(next);
      focusBox(index - 1);
    }
  };

  return (
    <View style={styles.container}>
      {Array.from({ length }, (_, index) => {
        const char = value[index] ?? '';
        const isActive = index === value.length;

        return (
          <AppTextInput
            key={index}
            ref={(input) => {
              inputs.current[index] = input;
            }}
            value={char}
            onChangeText={(text) => handleChangeText(text, index)}
            onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
            onFocus={() => {
              if (index > value.length) focusBox(value.length);
            }}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            maxLength={index === 0 ? length : 1}
            editable={editable}
            selectTextOnFocus
            style={[
              styles.box,
              {
                color: theme.text,
                backgroundColor: isActive || char ? theme.surfacePrimary : theme.surfaceSecondary,
                borderColor: hasError
                  ? theme.error
                  : isActive || char
                    ? theme.actionPrimary
                    : theme.border,
              },
            ]}
          />
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  box: {
    flex: 1,
    height: 54,
    borderRadius: Radius.medium,
    borderWidth: 1.5,
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
});
