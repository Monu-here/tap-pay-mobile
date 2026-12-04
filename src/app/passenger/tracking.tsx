import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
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
import { TrackingMap } from '@/features/passenger/components/TrackingMap';
import {
  getRouteStops,
  getRoutes,
  type RouteInfo,
  type StopInfo,
} from '@/features/passenger/services/passengerApi';
import {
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

export default function LiveBusTrackingScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [location, setLocation] = useState<Coordinates | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [buses, setBuses] = useState<PublicNearbyBus[]>([]);
  const [stops, setStops] = useState<PublicStop[]>([]);
  const [searchedStops, setSearchedStops] = useState<PublicStop[]>([]);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [routeStops, setRouteStops] = useState<StopInfo[]>([]);
  const [selectedBus, setSelectedBus] = useState<PublicNearbyBus | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const routeRequest = useRef(0);

  const loadNearby = useCallback(async (coords: Coordinates) => {
    setRefreshing(true);
    setError(null);
    try {
      const [busResult, stopResult] = await Promise.all([
        getNearbyBuses(coords.latitude, coords.longitude, 10),
        getNearbyStops(coords.latitude, coords.longitude, 5),
      ]);

      if (busResult.ok && busResult.data) {
        setBuses(busResult.data.buses);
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
    setLoading(true);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      setPermissionGranted(permission.granted);
      if (!permission.granted) {
        setError(
          'Location permission is required to find nearby live buses. You can still browse routes without sharing your location.',
        );
        setLoading(false);
        return;
      }

      if (!(await Location.hasServicesEnabledAsync())) {
        setError('Location services are turned off. Enable GPS and retry to find nearby buses.');
        setLoading(false);
        return;
      }

      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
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
      setLoading(false);
    }
  }, [loadNearby]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (!active) return;
        setPermissionGranted(permission.granted);
        if (!permission.granted) {
          setLoading(false);
          return;
        }
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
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
    if (!queryValue) return;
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
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    if (!location) return;
    const timer = setInterval(() => {
      void loadNearby(location);
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [loadNearby, location]);

  const loadSelectedRouteStops = useCallback(async (routeId: number, requestId: number) => {
    try {
      const result = await getRouteStops(routeId);
      if (routeRequest.current !== requestId) return;
      if (result.ok && result.data) {
        setRouteStops(result.data.stops);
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

  const selectBus = useCallback(
    async (bus: PublicNearbyBus) => {
      const requestId = ++routeRequest.current;
      setSelectedBus(bus);
      setSelectedRouteId(bus.route.id);
      setRouteStops([]);
      setRouteError(null);
      if (!bus.route.id) return;
      await loadSelectedRouteStops(bus.route.id, requestId);
    },
    [loadSelectedRouteStops],
  );

  const selectRoute = useCallback(
    async (route: RouteInfo) => {
      const requestId = ++routeRequest.current;
      setSelectedBus(null);
      setSelectedRouteId(route.id);
      setRouteStops([]);
      setRouteError(null);
      await loadSelectedRouteStops(route.id, requestId);
    },
    [loadSelectedRouteStops],
  );

  const clearSelectedBus = () => {
    routeRequest.current += 1;
    setSelectedBus(null);
    setSelectedRouteId(null);
    setRouteStops([]);
    setRouteError(null);
  };

  const query = search.trim().toLocaleLowerCase();
  const selectedRoute = routes.find((route) => route.id === selectedRouteId) ?? null;
  const visibleBuses = useMemo(
    () =>
      buses.filter(
        (bus) =>
          (!selectedRouteId || bus.route.id === selectedRouteId) &&
          `${bus.bus_number} ${bus.route.name ?? ''} ${bus.company.name ?? ''}`
            .toLocaleLowerCase()
            .includes(query),
      ),
    [buses, query, selectedRouteId],
  );
  const visibleStops = useMemo(
    () => (query ? searchedStops : stops),
    [query, searchedStops, stops],
  );
  const visibleRoutes = useMemo(
    () =>
      routes.filter((route) =>
        `${route.code} ${route.name} ${route.company_name ?? ''}`
          .toLocaleLowerCase()
          .includes(query),
      ),
    [routes, query],
  );
  const routeCoordinates = routeStops
    .filter(
      (stop): stop is StopInfo & { latitude: number; longitude: number } =>
        stop.latitude !== null && stop.longitude !== null,
    )
    .map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude }));
  const stopCenter = visibleStops.find(
    (stop) => Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude),
  );
  const mapCenter =
    selectedRouteId && routeCoordinates.length
      ? routeCoordinates[0]
      : (location ??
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
            setSearchError(null);
            if (!value.trim()) setSearchedStops([]);
          }}
          placeholder="Search bus, route, company, or stop"
          placeholderTextColor={theme.tokens.textMuted}
          style={styles.search}
          accessibilityLabel="Search live buses and nearby stops"
        />
      </View>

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
                  title={permissionGranted ? 'Retry nearby tracking' : 'Enable nearby tracking'}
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
            initialRegion={initialRegion}
            showUserLocation={permissionGranted && Boolean(location)}
            buses={visibleBuses}
            stops={visibleStops}
            routeCoordinates={routeCoordinates}
            isStale={isStale}
            freshnessLabel={freshnessLabel}
            onSelectBus={(bus) => void selectBus(bus)}
          />

          <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, Spacing.four) }]}>
            <View style={styles.panelHeader}>
              <AppText style={styles.panelTitle}>
                {selectedBus
                  ? `Bus ${selectedBus.bus_number}`
                  : selectedRoute
                    ? selectedRoute.name
                    : `${visibleBuses.length} nearby ${visibleBuses.length === 1 ? 'bus' : 'buses'}`}
              </AppText>
              <AppText style={styles.secondary}>
                {lastUpdated ? `Checked ${lastUpdated.toLocaleTimeString()}` : 'Waiting for GPS'}
              </AppText>
            </View>

            {selectedBus || selectedRoute ? (
              <ScrollView style={styles.busList} showsVerticalScrollIndicator={false}>
                <View style={styles.selectedBus}>
                  <AppText style={styles.message}>
                    {selectedBus
                      ? `${selectedBus.company.name || 'Transport operator'} · ${selectedBus.route.name || 'Route unavailable'}`
                      : `${selectedRoute?.code ?? ''} · ${selectedRoute?.name ?? 'Route'}`}
                  </AppText>
                  {selectedBus ? (
                    <View style={styles.selectedMetaRow}>
                      <StatusBadge
                        label={freshnessLabel(selectedBus.last_seen_at)}
                        tone={isStale(selectedBus.last_seen_at) ? 'neutral' : 'success'}
                      />
                      {selectedBus.status ? (
                        <AppText style={styles.secondary}>Status: {selectedBus.status}</AppText>
                      ) : null}
                    </View>
                  ) : null}
                  {selectedBus?.route.destination ? (
                    <AppText style={styles.secondary}>
                      Destination: {selectedBus.route.destination}
                    </AppText>
                  ) : null}
                  {!selectedBus && selectedRoute?.destination_stop ? (
                    <AppText style={styles.secondary}>
                      Destination: {selectedRoute.destination_stop}
                    </AppText>
                  ) : null}
                  {routeError ? <StatusBanner tone="error" message={routeError} /> : null}
                  {routeStops.length > 0 ? (
                    <View style={styles.stopsWrap}>
                      {routeStops.map((stop) => (
                        <AppText key={stop.id} style={styles.stopLine}>
                          {stop.sequence}. {stop.name}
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
                            {route.company_name || 'Transport route'}
                          </AppText>
                        </View>
                        <StatusBadge label="Route" tone="info" />
                      </Pressable>
                    ))
                  : null}
                {searchError ? <StatusBanner tone="error" message={searchError} /> : null}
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
                {!visibleRoutes.length && !visibleBuses.length ? (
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
