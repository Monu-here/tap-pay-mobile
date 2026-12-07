import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { TrackingMap, type TrackingRouteStop } from '@/features/passenger/components/TrackingMap';
import {
  getRouteStops,
  getRoutes,
  type RouteInfo,
  type StopInfo,
} from '@/features/passenger/services/passengerApi';
import {
  getLiveBus,
  getNearbyBuses,
  getNearbyStops,
  searchStops,
  type PublicNearbyBus,
  type PublicStop,
} from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

type Coordinates = { latitude: number; longitude: number };

const STALE_AFTER_MS = 120_000;
const REFRESH_INTERVAL_MS = 20_000;
const SELECTED_BUS_REFRESH_INTERVAL_MS = 5_000;

async function getCurrentDevicePosition(enableAndroidProvider = false) {
  if (enableAndroidProvider && Platform.OS === 'android') {
    try {
      await Location.enableNetworkProviderAsync();
    } catch {
      throw new Error('Location was not enabled. Turn on Location/GPS in Android settings, then retry.');
    }
  }

  if (!(await Location.hasServicesEnabledAsync())) {
    throw new Error('Location services are off. Turn on Location/GPS, then retry.');
  }

  return Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
}

function getStopsForTrip(
  stops: StopInfo[],
  startStopId: number | null,
  endStopId: number | null,
): StopInfo[] {
  const orderedStops = [...stops].sort((first, second) => first.sequence - second.sequence);
  const startIndex = startStopId === null
    ? -1
    : orderedStops.findIndex((stop) => stop.id === startStopId);
  const endIndex = endStopId === null
    ? -1
    : orderedStops.findIndex((stop) => stop.id === endStopId);

  if (startIndex >= 0 && endIndex >= 0) {
    return startIndex <= endIndex
      ? orderedStops.slice(startIndex, endIndex + 1)
      : orderedStops.slice(endIndex, startIndex + 1).reverse();
  }
  if (startIndex >= 0) return orderedStops.slice(startIndex);
  if (endIndex >= 0) return orderedStops.slice(0, endIndex + 1);
  return orderedStops;
}

function nearestRouteStopIndex(stops: StopInfo[], coordinates: Coordinates): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  let nearestIndex = -1;
  let nearestDistance = Number.POSITIVE_INFINITY;

  stops.forEach((stop, index) => {
    if (stop.latitude === null || stop.longitude === null) return;
    const latitudeDelta = toRadians(stop.latitude - coordinates.latitude);
    const longitudeDelta = toRadians(stop.longitude - coordinates.longitude);
    const a =
      Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(toRadians(coordinates.latitude)) *
        Math.cos(toRadians(stop.latitude)) *
        Math.sin(longitudeDelta / 2) ** 2;
    const distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });

  return nearestIndex;
}

export default function LiveBusTrackingScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [location, setLocation] = useState<Coordinates | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [permissionCanAskAgain, setPermissionCanAskAgain] = useState(true);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [buses, setBuses] = useState<PublicNearbyBus[]>([]);
  const [stops, setStops] = useState<PublicStop[]>([]);
  const [searchedStops, setSearchedStops] = useState<PublicStop[]>([]);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [routeStops, setRouteStops] = useState<StopInfo[]>([]);
  const [routeStopsRouteId, setRouteStopsRouteId] = useState<number | null>(null);
  const [selectedBus, setSelectedBus] = useState<PublicNearbyBus | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null);
  const [selectedSearchStop, setSelectedSearchStop] = useState<PublicStop | null>(null);
  const [search, setSearch] = useState('');
  const [searchingStops, setSearchingStops] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [liveBusError, setLiveBusError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const routeRequest = useRef(0);
  const selectedBusRef = useRef<PublicNearbyBus | null>(null);
  const autoSelectedTripRef = useRef<number | null>(null);
  const activeRouteId = selectedBus ? selectedBus.route.id : selectedRouteId;
  const selectedBusId = selectedBus?.bus_id ?? null;
  const selectedBusTripId = selectedBus?.trip_id ?? null;

  useEffect(() => {
    selectedBusRef.current = selectedBus;
  }, [selectedBus]);

  const loadNearby = useCallback(async (coords: Coordinates) => {
    setRefreshing(true);
    setError(null);
    try {
      const [busResult, stopResult] = await Promise.all([
        getNearbyBuses(coords.latitude, coords.longitude, 10),
        getNearbyStops(coords.latitude, coords.longitude, 5),
      ]);

      if (busResult.ok && busResult.data) {
        const latestBuses = busResult.data.buses;
        setBuses(latestBuses);
        setLastUpdated(new Date());
      } else {
        setError(busResult.message || 'Live bus locations could not be retrieved.');
      }

      if (stopResult.ok && stopResult.data) {
        setStops(stopResult.data.stops);
      } else if (!busResult.ok) {
        setError(stopResult.message || busResult.message || 'Nearby transit could not be retrieved.');
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Unable to connect to live transit services.',
      );
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  const requestLocation = useCallback(async () => {
    setRequestingLocation(true);
    setError(null);
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      setPermissionGranted(permission.granted);
      setPermissionCanAskAgain(permission.canAskAgain);
      if (!permission.granted) {
        setError(
          permission.canAskAgain
            ? 'Location permission is required to find nearby live buses. You can still browse routes without sharing your location.'
            : 'Location access is blocked. Open app settings to allow it.',
        );
        if (!permission.canAskAgain) await Linking.openSettings();
        return;
      }

      const current = await getCurrentDevicePosition(true);
      const coords = {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
      };
      setLocation(coords);
      await loadNearby(coords);
    } catch (locationError) {
      setError(
        locationError instanceof Error ? locationError.message : 'Unable to read your current location.',
      );
    } finally {
      setRequestingLocation(false);
    }
  }, [loadNearby]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (!active) return;
        setPermissionGranted(permission.granted);
        setPermissionCanAskAgain(permission.canAskAgain);
        if (!permission.granted) {
          setLoading(false);
          return;
        }
        const current = await getCurrentDevicePosition();
        if (!active) return;
        const coords = {
          latitude: current.coords.latitude,
          longitude: current.coords.longitude,
        };
        setLocation(coords);
        await loadNearby(coords);
      } catch (locationError) {
        if (active) {
          setError(
            locationError instanceof Error
              ? locationError.message
              : 'Unable to read your current location.',
          );
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [loadNearby]);

  useEffect(() => {
    let active = true;
    void getRoutes().then((result) => {
      if (!active) return;
      if (result.ok && result.data) setRoutes(result.data.routes);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const queryValue = search.trim();
    if (queryValue.length < 2 || selectedSearchStop) return;

    let active = true;
    const timer = setTimeout(() => {
      void searchStops(queryValue)
        .then((result) => {
          if (!active) return;
          if (result.ok && result.data) {
            setSearchedStops(result.data.stops);
            setSearchError(null);
          } else {
            setSearchError(result.message || 'Stop search is currently unavailable.');
          }
        })
        .catch((searchFailure) => {
          if (active) {
            setSearchError(
              searchFailure instanceof Error
                ? searchFailure.message
                : 'Stop search is currently unavailable.',
            );
          }
        })
        .finally(() => {
          if (active) setSearchingStops(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, selectedSearchStop]);

  useEffect(() => {
    if (!location) return;
    const timer = setInterval(() => {
      void loadNearby(location);
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [loadNearby, location]);

  useEffect(() => {
    if (selectedBusId === null || selectedBusTripId === null) return;

    let active = true;
    let requestInFlight = false;
    const refreshSelectedBus = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await getLiveBus(selectedBusId);
        if (!active || selectedBusRef.current?.bus_id !== selectedBusId) return;
        if (result.ok && result.data) {
          setSelectedBus((current) =>
            current?.bus_id === selectedBusId ? result.data : current,
          );
          setLastUpdated(new Date());
          setLiveBusError(null);
        } else {
          setLiveBusError(result.message || 'The selected bus location is unavailable.');
        }
      } catch (refreshError) {
        if (active && selectedBusRef.current?.bus_id === selectedBusId) {
          setLiveBusError(
            refreshError instanceof Error
              ? refreshError.message
              : 'The selected bus location is unavailable.',
          );
        }
      } finally {
        requestInFlight = false;
      }
    };

    void refreshSelectedBus();
    const timer = setInterval(() => {
      void refreshSelectedBus();
    }, SELECTED_BUS_REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedBusId, selectedBusTripId]);

  const loadSelectedRouteStops = useCallback(async (routeId: number, requestId: number) => {
    try {
      const result = await getRouteStops(routeId);
      if (routeRequest.current !== requestId) return;
      if (result.ok && result.data) {
        setRouteStops(result.data.stops);
        setRouteStopsRouteId(routeId);
      } else {
        setRouteError(result.message || 'Route stops are unavailable.');
      }
    } catch (routeLoadError) {
      if (routeRequest.current === requestId) {
        setRouteError(
          routeLoadError instanceof Error
            ? routeLoadError.message
            : 'Route stops are unavailable.',
        );
      }
    }
  }, []);

  useEffect(() => {
    if (activeRouteId === null) return;
    const requestId = ++routeRequest.current;
    void loadSelectedRouteStops(activeRouteId, requestId);
    return () => {
      if (routeRequest.current === requestId) routeRequest.current += 1;
    };
  }, [activeRouteId, loadSelectedRouteStops]);

  const selectBus = useCallback((bus: PublicNearbyBus) => {
    selectedBusRef.current = bus;
    setSelectedBus(bus);
    setSelectedRouteId(bus.route.id);
    setRouteError(null);
    setLiveBusError(null);
  }, []);

  useEffect(() => {
    if (selectedBus !== null || selectedRouteId !== null || search.trim() !== '' || selectedSearchStop !== null) {
      return;
    }

    const activePublicBuses = buses.filter(
      (bus) => bus.trip_id !== null && bus.route.id !== null,
    );
    if (activePublicBuses.length !== 1) return;

    const [onlyBus] = activePublicBuses;
    if (autoSelectedTripRef.current === onlyBus.trip_id) return;

    autoSelectedTripRef.current = onlyBus.trip_id;
    selectBus(onlyBus);
  }, [buses, search, selectedBus, selectedRouteId, selectedSearchStop, selectBus]);

  const selectRoute = useCallback((route: RouteInfo) => {
    selectedBusRef.current = null;
    setSelectedBus(null);
    setSelectedRouteId(route.id);
    setRouteError(null);
    setLiveBusError(null);
  }, []);

  const clearSelectedBus = () => {
    routeRequest.current += 1;
    selectedBusRef.current = null;
    setSelectedBus(null);
    setSelectedRouteId(null);
    setRouteStops([]);
    setRouteStopsRouteId(null);
    setRouteError(null);
    setLiveBusError(null);
  };

  const query = search.trim().toLocaleLowerCase();
  const selectedLiveBus = selectedBus;
  const selectedRoute = routes.find((route) => route.id === activeRouteId) ?? null;
  const visibleBuses = useMemo(
    () => {
      const trackedBuses = selectedLiveBus
        ? [
            ...buses.filter((bus) => bus.bus_id !== selectedLiveBus.bus_id),
            selectedLiveBus,
          ]
        : buses;
      return trackedBuses.filter(
        (bus) =>
          (!activeRouteId || bus.route.id === activeRouteId) &&
          `${bus.bus_number} ${bus.route.name ?? ''} ${bus.company.name ?? ''}`
            .toLocaleLowerCase()
            .includes(query),
      );
    },
    [activeRouteId, buses, query, selectedLiveBus],
  );
  const visibleStops = useMemo(
    () => (selectedSearchStop ? [selectedSearchStop] : query ? searchedStops : stops).filter(
      (stop) => Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude),
    ),
    [query, searchedStops, selectedSearchStop, stops],
  );
  const visibleRoutes = useMemo(
    () =>
      routes.filter((route) =>
        `${route.code} ${route.name} ${route.origin_stop ?? ''} ${route.destination_stop ?? ''} ${route.company_name ?? ''}`
          .toLocaleLowerCase()
          .includes(query),
      ),
    [routes, query],
  );
  const tripRouteStops = useMemo(
    () =>
      getStopsForTrip(
        routeStopsRouteId === activeRouteId ? routeStops : [],
        selectedLiveBus?.start_stop_id ?? null,
        selectedLiveBus?.end_stop_id ?? null,
      ),
    [activeRouteId, routeStops, routeStopsRouteId, selectedLiveBus?.end_stop_id, selectedLiveBus?.start_stop_id],
  );
  const pickupStopId = tripRouteStops.some((stop) => stop.id === selectedLiveBus?.start_stop_id)
    ? selectedLiveBus?.start_stop_id ?? null
    : tripRouteStops[0]?.id ?? null;
  const destinationStopId = tripRouteStops.some((stop) => stop.id === selectedLiveBus?.end_stop_id)
    ? selectedLiveBus?.end_stop_id ?? null
    : tripRouteStops[tripRouteStops.length - 1]?.id ?? null;
  const routeCoordinates = useMemo(
    () =>
      tripRouteStops
        .filter(
          (stop): stop is StopInfo & { latitude: number; longitude: number } =>
            stop.latitude !== null && stop.longitude !== null,
        )
        .map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude })),
    [tripRouteStops],
  );
  const routeProgressIndex = useMemo(() => {
    if (!selectedLiveBus || selectedLiveBus.trip_id === null) return -1;
    const reportedIndex =
      selectedLiveBus.current_stop_sequence === null
        ? -1
        : tripRouteStops.findIndex(
            (stop) => stop.sequence === selectedLiveBus.current_stop_sequence,
          );
    const gpsIndex = nearestRouteStopIndex(tripRouteStops, {
      latitude: selectedLiveBus.latitude,
      longitude: selectedLiveBus.longitude,
    });
    return Math.max(reportedIndex, gpsIndex);
  }, [selectedLiveBus, tripRouteStops]);
  const remainingRouteCoordinates = useMemo(() => {
    if (!selectedLiveBus || selectedLiveBus.trip_id === null) return [];
    const nextStops = tripRouteStops
      .slice(Math.max(routeProgressIndex, -1) + 1)
      .filter(
        (stop): stop is StopInfo & { latitude: number; longitude: number } =>
          stop.latitude !== null && stop.longitude !== null,
      )
      .map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude }));
    return [
      { latitude: selectedLiveBus.latitude, longitude: selectedLiveBus.longitude },
      ...nextStops,
    ];
  }, [routeProgressIndex, selectedLiveBus, tripRouteStops]);
  const routeMapStops = useMemo<TrackingRouteStop[]>(
    () =>
      tripRouteStops.flatMap((stop, index) => {
        if (stop.latitude === null || stop.longitude === null) return [];
        return [
          {
            id: stop.id,
            name: stop.name,
            latitude: stop.latitude,
            longitude: stop.longitude,
            sequence: index + 1,
            isPickup: stop.id === pickupStopId,
            isDestination: stop.id === destinationStopId,
          },
        ];
      }),
    [destinationStopId, pickupStopId, tripRouteStops],
  );
  const routeFitKey =
    activeRouteId !== null && routeCoordinates.length > 1
      ? `${selectedLiveBus?.trip_id ?? `route-${activeRouteId}`}:${routeCoordinates
          .map((point) => `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`)
          .join(';')}`
      : '';
  const stopCenter = selectedSearchStop ?? visibleStops.find(
    (stop) => Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude),
  );
  const mapCenter =
    activeRouteId && routeCoordinates.length
      ? routeCoordinates[0]
      : (selectedSearchStop
          ? { latitude: selectedSearchStop.latitude, longitude: selectedSearchStop.longitude }
          : location ??
          (stopCenter
            ? { latitude: stopCenter.latitude, longitude: stopCenter.longitude }
            : undefined));
  const DEFAULT_REGION = { latitude: 27.7172, longitude: 85.324 };
  const initialRegion = mapCenter
    ? {
        ...mapCenter,
        latitudeDelta: 0.08,
        longitudeDelta: 0.08,
      }
    : {
        ...DEFAULT_REGION,
        latitudeDelta: 0.12,
        longitudeDelta: 0.12,
      };

  return (
    <View style={styles.container}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <AppScreenHeader
        title="Live Bus Map"
        backButton={{ fallbackHref: '/(tabs)/transit' }}
        rightAction={
          <Pressable
            onPress={() => (location ? void loadNearby(location) : void requestLocation())}
            style={styles.refreshButton}
            accessibilityRole="button"
          >
            <AppText style={styles.refreshButtonText}>
              {refreshing ? 'Updating…' : 'Refresh'}
            </AppText>
          </Pressable>
        }
      />

      <View style={styles.searchWrap}>
        <AppTextInput
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setSelectedSearchStop(null);
            setSearchedStops([]);
            setSearchError(null);
            setSearchingStops(value.trim().length >= 2);
          }}
          placeholder="Search buses, routes, or bus stops"
          placeholderTextColor={theme.tokens.textMuted}
          style={styles.search}
          accessibilityLabel="Search live buses and nearby stops"
        />
      </View>
      {query && !selectedSearchStop ? (
        <View style={styles.searchSuggestions}>
          {searchingStops ? (
            <View style={styles.searchStatus}>
              <ActivityIndicator size="small" color={theme.tokens.actionPrimary} />
              <AppText style={styles.secondary}>Searching bus stops…</AppText>
            </View>
          ) : searchError ? (
            <StatusBanner tone="error" message={searchError} />
          ) : query.length < 2 ? (
            <AppText style={styles.searchStatusText}>Enter at least 2 characters to search bus stops.</AppText>
          ) : searchedStops.length ? (
            <ScrollView
              style={styles.suggestionsList}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
            >
              {searchedStops.slice(0, 6).map((stop) => {
                const hasCoordinates =
                  Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude);
                return (
                  <Pressable
                    key={stop.id}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !hasCoordinates }}
                    disabled={!hasCoordinates}
                    onPress={() => {
                      setSelectedSearchStop(stop);
                      setSearch(stop.name);
                      setSearchError(null);
                    }}
                    style={[styles.suggestionRow, !hasCoordinates && styles.suggestionDisabled]}
                  >
                    <View style={styles.busRowText}>
                      <AppText style={styles.message}>{stop.name}</AppText>
                      <AppText style={styles.secondary}>
                        {hasCoordinates
                          ? `Stop ${stop.code} · Show on map`
                          : `Stop ${stop.code} · Not mapped yet`}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <AppText style={styles.searchStatusText}>
              No bus stops match “{search.trim()}”. Try a different stop name or code.
            </AppText>
          )}
        </View>
      ) : null}

      {loading && !location ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.tokens.actionPrimary} />
          <AppText style={styles.secondary}>Finding your location…</AppText>
        </View>
      ) : (
        <>
          {!permissionGranted || error ? (
            <View style={styles.locationNotice}>
              <StatusBanner
                tone="warning"
                message={
                  error ||
                  'Allow location access to find nearby live buses. You can still search routes and stops without location access.'
                }
              />
              <View style={styles.locationActions}>
                <PrimaryButton
                  loading={requestingLocation}
                  title={
                    permissionGranted
                      ? 'Retry nearby tracking'
                      : permissionCanAskAgain
                        ? 'Enable nearby tracking'
                        : 'Open app settings'
                  }
                  onPress={() => void requestLocation()}
                />
                {permissionGranted ? (
                  <Pressable onPress={() => void Linking.openSettings()} style={styles.settingsButton}>
                    <AppText style={styles.settingsLink}>Open location settings</AppText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          <TrackingMap
            regionKey={`${initialRegion.latitude.toFixed(4)}:${initialRegion.longitude.toFixed(4)}`}
            routeFitKey={routeFitKey}
            initialRegion={initialRegion}
            showUserLocation={permissionGranted && Boolean(location)}
            buses={visibleBuses}
            stops={visibleStops}
            routeStops={routeMapStops}
            routeCoordinates={routeCoordinates}
            remainingRouteCoordinates={remainingRouteCoordinates}
            isStale={isStale}
            freshnessLabel={freshnessLabel}
            onSelectBus={(bus) => void selectBus(bus)}
          />

          <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, Spacing.four) }]}>
            <View style={styles.panelHeader}>
              <AppText style={styles.panelTitle}>
                {selectedLiveBus
                  ? `Bus ${selectedLiveBus.bus_number}`
                  : selectedRoute
                    ? selectedRoute.name
                    : `${visibleBuses.length} nearby ${visibleBuses.length === 1 ? 'bus' : 'buses'}`}
              </AppText>
              <AppText style={styles.secondary}>
                {lastUpdated ? `Checked ${lastUpdated.toLocaleTimeString()}` : 'Waiting for GPS'}
              </AppText>
            </View>

            {selectedLiveBus || selectedRoute ? (
              <ScrollView style={styles.busList} showsVerticalScrollIndicator={false}>
                <View style={styles.selectedBus}>
                  <AppText style={styles.message}>
                    {selectedLiveBus
                      ? `${selectedLiveBus.company.name || 'Transport operator'} · ${selectedLiveBus.route.name || 'Route unavailable'}`
                      : `${selectedRoute?.code ?? ''} · ${selectedRoute?.name ?? 'Route'}`}
                  </AppText>
                  {selectedLiveBus ? (
                    <View style={styles.selectedMetaRow}>
                      <StatusBadge
                        label={freshnessLabel(selectedLiveBus.last_seen_at)}
                        tone={isStale(selectedLiveBus.last_seen_at) ? 'neutral' : 'success'}
                      />
                      {selectedLiveBus.status ? (
                        <AppText style={styles.secondary}>Status: {selectedLiveBus.status}</AppText>
                      ) : null}
                    </View>
                  ) : null}
                  {liveBusError ? <StatusBanner tone="warning" message={liveBusError} /> : null}
                  {selectedLiveBus?.route.destination ? (
                    <AppText style={styles.secondary}>
                      Destination: {selectedLiveBus.route.destination}
                    </AppText>
                  ) : null}
                  {!selectedLiveBus && selectedRoute?.destination_stop ? (
                    <AppText style={styles.secondary}>
                      Destination: {selectedRoute.destination_stop}
                    </AppText>
                  ) : null}
                  {selectedLiveBus?.trip_id !== null &&
                  selectedLiveBus?.trip_id !== undefined &&
                  tripRouteStops.length > 0 ? (
                    <AppText style={styles.secondary}>
                      {routeProgressIndex >= 0
                        ? `Progress: stop ${routeProgressIndex + 1} of ${tripRouteStops.length}`
                        : 'Driver location is approaching the route'}
                      {tripRouteStops[routeProgressIndex + 1]
                        ? ` · Next: ${tripRouteStops[routeProgressIndex + 1].name}`
                        : ' · Destination reached'}
                    </AppText>
                  ) : null}
                  {routeError ? <StatusBanner tone="error" message={routeError} /> : null}
                  {tripRouteStops.length > 0 ? (
                    <View style={styles.stopsWrap}>
                      {tripRouteStops.map((stop, index) => (
                        <AppText key={stop.id} style={styles.stopLine}>
                          {index + 1}. {stop.name}
                          {selectedLiveBus?.trip_id !== null &&
                          selectedLiveBus?.trip_id !== undefined
                            ? index < routeProgressIndex
                              ? ' · Passed'
                              : index === routeProgressIndex
                                ? ' · Current'
                                : ' · Upcoming'
                            : ''}
                        </AppText>
                      ))}
                    </View>
                  ) : null}
                  <Pressable onPress={clearSelectedBus} style={styles.clearSelectionBtn}>
                    <AppText style={styles.clearSelection}>Clear selection</AppText>
                  </Pressable>
                </View>
              </ScrollView>
            ) : (
              <ScrollView
                style={styles.busList}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                      if (location) void loadNearby(location);
                    }}
                    tintColor={theme.tokens.actionPrimary}
                  />
                }
              >
                {query
                  ? visibleRoutes.map((route) => (
                      <Pressable
                        key={`route-${route.id}`}
                        onPress={() => void selectRoute(route)}
                        style={styles.busRow}
                      >
                        <View style={styles.busRowText}>
                          <AppText style={styles.message}>
                            {route.code} · {route.name}
                          </AppText>
                          <AppText style={styles.secondary}>
                            {route.origin_stop && route.destination_stop
                              ? `${route.origin_stop} to ${route.destination_stop}`
                              : route.company_name || 'Transport route'}
                          </AppText>
                        </View>
                        <StatusBadge label="Route" tone="info" />
                      </Pressable>
                    ))
                  : null}
                {query && visibleStops.length ? (
                  <AppText style={styles.matchingHint}>
                    {visibleStops.length} matching stops shown on map.
                  </AppText>
                ) : null}
                {visibleBuses.map((bus) => {
                  const stale = isStale(bus.last_seen_at);
                  return (
                    <Pressable
                      key={bus.bus_id}
                      onPress={() => void selectBus(bus)}
                      style={styles.busRow}
                    >
                      <View style={styles.busRowText}>
                        <AppText style={styles.message}>
                          Bus {bus.bus_number} · {bus.route.name || 'Route unavailable'}
                        </AppText>
                        <AppText style={styles.secondary}>
                          {bus.company.name || 'Operator unavailable'}
                        </AppText>
                      </View>
                      <StatusBadge
                        label={freshnessLabel(bus.last_seen_at)}
                        tone={stale ? 'neutral' : 'success'}
                      />
                    </Pressable>
                  );
                })}
                {!visibleRoutes.length && !visibleBuses.length && !visibleStops.length ? (
                  <AppText style={styles.emptyNotice}>
                    {permissionGranted
                      ? 'No active buses are reporting a recent location in this area.'
                      : 'Enable location to retrieve nearby active buses.'}
                  </AppText>
                ) : null}
              </ScrollView>
            )}
          </View>
        </>
      )}
    </View>
  );
}

function isStale(lastSeenAt: string | null): boolean {
  if (!lastSeenAt) return true;
  const timestamp = Date.parse(lastSeenAt);
  return Number.isNaN(timestamp) || Date.now() - timestamp > STALE_AFTER_MS;
}

function freshnessLabel(lastSeenAt: string | null): string {
  if (isStale(lastSeenAt)) return 'Offline / stale';
  const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(lastSeenAt!)) / 1000));
  return `${elapsed}s ago`;
}

function createStyles(theme: ReturnType<typeof useTheme>) {
  const { tokens } = theme;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: tokens.background,
    },
    refreshButton: {
      paddingHorizontal: Spacing.three,
      paddingVertical: 6,
      borderRadius: Radius.pill,
      backgroundColor: tokens.brandTint,
    },
    refreshButtonText: {
      color: tokens.actionPrimary,
      fontSize: 12,
      fontFamily: FontFamilies.semiBold,
    },
    searchWrap: {
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.two + 2,
      backgroundColor: tokens.background,
    },
    search: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.medium,
      borderColor: tokens.border,
      borderWidth: StyleSheet.hairlineWidth,
      color: tokens.textPrimary,
      paddingHorizontal: Spacing.three,
      minHeight: 44,
      fontSize: 14,
      fontFamily: FontFamilies.regular,
    },
    searchSuggestions: {
      marginHorizontal: Spacing.four,
      marginBottom: Spacing.two,
      maxHeight: 210,
      borderRadius: Radius.medium,
      borderColor: tokens.border,
      borderWidth: StyleSheet.hairlineWidth,
      backgroundColor: tokens.surfacePrimary,
      overflow: 'hidden',
    },
    suggestionsList: {
      maxHeight: 210,
    },
    suggestionRow: {
      minHeight: 56,
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.two,
      borderBottomColor: tokens.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      justifyContent: 'center',
    },
    suggestionDisabled: {
      opacity: 0.55,
    },
    searchStatus: {
      minHeight: 48,
      paddingHorizontal: Spacing.three,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    searchStatusText: {
      color: tokens.textSecondary,
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.three,
    },
    panel: {
      maxHeight: '46%',
      backgroundColor: tokens.surfacePrimary,
      borderTopColor: tokens.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
    },
    panelHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: Spacing.two,
      marginBottom: Spacing.two,
    },
    panelTitle: {
      color: tokens.textPrimary,
      fontSize: 16,
      fontFamily: FontFamilies.bold,
      flex: 1,
    },
    busList: {
      flexGrow: 0,
    },
    busRow: {
      borderTopColor: tokens.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingVertical: Spacing.three,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.two,
    },
    busRowText: {
      flex: 1,
      gap: 2,
    },
    selectedBus: {
      gap: Spacing.two,
      paddingBottom: Spacing.two,
    },
    selectedMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    stopsWrap: {
      paddingTop: Spacing.one,
      gap: 3,
    },
    stopLine: {
      color: tokens.textSecondary,
      fontSize: 13,
      fontFamily: FontFamilies.regular,
    },
    secondary: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
    },
    matchingHint: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.medium,
      paddingBottom: Spacing.two,
    },
    emptyNotice: {
      color: tokens.textSecondary,
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      paddingVertical: Spacing.three,
    },
    message: {
      color: tokens.textPrimary,
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
    },
    clearSelectionBtn: {
      alignSelf: 'flex-start',
      paddingVertical: Spacing.one,
    },
    clearSelection: {
      color: tokens.actionPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: Spacing.five,
      gap: Spacing.three,
    },
    locationNotice: {
      backgroundColor: tokens.surfacePrimary,
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: tokens.border,
      gap: Spacing.three,
    },
    locationActions: {
      gap: Spacing.two,
    },
    settingsButton: {
      alignSelf: 'center',
      paddingVertical: Spacing.one,
    },
    settingsLink: {
      color: tokens.actionPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
  });
}
