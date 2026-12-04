import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image, type ImageSource } from 'expo-image';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type OnboardingIllustrationProps = {
  source: ImageSourcePropType;
  step: number;
};

export function OnboardingIllustration({ source }: OnboardingIllustrationProps) {
  const theme = useTheme();

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.frame,
          {
            backgroundColor: theme.surfacePrimary,
            borderColor: theme.border,
          },
        ]}
      >
        <Image
          source={source as ImageSource | number}
          style={styles.heroImage}
          contentFit="cover"
          transition={200}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  frame: {
    width: '100%',
    height: 220,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
});
