import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, AppTextInput } from '@/components/typography/app-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import {
  getJourneyOptions,
  getRecentJourneySearches,
  getRouteDepartures,
  getRouteStops,
  saveRecentJourneySearch,
  type RecentJourneySearch,
  type RouteDeparture,
  type RouteInfo,
  type StopInfo,
} from '@/features/passenger/services/passengerApi';
import {
  getNearbyStops,
  searchStops,
  type PublicStop,
} from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

export function JourneyPlanner() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [fromQuery, setFromQuery] = useState('');
  const [toQuery, setToQuery] = useState('');
  const [fromStop, setFromStop] = useState<PublicStop | null>(null);
  const [toStop, setToStop] = useState<PublicStop | null>(null);
  const [fromResults, setFromResults] = useState<PublicStop[]>([]);
  const [toResults, setToResults] = useState<PublicStop[]>([]);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentJourneySearch[]>([]);
  const [busySearch, setBusySearch] = useState<'from' | 'to' | 'plan' | 'location' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<RouteInfo | null>(null);
  const [routeStops, setRouteStops] = useState<StopInfo[]>([]);
  const [departures, setDepartures] = useState<RouteDeparture[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadRecentSearches = useCallback(async () => {
    try {
      const result = await getRecentJourneySearches();
      if (result.ok && result.data) setRecentSearches(result.data.searches);
    } catch {
      setError('Recent searches could not be loaded.');
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void loadRecentSearches());
    return () => cancelAnimationFrame(frame);
  }, [loadRecentSearches]);

  const findStops = async (direction: 'from' | 'to') => {
    const query = direction === 'from' ? fromQuery.trim() : toQuery.trim();
    if (query.length < 2) {
      setError('Enter at least two characters to search for a stop.');
      return;
    }
    setError(null);
    setBusySearch(direction);
    try {
      const result = await searchStops(query);
      if (!result.ok || !result.data) {
        setError(result.message || 'Could not search bus stops.');
        return;
      }
      if (direction === 'from') setFromResults(result.data.stops);
      else setToResults(result.data.stops);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Stop search is unavailable.');
    } finally {
      setBusySearch(null);
    }
  };

  const chooseStop = (stop: PublicStop, direction: 'from' | 'to') => {
    if (direction === 'from') {
      setFromStop(stop);
      setFromQuery(stop.name);
      setFromResults([]);
    } else {
      setToStop(stop);
      setToQuery(stop.name);
      setToResults([]);
    }
    setError(null);
  };

  const handleCurrentLocation = async () => {
    setError(null);
    setBusySearch('location');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError(
          permission.canAskAgain
            ? 'Allow location access to find a nearby starting stop.'
            : 'Location access is disabled. Enable it in device settings to use your current location.',
        );
        return;
      }
      if (!(await Location.hasServicesEnabledAsync())) {
        setError('Turn on device location services to find a nearby starting stop.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const result = await getNearbyStops(
        position.coords.latitude,
        position.coords.longitude,
        3000,
      );
      if (!result.ok || !result.data) {
        setError(result.message || 'Nearby bus stops could not be loaded.');
        return;
      }
      if (result.data.stops.length === 0) {
        setError('No bus stops were found near your current location. Search for a starting stop instead.');
        return;
      }

      const distanceToStop = (stop: PublicStop) => {
        if (typeof stop.distance_km === 'number') return stop.distance_km;
        const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
        const latitudeDelta = toRadians(stop.latitude - position.coords.latitude);
        const longitudeDelta = toRadians(stop.longitude - position.coords.longitude);
        const a =
          Math.sin(latitudeDelta / 2) ** 2 +
          Math.cos(toRadians(position.coords.latitude)) *
            Math.cos(toRadians(stop.latitude)) *
            Math.sin(longitudeDelta / 2) ** 2;
        return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };
      const nearestStop = [...result.data.stops].sort(
        (first, second) => distanceToStop(first) - distanceToStop(second),
      )[0];
      chooseStop(nearestStop, 'from');
    } catch (locationError) {
      setError(
        locationError instanceof Error
          ? locationError.message
          : 'Could not determine your current location.',
      );
    } finally {
      setBusySearch(null);
    }
  };

  const planJourney = async (origin = fromStop, destination = toStop) => {
    if (!origin || !destination) {
      setError('Choose both a starting stop and a destination.');
      return;
    }
    if (origin.id === destination.id) {
      setError('Choose different starting and destination stops.');
      return;
    }
    setError(null);
    setRoutes([]);
    setBusySearch('plan');
    try {
      const result = await getJourneyOptions(origin.id, destination.id);
      if (!result.ok || !result.data) {
        setError(result.message || 'Could not find routes for these stops.');
        return;
      }
      setRoutes(result.data.routes);
      const saved = await saveRecentJourneySearch(origin.id, destination.id);
      if (saved.ok) await loadRecentSearches();
    } catch (planError) {
      setError(planError instanceof Error ? planError.message : 'Journey planning is unavailable.');
    } finally {
      setBusySearch(null);
    }
  };

  const reopenSearch = async (search: RecentJourneySearch) => {
    if (!search.from_stop || !search.to_stop) {
      setError('One of the stops in this search is no longer available.');
      return;
    }
    setError(null);
    setBusySearch('plan');
    try {
      const [fromResult, toResult] = await Promise.all([
        searchStops(search.from_stop.name),
        searchStops(search.to_stop.name),
      ]);
      if (!fromResult.ok || !fromResult.data || !toResult.ok || !toResult.data) {
        setError(
          (!fromResult.ok && fromResult.message) ||
            (!toResult.ok && toResult.message) ||
            'Could not reload this saved search.',
        );
        return;
      }
      const origin = fromResult.data.stops.find((stop) => stop.id === search.from_stop?.id);
      const destination = toResult.data.stops.find((stop) => stop.id === search.to_stop?.id);
      if (!origin || !destination) {
        setError('A stop in this recent search is no longer available.');
        return;
      }
      setFromStop(origin);
      setFromQuery(origin.name);
      setToStop(destination);
      setToQuery(destination.name);
      await planJourney(origin, destination);
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Could not reopen this search.');
    } finally {
      setBusySearch(null);
    }
  };

  const openRoute = async (route: RouteInfo) => {
    setSelectedRoute(route);
    setRouteStops([]);
    setDepartures([]);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const [stopsResult, departuresResult] = await Promise.all([
        getRouteStops(route.id),
        getRouteDepartures(route.id),
      ]);
      if (stopsResult.ok && stopsResult.data) setRouteStops(stopsResult.data.stops);
      else setDetailError(stopsResult.message || 'Route stops could not be loaded.');
      if (departuresResult.ok && departuresResult.data) setDepartures(departuresResult.data.departures);
      else setDetailError(departuresResult.message || 'Scheduled departures could not be loaded.');
    } catch (loadError) {
      setDetailError(loadError instanceof Error ? loadError.message : 'Route details could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <>
      <View style={styles.card}>
        <View style={styles.headingRow}>
          <View style={styles.iconBox}>
            <SymbolView
              name={{ ios: 'point.topleft.down.curvedto.point.bottomright.up', android: 'alt_route', web: 'alt_route' }}
              size={18}
              tintColor={theme.tokens.actionPrimary}
            />
          </View>
          <View style={styles.headingTextWrap}>
            <AppText style={styles.title}>Plan a Journey</AppText>
            <AppText style={styles.subtitle}>Find routes between two bus stops</AppText>
          </View>
        </View>

        <StopPicker
          label="Starting stop"
          query={fromQuery}
          results={fromResults}
          loading={busySearch === 'from'}
          onQueryChange={(value) => {
            setFromQuery(value);
            setFromStop(null);
            setFromResults([]);
          }}
          onSearch={() => void findStops('from')}
          onSelect={(stop) => chooseStop(stop, 'from')}
          theme={theme}
          styles={styles}
        />

        <Pressable
          accessibilityRole="button"
          disabled={busySearch !== null}
          onPress={() => void handleCurrentLocation()}
          style={[styles.locationButton, busySearch !== null && styles.disabled]}
        >
          {busySearch === 'location' ? (
            <ActivityIndicator size="small" color={theme.tokens.actionPrimary} />
          ) : (
            <SymbolView
              name={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }}
              size={14}
              tintColor={theme.tokens.actionPrimary}
            />
          )}
          <AppText style={styles.locationButtonText}>
            {busySearch === 'location' ? 'Finding nearby stop…' : 'Use current location'}
          </AppText>
        </Pressable>

        <StopPicker
          label="Destination stop"
          query={toQuery}
          results={toResults}
          loading={busySearch === 'to'}
          onQueryChange={(value) => {
            setToQuery(value);
            setToStop(null);
            setToResults([]);
          }}
          onSearch={() => void findStops('to')}
          onSelect={(stop) => chooseStop(stop, 'to')}
          theme={theme}
          styles={styles}
        />

        <PrimaryButton
          title="Find Routes"
          onPress={() => void planJourney()}
          loading={busySearch === 'plan'}
          disabled={busySearch !== null}
        />

        {error ? <StatusBanner tone="error" message={error} /> : null}

        {recentSearches.length > 0 ? (
          <View style={styles.recentSection}>
            <AppText style={styles.recentHeading}>Recent journeys</AppText>
            <View style={styles.recentList}>
              {recentSearches.slice(0, 3).map((search, index) => (
                <Pressable
                  key={search.id}
                  disabled={busySearch !== null}
                  onPress={() => void reopenSearch(search)}
                  style={[styles.recentRow, index > 0 && styles.rowDivider]}
                >
                  <AppText style={styles.recentText} numberOfLines={1}>
                    {search.from_stop?.name || 'Stop unavailable'} → {search.to_stop?.name || 'Stop unavailable'}
                  </AppText>
                  <AppText style={styles.recentDate}>
                    {new Date(search.searched_at).toLocaleDateString()}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {routes.length > 0 ? (
          <View style={styles.resultsSection}>
            <AppText style={styles.recentHeading}>Matching routes</AppText>
            <View style={styles.recentList}>
              {routes.map((route, index) => (
                <Pressable
                  key={route.id}
                  onPress={() => void openRoute(route)}
                  style={[styles.routeOption, index > 0 && styles.rowDivider]}
                >
                  <View style={styles.routeOptionMain}>
                    <AppText style={styles.routeName}>{route.name}</AppText>
                    <AppText style={styles.routeMeta}>
                      {route.company_name || 'Public transit'}
                      {route.estimated_minutes ? ` · ~${route.estimated_minutes} min` : ''}
                    </AppText>
                  </View>
                  <View style={styles.routeCodePill}>
                    <AppText style={styles.routeCodeText}>{route.code}</AppText>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {routes.length === 0 && fromStop && toStop && busySearch !== 'plan' && !error ? (
          <AppText style={styles.hint}>No direct routes were found for these stops.</AppText>
        ) : null}
      </View>

      <Modal
        visible={selectedRoute !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRoute(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, Spacing.four) }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.modalHeadingText}>
                <AppText style={styles.modalCode}>{selectedRoute?.code}</AppText>
                <AppText style={styles.modalTitle}>{selectedRoute?.name}</AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close route details"
                onPress={() => setSelectedRoute(null)}
                hitSlop={10}
              >
                <SymbolView
                  name={{ ios: 'xmark', android: 'close', web: 'close' }}
                  size={20}
                  tintColor={theme.tokens.textSecondary}
                />
              </Pressable>
            </View>
            {detailLoading ? (
              <View style={styles.detailLoading}>
                <ActivityIndicator size="small" color={theme.tokens.actionPrimary} />
                <AppText style={styles.hint}>Loading route stops and schedules…</AppText>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {detailError ? (
                  <View style={styles.detailBannerWrap}>
                    <StatusBanner tone="error" message={detailError} />
                  </View>
                ) : null}
                <AppText style={styles.recentHeading}>Stops</AppText>
                {routeStops.length ? (
                  routeStops.map((stop) => (
                    <AppText key={stop.id} style={styles.detailLine}>
                      {stop.sequence}. {stop.name}
                    </AppText>
                  ))
                ) : (
                  <AppText style={styles.hint}>No route stops are available.</AppText>
                )}
                <AppText style={[styles.recentHeading, styles.departureHeading]}>
                  Departures · next 24 hours
                </AppText>
                {departures.length ? (
                  departures.slice(0, 5).map((departure) => (
                    <AppText key={departure.trip_id} style={styles.detailLine}>
                      {new Date(departure.scheduled_departure).toLocaleString()}
                      {departure.bus_number ? ` · Bus ${departure.bus_number}` : ''}
                    </AppText>
                  ))
                ) : (
                  <AppText style={styles.hint}>No scheduled departures are published.</AppText>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

type StopPickerProps = {
  label: string;
  query: string;
  results: PublicStop[];
  loading: boolean;
  onQueryChange: (value: string) => void;
  onSearch: () => void;
  onSelect: (stop: PublicStop) => void;
  theme: ReturnType<typeof useTheme>;
  styles: ReturnType<typeof createStyles>;
};

function StopPicker({
  label,
  query,
  results,
  loading,
  onQueryChange,
  onSearch,
  onSelect,
  theme,
  styles,
}: StopPickerProps) {
  return (
    <View style={styles.picker}>
      <AppTextInput
        accessibilityLabel={label}
        returnKeyType="search"
        onSubmitEditing={onSearch}
        value={query}
        onChangeText={onQueryChange}
        placeholder={label}
        placeholderTextColor={theme.tokens.textMuted}
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        onPress={onSearch}
        disabled={loading}
        style={styles.searchButton}
      >
        {loading ? (
          <ActivityIndicator size="small" color={theme.tokens.actionPrimary} />
        ) : (
          <AppText style={styles.searchButtonText}>Search</AppText>
        )}
      </Pressable>
      {results.length > 0 ? (
        <View style={styles.stopResultsWrap}>
          {results.map((stop, index) => (
            <Pressable
              key={stop.id}
              onPress={() => onSelect(stop)}
              style={[styles.stopOption, index > 0 && styles.rowDivider]}
            >
              <AppText style={styles.stopName}>{stop.name}</AppText>
              {stop.code ? <AppText style={styles.stopCode}>{stop.code}</AppText> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>) {
  const { tokens } = theme;
  return StyleSheet.create({
    card: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      padding: Spacing.four,
      gap: Spacing.three,
    },
    headingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.three,
    },
    headingTextWrap: {
      flex: 1,
    },
    iconBox: {
      width: 36,
      height: 36,
      borderRadius: Radius.medium,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.brandTint,
    },
    title: {
      color: tokens.textPrimary,
      fontSize: 15,
      fontFamily: FontFamilies.bold,
    },
    subtitle: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      marginTop: 2,
    },
    picker: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.two,
    },
    input: {
      flex: 1,
      minWidth: 180,
      minHeight: 44,
      paddingHorizontal: Spacing.three,
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: tokens.border,
      color: tokens.textPrimary,
      backgroundColor: tokens.surfaceSecondary,
      fontSize: 14,
      fontFamily: FontFamilies.regular,
    },
    searchButton: {
      minWidth: 74,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: Spacing.three,
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
    },
    searchButtonText: {
      color: tokens.textPrimary,
      fontFamily: FontFamilies.semiBold,
      fontSize: 13,
    },
    locationButton: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
      paddingHorizontal: Spacing.three,
      paddingVertical: 6,
      borderRadius: Radius.pill,
      backgroundColor: tokens.brandTint,
    },
    locationButtonText: {
      color: tokens.actionPrimary,
      fontSize: 12,
      fontFamily: FontFamilies.semiBold,
    },
    stopResultsWrap: {
      width: '100%',
      borderRadius: Radius.medium,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
      overflow: 'hidden',
    },
    stopOption: {
      paddingVertical: Spacing.two + 2,
      paddingHorizontal: Spacing.three,
    },
    stopName: {
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    stopCode: {
      color: tokens.textMuted,
      fontSize: 11,
      fontFamily: FontFamilies.regular,
      marginTop: 2,
    },
    disabled: {
      opacity: 0.6,
    },
    hint: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
    },
    recentSection: {
      gap: Spacing.two,
      paddingTop: Spacing.one,
    },
    resultsSection: {
      gap: Spacing.two,
      paddingTop: Spacing.one,
    },
    recentHeading: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.semiBold,
    },
    recentList: {
      borderRadius: Radius.medium,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
      overflow: 'hidden',
    },
    recentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.two,
      paddingVertical: Spacing.two + 2,
      paddingHorizontal: Spacing.three,
    },
    rowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    recentText: {
      flex: 1,
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.medium,
    },
    recentDate: {
      color: tokens.textMuted,
      fontSize: 11,
      fontFamily: FontFamilies.regular,
    },
    routeOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.three,
      paddingVertical: Spacing.three,
      paddingHorizontal: Spacing.three,
    },
    routeOptionMain: {
      flex: 1,
      gap: 2,
    },
    routeName: {
      color: tokens.textPrimary,
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
    },
    routeMeta: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
    },
    routeCodePill: {
      paddingHorizontal: Spacing.two,
      paddingVertical: 3,
      borderRadius: Radius.xs,
      backgroundColor: tokens.brandTint,
    },
    routeCodeText: {
      color: tokens.actionPrimary,
      fontSize: 11,
      fontFamily: FontFamilies.bold,
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    modalCard: {
      maxHeight: '78%',
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
      backgroundColor: tokens.surfacePrimary,
      borderTopLeftRadius: Radius.sheet,
      borderTopRightRadius: Radius.sheet,
      gap: Spacing.three,
    },
    modalHandle: {
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: tokens.border,
      marginBottom: Spacing.one,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    modalHeadingText: {
      flex: 1,
      gap: 2,
    },
    modalCode: {
      color: tokens.actionPrimary,
      fontSize: 12,
      fontFamily: FontFamilies.bold,
    },
    modalTitle: {
      color: tokens.textPrimary,
      fontSize: 18,
      fontFamily: FontFamilies.bold,
    },
    detailLoading: {
      minHeight: 110,
      alignItems: 'center',
      justifyContent: 'center',
      gap: Spacing.two,
    },
    detailBannerWrap: {
      marginBottom: Spacing.three,
    },
    detailLine: {
      paddingVertical: Spacing.two,
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.regular,
    },
    departureHeading: {
      marginTop: Spacing.four,
    },
  });
}
