import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/typography/app-text';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

export type SymbolName = { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };

export type UserTypeCardProps = {
  icon: SymbolName;
  title: string;
  description: string;
  selected: boolean;
  onPress: () => void;
};

export function UserTypeCard({
  icon,
  title,
  description,
  selected,
  onPress,
}: UserTypeCardProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: selected ? theme.brandSoft : theme.surfacePrimary,
          borderColor: selected ? theme.actionPrimary : theme.border,
        },
      ]}
    >
      <View
        style={[
          styles.iconWrap,
          {
            backgroundColor: selected ? theme.surfacePrimary : theme.surfaceSecondary,
          },
        ]}
      >
        <SymbolView
          name={icon}
          size={IconSizes.large}
          tintColor={selected ? theme.actionPrimary : theme.textSecondary}
        />
      </View>
      <View style={styles.textContent}>
        <AppText style={[styles.title, { color: selected ? theme.brandText : theme.text }]}>
          {title}
        </AppText>
        <AppText style={[styles.description, { color: theme.textSecondary }]}>
          {description}
        </AppText>
      </View>
      {selected ? (
        <View style={[styles.checkBadge, { backgroundColor: theme.actionPrimary }]}>
          <SymbolView
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={13}
            tintColor="#FFFFFF"
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: 16,
    borderRadius: Radius.card,
    borderWidth: 1.5,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContent: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
  },
  description: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  checkBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
