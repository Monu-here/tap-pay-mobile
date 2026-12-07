import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/typography/app-text';
import { Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import type { PublicNearbyBus, PublicStop } from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

export type TrackingRouteStop = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  sequence: number;
  isPickup: boolean;
  isDestination: boolean;
};

export type TrackingMapProps = {
  regionKey: string;
  routeFitKey: string;
  initialRegion: {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  };
  showUserLocation: boolean;
  buses: PublicNearbyBus[];
  stops: PublicStop[];
  routeStops: TrackingRouteStop[];
  routeCoordinates: { latitude: number; longitude: number }[];
  remainingRouteCoordinates: { latitude: number; longitude: number }[];
  isStale: (lastSeenAt: string | null) => boolean;
  freshnessLabel: (lastSeenAt: string | null) => string;
  onSelectBus: (bus: PublicNearbyBus) => void;
};

export function TrackingMap(_props: TrackingMapProps) {
  const theme = useTheme();
  return (
    <View style={[styles.webNotice, { backgroundColor: theme.tokens.surfaceSecondary }]}>
      <AppText style={[styles.secondary, { color: theme.tokens.textSecondary }]}>
        Interactive maps are available in the iOS and Android app. Browse routes and bus statuses below.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  webNotice: {
    flex: 1,
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  secondary: {
    fontSize: 13,
    fontFamily: FontFamilies.regular,
    textAlign: 'center',
  },
});
