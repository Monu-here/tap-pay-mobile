import { useEffect, useMemo, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type LatLng, type Region } from 'react-native-maps';

import { AppText } from '@/components/typography/app-text';
import { RouteStopMapControls } from '@/features/admin/components/RouteStopMapControls';
import type { RouteStopMapProps } from '@/features/admin/components/RouteStopMap';
import type { PublicStop } from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

function stopCoordinate(stop: PublicStop): LatLng | null {
  if (
    !Number.isFinite(stop.latitude) ||
    !Number.isFinite(stop.longitude) ||
    stop.latitude < -90 ||
    stop.latitude > 90 ||
    stop.longitude < -180 ||
    stop.longitude > 180
  ) {
    return null;
  }

  return { latitude: stop.latitude, longitude: stop.longitude };
}

function regionForStops(points: LatLng[]): Region {
  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  const latitudeSpan = Math.max(...latitudes) - Math.min(...latitudes);
  const longitudeSpan = Math.max(...longitudes) - Math.min(...longitudes);

  return {
    latitude: (Math.max(...latitudes) + Math.min(...latitudes)) / 2,
    longitude: (Math.max(...longitudes) + Math.min(...longitudes)) / 2,
    latitudeDelta: Math.max(latitudeSpan * 1.8, 0.015),
    longitudeDelta: Math.max(longitudeSpan * 1.8, 0.015),
  };
}

function uniqueStops(stops: (PublicStop | null)[]): PublicStop[] {
  const unique = new Map<number, PublicStop>();
  for (const stop of stops) {
    if (stop) unique.set(stop.id, stop);
  }
  return [...unique.values()];
}

export function RouteStopMap(props: RouteStopMapProps) {
  const theme = useTheme();
  const mapRef = useRef<MapView | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [locationRegion, setLocationRegion] = useState<Region | null>(null);
  const [locationRegionKey, setLocationRegionKey] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const stops = useMemo(
    () =>
      uniqueStops([
        props.origin,
        props.destination,
        ...props.originOptions,
        ...props.destinationOptions,
      ]),
    [props.destination, props.destinationOptions, props.origin, props.originOptions],
  );
  const points = useMemo(
    () => [
      ...stops.map(stopCoordinate).filter((point): point is LatLng => point !== null),
      ...(props.pendingCoordinate ? [props.pendingCoordinate] : []),
    ],
    [props.pendingCoordinate, stops],
  );
  const regionKey = [
    ...stops.map((stop) => `${stop.id}:${stop.latitude}:${stop.longitude}`),
    ...(props.pendingCoordinate
      ? [`pending:${props.pendingCoordinate.latitude}:${props.pendingCoordinate.longitude}`]
      : []),
  ].join('|');
  const region = useMemo(
    () =>
      locationRegion && locationRegionKey === regionKey
        ? locationRegion
        : points.length > 0
          ? regionForStops(points)
          : null,
    [locationRegion, locationRegionKey, points, regionKey],
  );
  const locationOverridesStops =
    locationRegion !== null && locationRegionKey === regionKey;

  useEffect(() => {
    if (!mapReady || !region) return;
    if (points.length > 1 && !locationOverridesStops) {
      mapRef.current?.fitToCoordinates(points, {
        edgePadding: { top: 36, right: 36, bottom: 36, left: 36 },
        animated: true,
      });
    } else {
      mapRef.current?.animateToRegion(region, 250);
    }
  }, [locationOverridesStops, mapReady, points, region, regionKey]);

  const selectStop = (stop: PublicStop) => {
    const isOriginResult = props.originOptions.some((option) => option.id === stop.id);
    const isDestinationResult = props.destinationOptions.some((option) => option.id === stop.id);
    if (isOriginResult && !isDestinationResult) {
      props.onSelectOrigin(stop);
    } else if (isDestinationResult && !isOriginResult) {
      props.onSelectDestination(stop);
    } else if (props.selectionTarget === 'origin') {
      props.onSelectOrigin(stop);
    } else {
      props.onSelectDestination(stop);
    }
  };

  const centerMapOnCurrentLocation = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) {
        setLocationError('Allow location access to center the map, or search for a registered stop.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const currentRegion: Region = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        latitudeDelta: 0.03,
        longitudeDelta: 0.03,
      };
      setLocationRegion(currentRegion);
      setLocationRegionKey(regionKey);
      mapRef.current?.animateToRegion(currentRegion, 350);
    } catch (error) {
      setLocationError(
        error instanceof Error ? error.message : 'Could not get your current location.',
      );
    } finally {
      setLocating(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.tokens.surfacePrimary, borderColor: theme.tokens.border },
      ]}
    >
      <RouteStopMapControls
        origin={props.origin}
        destination={props.destination}
        originResultCount={props.originOptions.length}
        destinationResultCount={props.destinationOptions.length}
        selectionTarget={props.selectionTarget}
        onSelectionTargetChange={props.onSelectionTargetChange}
      />
      <View style={styles.mapToolbar}>
        <AppText style={[styles.mapHint, { color: theme.tokens.textSecondary }]}>
          Search any place or stop, then select a result to pin it here.
        </AppText>
        <Pressable
          accessibilityRole="button"
          disabled={locating}
          onPress={() => void centerMapOnCurrentLocation()}
          style={[
            styles.locationButton,
            { backgroundColor: theme.tokens.surfaceSecondary, borderColor: theme.tokens.border },
          ]}
        >
          {locating ? (
            <ActivityIndicator size="small" color={theme.tokens.actionPrimary} />
          ) : (
            <AppText style={[styles.locationButtonText, { color: theme.tokens.actionPrimary }]}>
              My location
            </AppText>
          )}
        </Pressable>
      </View>
      {locationError ? (
        <AppText style={[styles.errorText, { color: theme.tokens.danger }]}>
          {locationError}
        </AppText>
      ) : null}
      {region ? (
        <View
          style={[
            styles.mapContainer,
            { backgroundColor: theme.tokens.surfaceSecondary, borderColor: theme.tokens.border },
          ]}
        >
          <MapView
            ref={mapRef}
            style={styles.map}
            provider={PROVIDER_GOOGLE}
            initialRegion={region}
            onMapReady={() => setMapReady(true)}
            onPress={(event) => props.onPickCoordinate(event.nativeEvent.coordinate)}
            loadingEnabled
            showsCompass
            toolbarEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
          >
            {stops.map((stop) => {
              const coordinate = stopCoordinate(stop);
              if (!coordinate) return null;
              const isOrigin = props.origin?.id === stop.id;
              const isDestination = props.destination?.id === stop.id;
              const isOriginOption = props.originOptions.some((option) => option.id === stop.id);
              const isDestinationOption = props.destinationOptions.some((option) => option.id === stop.id);
              return (
                <Marker
                  key={stop.id}
                  coordinate={coordinate}
                  title={stop.name}
                  description={`${stop.code} · Tap to select as ${props.selectionTarget}`}
                  pinColor={
                    isOrigin
                      ? theme.tokens.actionPrimary
                      : isDestination
                        ? theme.tokens.info
                        : isOriginOption
                          ? theme.tokens.actionPrimary
                          : isDestinationOption
                            ? theme.tokens.info
                            : theme.tokens.textMuted
                  }
                  onPress={() => selectStop(stop)}
                />
              );
            })}
            {props.pendingCoordinate ? (
              <Marker
                key="pending-stop-coordinate"
                coordinate={props.pendingCoordinate}
                title={`New ${props.selectionTarget} stop`}
                description="Save this location as a new stop"
                pinColor={theme.tokens.actionPrimary}
              />
            ) : null}
          </MapView>
        </View>
      ) : (
        <View style={[styles.message, { backgroundColor: theme.tokens.surfacePrimary }]}>
          <AppText style={[styles.messageText, { color: theme.tokens.textSecondary }]}>
            {stops.length === 0
              ? 'Tap My location to open the map, then choose a point for the selected stop.'
              : 'No searched stops have coordinates yet. Tap My location to open the map and add a geocoded stop.'}
          </AppText>
        </View>
      )}
      <AppText style={[styles.footer, { color: theme.tokens.textMuted }]}>
        Tap a saved marker to select it, or tap anywhere on the map to place a new stop pin.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  mapContainer: {
    height: 250,
    marginTop: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 11,
  },
  map: {
    flex: 1,
  },
  mapToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
  },
  mapHint: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
  },
  locationButton: {
    minHeight: 36,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  locationButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
  errorText: {
    marginTop: 6,
    fontSize: 11,
  },
  message: {
    minHeight: 150,
    marginTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    padding: 12,
  },
  messageText: {
    fontSize: 12,
    textAlign: 'center',
  },
  footer: {
    marginTop: 9,
    fontSize: 11,
    lineHeight: 15,
  },
});
