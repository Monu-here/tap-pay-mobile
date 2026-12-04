import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/typography/app-text';
import { AppBackButton } from '@/components/ui/app-back-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { UserTypeCard, type SymbolName } from '../components/UserTypeCard';
import { useRegistration } from '../RegistrationContext';
import type { UserType } from '../types';

const USER_TYPE_OPTIONS: {
  type: UserType;
  icon: SymbolName;
  title: string;
  description: string;
}[] = [
  {
    type: 'student',
    icon: { ios: 'graduationcap.fill', android: 'school', web: 'school' },
    title: 'Student',
    description: 'For students with a valid college or university ID card.',
  },
  {
    type: 'general',
    icon: { ios: 'person.fill', android: 'person', web: 'person' },
    title: 'General Passenger',
    description: 'For everyday commuters using standard fare rates.',
  },
  {
    type: 'senior',
    icon: { ios: 'figure.walk', android: 'elderly', web: 'elderly' },
    title: 'Senior Citizen',
    description: 'For senior passengers with a valid senior citizen card.',
  },
];

export function UserTypeScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { data, setUserType } = useRegistration();
  const [selected, setSelected] = useState<UserType | null>(data.userType);

  const handleContinue = () => {
    if (!selected) return;
    setUserType(selected);
    router.push('/register/documents');
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <View
        style={[
          styles.headerRow,
          {
            paddingTop: insets.top + Spacing.two,
            paddingHorizontal: 20,
            backgroundColor: theme.surfacePrimary,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <AppBackButton fallbackHref="/register/personal-info" />
        <View style={styles.stepIndicator}>
          <AppText style={[styles.stepLabel, { color: theme.textSecondary }]}>
            Step 2 of 5
          </AppText>
          <View style={[styles.progressTrack, { backgroundColor: theme.surfaceSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { width: '40%', backgroundColor: theme.actionPrimary },
              ]}
            />
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headingBlock}>
          <AppText style={[styles.title, { color: theme.text }]}>Select passenger type</AppText>
          <AppText style={[styles.subtitle, { color: theme.textSecondary }]}>
            Choose the category that matches your travel eligibility.
          </AppText>
        </View>

        <View style={styles.cards}>
          {USER_TYPE_OPTIONS.map((option) => (
            <UserTypeCard
              key={option.type}
              icon={option.icon}
              title={option.title}
              description={option.description}
              selected={selected === option.type}
              onPress={() => setSelected(option.type)}
            />
          ))}
        </View>

        <View style={styles.footer}>
          <PrimaryButton
            label="Continue"
            onPress={handleContinue}
            disabled={!selected}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stepIndicator: {
    flex: 1,
    gap: 6,
  },
  stepLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 24,
  },
  headingBlock: {
    gap: 4,
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  cards: {
    gap: 12,
  },
  footer: {
    marginTop: 8,
  },
});
