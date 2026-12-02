import React from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { AppBackButton } from '@/components/ui/app-back-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { OnboardingIllustration } from './OnboardingIllustration';
import type { OnboardingFeature, OnboardingScreenContent } from '../data';

export type OnboardingScreenProps = {
  content: OnboardingScreenContent;
  step: number;
  totalSteps: number;
  buttonLabel?: string;
  onButtonPress: () => void;
  onSkip?: () => void;
  onBack?: () => void;
  onSelectStep?: (index: number) => void;
};

const FEATURE_ICONS: Record<
  OnboardingFeature['icon'],
  { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }
> = {
  qrcode: { ios: 'qrcode', android: 'qr_code', web: 'qr_code' },
  bolt: { ios: 'bolt.fill', android: 'flash_on', web: 'flash_on' },
  location: { ios: 'location.fill', android: 'near_me', web: 'near_me' },
  card: { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' },
  shield: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
};

export function OnboardingScreen({
  content,
  step,
  totalSteps,
  buttonLabel,
  onButtonPress,
  onSkip,
  onBack,
  onSelectStep,
}: OnboardingScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const isFirstStep = step === 1;
  const isLastStep = step === totalSteps;

  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(gestureState.dx) > 20 && Math.abs(gestureState.dy) < 30,
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dx < -50) {
            onButtonPress();
          } else if (gestureState.dx > 50 && onBack && !isFirstStep) {
            onBack();
          }
        },
      }),
    [onButtonPress, onBack, isFirstStep],
  );

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          paddingTop: Math.max(insets.top, 16) + Spacing.two,
          paddingBottom: Math.max(insets.bottom, 16) + Spacing.two,
        },
      ]}
      {...panResponder.panHandlers}
    >
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Image
            source={require('@/assets/images/eyatra-logo.png')}
            style={styles.logoImage}
            contentFit="contain"
          />
          <AppText style={[styles.brandName, { color: theme.text }]}>Gantbya Pay</AppText>
        </View>

        <View style={styles.headerRight}>
          <AppText style={[styles.stepCounter, { color: theme.textMuted }]}>
            {step} / {totalSteps}
          </AppText>
          {onSkip && !isLastStep ? (
            <Pressable
              onPress={onSkip}
              accessibilityRole="button"
              accessibilityLabel="Skip intro"
              hitSlop={12}
              style={({ pressed }) => [styles.skipButton, pressed && styles.pressed]}
            >
              <AppText style={[styles.skipText, { color: theme.actionPrimary }]}>Skip</AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Main Content */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        bounces={false}
      >
        <OnboardingIllustration source={content.imageSource} step={step} />

        <View style={styles.textBlock}>
          <AppText style={[styles.eyebrow, { color: theme.actionPrimary }]}>
            {content.badge}
          </AppText>
          <AppText style={[styles.title, { color: theme.text }]}>{content.title}</AppText>
          <AppText style={[styles.description, { color: theme.textSecondary }]}>
            {content.description}
          </AppText>
        </View>

        <View
          style={[
            styles.featureList,
            {
              backgroundColor: theme.surfacePrimary,
              borderColor: theme.border,
            },
          ]}
        >
          {content.features.map((feature, idx) => {
            const iconDef = FEATURE_ICONS[feature.icon] ?? FEATURE_ICONS.qrcode;
            return (
              <View
                key={idx}
                style={[
                  styles.featureRow,
                  idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                ]}
              >
                <View style={[styles.featureIconBox, { backgroundColor: theme.brandSoft }]}>
                  <SymbolView
                    name={iconDef}
                    size={IconSizes.small}
                    tintColor={theme.actionPrimary}
                  />
                </View>
                <View style={styles.featureTextBox}>
                  <AppText style={[styles.featureTitle, { color: theme.text }]} numberOfLines={1}>
                    {feature.title}
                  </AppText>
                  <AppText style={[styles.featureSubtitle, { color: theme.textSecondary }]} numberOfLines={2}>
                    {feature.subtitle}
                  </AppText>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={styles.paginationRow}>
          {Array.from({ length: totalSteps }, (_, idx) => {
            const active = idx === step - 1;
            return (
              <Pressable
                key={idx}
                onPress={() => onSelectStep?.(idx + 1)}
                style={styles.dotTouchArea}
                hitSlop={8}
              >
                <View
                  style={[
                    styles.dot,
                    {
                      width: active ? 22 : 7,
                      backgroundColor: active ? theme.actionPrimary : theme.border,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actionRow}>
          {!isFirstStep ? (
            <AppBackButton
              accessibilityLabel="Go to previous screen"
              onPress={onBack}
              style={styles.backButton}
            />
          ) : null}
          <PrimaryButton
            label={buttonLabel ?? (isLastStep ? 'Get Started' : 'Continue')}
            onPress={onButtonPress}
            style={styles.primaryButton}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginBottom: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoImage: {
    width: 30,
    height: 30,
    borderRadius: Radius.small,
  },
  brandName: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
    letterSpacing: -0.2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepCounter: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  skipButton: {
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  skipText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  pressed: {
    opacity: 0.7,
  },
  scrollContent: {
    paddingBottom: 16,
    gap: 18,
  },
  textBlock: {
    gap: 8,
  },
  eyebrow: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    lineHeight: 31,
    letterSpacing: -0.4,
  },
  description: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 21,
  },
  featureList: {
    borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  featureIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTextBox: {
    flex: 1,
    gap: 2,
  },
  featureTitle: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
    lineHeight: 18,
  },
  featureSubtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    gap: 14,
    paddingTop: 8,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dotTouchArea: {
    padding: 4,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    width: 48,
    height: 48,
  },
  primaryButton: {
    flex: 1,
  },
});
