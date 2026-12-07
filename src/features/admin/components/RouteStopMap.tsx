import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/typography/app-text';
import { Spacing } from '@/constants/theme';
import type { PublicStop } from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

export type RouteStopMapProps = {
  origin: PublicStop | null;
  destination: PublicStop | null;
  originOptions: PublicStop[];
  destinationOptions: PublicStop[];
  pendingCoordinate: { latitude: number; longitude: number } | null;
  selectionTarget: 'origin' | 'destination';
  onSelectionTargetChange: (target: 'origin' | 'destination') => void;
  onPickCoordinate: (coordinate: { latitude: number; longitude: number }) => void;
  onSelectOrigin: (stop: PublicStop) => void;
  onSelectDestination: (stop: PublicStop) => void;
};

export function RouteStopMap({ origin, destination }: RouteStopMapProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.tokens.surfacePrimary, borderColor: theme.tokens.border },
      ]}
    >
      <AppText style={[styles.title, { color: theme.tokens.textPrimary }]}>
        Google Maps is available in the mobile app
      </AppText>
      <AppText style={[styles.description, { color: theme.tokens.textSecondary }]}>
        Open this screen in Expo Go on Android or iOS to select stops from map markers. In the browser, choose stops from the search results.
      </AppText>
      {origin || destination ? (
        <View style={styles.selectionRow}>
          <AppText style={[styles.selection, { color: theme.tokens.actionPrimary }]}>
            Origin: {origin?.name ?? 'Not selected'}
          </AppText>
          <AppText style={[styles.selection, { color: theme.tokens.info }]}>
            Destination: {destination?.name ?? 'Not selected'}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
    borderWidth: 1,
    borderRadius: 14,
    padding: Spacing.three,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  description: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 17,
  },
  selectionRow: {
    gap: 4,
    marginTop: 10,
  },
  selection: {
    fontSize: 11,
    fontWeight: '600',
  },
});
