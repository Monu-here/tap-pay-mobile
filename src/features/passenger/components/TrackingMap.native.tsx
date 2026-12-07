import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import type { MapMarker as MapMarkerInstance } from 'react-native-maps';

import type { TrackingMapProps } from '@/features/passenger/components/TrackingMap';
import type { PublicNearbyBus } from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

export function TrackingMap({
  regionKey,
  initialRegion,
  showUserLocation,
  buses,
  stops,
  routeStops,
  routeCoordinates,
  remainingRouteCoordinates,
  routeFitKey,
  isStale,
  freshnessLabel,
  onSelectBus,
}: TrackingMapProps) {
  const theme = useTheme();
  const mapRef = useRef<MapView | null>(null);
  const lastFittedRoute = useRef<string | null>(null);
  const [mapReadyKey, setMapReadyKey] = useState<string | null>(null);

  useEffect(() => {
    const fitIdentity = `${regionKey}:${routeFitKey}`;
    if (
      mapReadyKey !== regionKey ||
      !routeFitKey ||
      routeCoordinates.length < 2 ||
      lastFittedRoute.current === fitIdentity
    ) {
      return;
    }

    mapRef.current?.fitToCoordinates(routeCoordinates, {
      edgePadding: { top: 56, right: 48, bottom: 140, left: 48 },
      animated: true,
    });
    lastFittedRoute.current = fitIdentity;
  }, [mapReadyKey, regionKey, routeCoordinates, routeFitKey]);

  const routeStopIds = new Set(routeStops.map((stop) => stop.id));

  return (
    <MapView
      ref={mapRef}
      key={regionKey}
      style={styles.map}
      provider={PROVIDER_GOOGLE}
      initialRegion={initialRegion}
      onMapReady={() => setMapReadyKey(regionKey)}
      showsUserLocation={showUserLocation}
      showsCompass
      showsScale
    >
      {buses.map((bus) => (
        <AnimatedBusMarker
          key={bus.bus_id}
          bus={bus}
          description={`${bus.route.name || 'Route unavailable'} · ${freshnessLabel(bus.last_seen_at)}`}
          pinColor={isStale(bus.last_seen_at) ? theme.tokens.textMuted : theme.tokens.actionPrimary}
          onPress={() => onSelectBus(bus)}
        />
      ))}
      {stops.filter((stop) => !routeStopIds.has(stop.id)).map((stop) => (
        <Marker
          key={`stop-${stop.id}`}
          coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
          title={stop.name}
          description={`Stop ${stop.code}`}
          pinColor={theme.tokens.textSecondary}
        />
      ))}
      {routeStops.map((stop) => (
        <Marker
          key={`route-stop-${stop.id}`}
          coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
          title={
            stop.isPickup
              ? `Pickup · ${stop.name}`
              : stop.isDestination
                ? `Destination · ${stop.name}`
                : `${stop.sequence}. ${stop.name}`
          }
          description={
            stop.isPickup
              ? 'Assigned pickup'
              : stop.isDestination
                ? 'Assigned destination'
                : 'Trip stop'
          }
          pinColor={
            stop.isPickup || stop.isDestination
              ? theme.tokens.actionPrimary
              : theme.tokens.textSecondary
          }
        />
      ))}
      {routeCoordinates.length > 1 ? (
        <Polyline
          coordinates={routeCoordinates}
          strokeColor={theme.tokens.textMuted}
          strokeWidth={4}
        />
      ) : null}
      {remainingRouteCoordinates.length > 1 ? (
        <Polyline
          coordinates={remainingRouteCoordinates}
          strokeColor={theme.tokens.actionPrimary}
          strokeWidth={5}
        />
      ) : null}
    </MapView>
  );
}

function AnimatedBusMarker({
  bus,
  description,
  pinColor,
  onPress,
}: {
  bus: PublicNearbyBus;
  description: string;
  pinColor: string;
  onPress: () => void;
}) {
  const marker = useRef<MapMarkerInstance | null>(null);
  const [initialCoordinate] = useState(() => ({
    latitude: bus.latitude,
    longitude: bus.longitude,
  }));

  useEffect(() => {
    marker.current?.animateMarkerToCoordinate(
      { latitude: bus.latitude, longitude: bus.longitude },
      900,
    );
  }, [bus.latitude, bus.longitude]);

  return (
    <Marker
      ref={marker}
      coordinate={initialCoordinate}
      title={`Bus ${bus.bus_number}`}
      description={description}
      pinColor={pinColor}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    minHeight: 240,
  },
});
