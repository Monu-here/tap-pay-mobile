import { StyleSheet } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import type { TrackingMapProps } from '@/features/passenger/components/TrackingMap';
import { useTheme } from '@/hooks/use-theme';

export function TrackingMap({
  regionKey,
  initialRegion,
  showUserLocation,
  buses,
  stops,
  routeCoordinates,
  isStale,
  freshnessLabel,
  onSelectBus,
}: TrackingMapProps) {
  const theme = useTheme();

  return (
    <MapView
      key={regionKey}
      style={styles.map}
      initialRegion={initialRegion}
      showsUserLocation={showUserLocation}
      showsCompass
      showsScale
    >
      {buses.map((bus) => (
        <Marker
          key={bus.bus_id}
          coordinate={{ latitude: bus.latitude, longitude: bus.longitude }}
          title={`Bus ${bus.bus_number}`}
          description={`${bus.route.name || 'Route unavailable'} · ${freshnessLabel(bus.last_seen_at)}`}
          pinColor={isStale(bus.last_seen_at) ? theme.tokens.textMuted : theme.tokens.actionPrimary}
          onPress={() => onSelectBus(bus)}
        />
      ))}
      {stops.map((stop) => (
        <Marker
          key={`stop-${stop.id}`}
          coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
          title={stop.name}
          description={`Stop ${stop.code}`}
          pinColor={theme.tokens.textSecondary}
        />
      ))}
      {routeCoordinates.length > 1 ? (
        <Polyline
          coordinates={routeCoordinates}
          strokeColor={theme.tokens.actionPrimary}
          strokeWidth={4}
        />
      ) : null}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    minHeight: 240,
  },
});
