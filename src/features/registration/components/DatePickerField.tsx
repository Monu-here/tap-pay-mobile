import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/typography/app-text';
import { IconSizes, Radius, Spacing, TouchTargets } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

type SymbolName = { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };

export type DatePickerFieldProps = {
  label: string;
  value: string | null;
  placeholder: string;
  onPress: () => void;
  error?: string | null;
  required?: boolean;
  suffix?: string;
};

export function DatePickerField({
  label,
  value,
  placeholder,
  onPress,
  error,
  required,
  suffix,
}: DatePickerFieldProps) {
  const theme = useTheme();
  const hasError = Boolean(error);
  const icon: SymbolName = { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' };

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppText style={[styles.fieldLabel, { color: theme.text }]}>{label}</AppText>
        {required ? <AppText style={[styles.requiredMark, { color: theme.error }]}>*</AppText> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={[
          styles.container,
          {
            backgroundColor: theme.surfacePrimary,
            borderColor: hasError ? theme.error : theme.border,
          },
        ]}
      >
        <SymbolView
          name={icon}
          size={IconSizes.small}
          tintColor={hasError ? theme.error : theme.textMuted}
        />
        <AppText
          style={[
            styles.value,
            { color: value ? theme.text : theme.textMuted },
          ]}
          numberOfLines={1}
        >
          {value ?? placeholder}
        </AppText>
        {suffix ? (
          <AppText style={[styles.suffix, { color: theme.textMuted }]}>{suffix}</AppText>
        ) : null}
      </Pressable>
      {hasError ? <AppText style={[styles.fieldError, { color: theme.error }]}>{error}</AppText> : null}
    </View>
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
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 14,
    height: TouchTargets.input,
  },
  value: {
    flex: 1,
    fontSize: 15,
  },
  suffix: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  fieldError: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    marginTop: 2,
  },
});
