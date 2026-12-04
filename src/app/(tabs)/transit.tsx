import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RouteListSkeleton } from '@/components/skeletons/ScreenSkeletons';
import { AppText, AppTextInput } from '@/components/typography/app-text';
import { AppScreenHeader } from '@/components/ui/app-screen-header';
import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusBanner } from '@/components/ui/status-banner';
import { Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import {
  getJourneyOptions,
  getPassengerFavorites,
  getRecentJourneySearches,
  getRouteDepartures,
  getRouteStops,
  getRoutes,
  saveRecentJourneySearch,
  setRouteFavorite,
  setStopFavorite,
  type FavoriteStopInfo,
  type RecentJourneySearch,
  type RouteDeparture,
  type RouteInfo,
  type StopInfo,
} from '@/features/passenger/services/passengerApi';
import {
  getNearbyBuses,
  getNearbyStops,
  getServiceNotices,
  searchStops,
  type PublicNearbyBus,
  type PublicStop,
  type ServiceNoticeItem,
} from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

const LIVE_LOCATION_MAX_AGE_MS = 120_000;

function isBusLocationFresh(lastSeenAt: string | null, status: string | null): boolean {
  if (!lastSeenAt || status !== 'active') return false;
  const timestamp = Date.parse(lastSeenAt);
  return Number.isFinite(timestamp) && Date.now() - timestamp <= LIVE_LOCATION_MAX_AGE_MS;
}

export default function TransitScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { section, query } = useLocalSearchParams<{ section?: string; query?: string }>();
  const initialSection = section === 'saved' ? 'saved' : 'routes';
  const hasBusSearch = typeof query === 'string' && query.trim().length > 0;

  const [activeSegment, setActiveSegment] = useState<'routes' | 'nearby' | 'saved'>(
    hasBusSearch ? 'nearby' : initialSection,
  );
  const [searchQuery, setSearchQuery] = useState(typeof query === 'string' ? query : '');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [nearbyStops, setNearbyStops] = useState<PublicStop[]>([]);
  const [nearbyBuses, setNearbyBuses] = useState<PublicNearbyBus[]>([]);
  const [nearbyLocationAvailable, setNearbyLocationAvailable] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [serviceNotices, setServiceNotices] = useState<ServiceNoticeItem[]>([]);
  const [serviceNoticesError, setServiceNoticesError] = useState<string | null>(null);
  const [favoriteRouteIds, setFavoriteRouteIds] = useState<number[]>([]);
  const [favoriteStopIds, setFavoriteStopIds] = useState<number[]>([]);
  const [favoriteStops, setFavoriteStops] = useState<FavoriteStopInfo[]>([]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [fromStopQuery, setFromStopQuery] = useState('');
  const [toStopQuery, setToStopQuery] = useState('');
  const [fromStopResults, setFromStopResults] = useState<PublicStop[]>([]);
  const [toStopResults, setToStopResults] = useState<PublicStop[]>([]);
  const [fromStop, setFromStop] = useState<PublicStop | null>(null);
  const [toStop, setToStop] = useState<PublicStop | null>(null);
  const [journeyOptions, setJourneyOptions] = useState<RouteInfo[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentJourneySearch[]>([]);
  const [recentSearchError, setRecentSearchError] = useState<string | null>(null);
  const [plannerError, setPlannerError] = useState<string | null>(null);
  const [plannerLoading, setPlannerLoading] = useState(false);

  const [selectedRoute, setSelectedRoute] = useState<RouteInfo | null>(null);
  const [routeStops, setRouteStops] = useState<StopInfo[]>([]);
  const [loadingStops, setLoadingStops] = useState(false);
  const [routeDepartures, setRouteDepartures] = useState<RouteDeparture[]>([]);
  const [loadingDepartures, setLoadingDepartures] = useState(false);
  const [departureError, setDepartureError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof query !== 'string') return;
    const frame = requestAnimationFrame(() => {
      setSearchQuery(query);
      setActiveSegment('nearby');
    });
    return () => cancelAnimationFrame(frame);
  }, [query]);

  const filteredNearbyBuses = nearbyBuses.filter((bus) => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    if (!normalizedQuery) return true;
    return [
      bus.bus_number,
      bus.route.name,
      bus.route.destination,
      bus.company.name,
    ].some((value) => value?.toLowerCase().includes(normalizedQuery));
  });

  const loadTransitData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      let location: Location.LocationObject | null = null;
      let locationError: string | null = null;
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status === 'granted') {
          location = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
        } else {
          locationError = 'Location permission is needed to show nearby buses and stops.';
        }
      } catch (error) {
        locationError = error instanceof Error ? error.message : 'Unable to access your location.';
        location = null;
      }

      const [routesRes, favoritesRes, noticesRes, recentSearchesRes] = await Promise.all([
        getRoutes(),
        getPassengerFavorites(),
        getServiceNotices(),
        getRecentJourneySearches(),
      ]);
      const [stopsRes, busesRes] = location
        ? await Promise.all([
            getNearbyStops(location.coords.latitude, location.coords.longitude, 3000),
            getNearbyBuses(location.coords.latitude, location.coords.longitude, 10),
          ])
        : [null, null];

      if (routesRes.ok && routesRes.data) setRoutes(routesRes.data.routes || []);
      if (favoritesRes.ok && favoritesRes.data) {
        setFavoriteRouteIds(favoritesRes.data.route_ids);
        setFavoriteStopIds(favoritesRes.data.stop_ids);
        setFavoriteStops(favoritesRes.data.favorite_stops);
      }
      if (stopsRes?.ok && stopsRes.data) setNearbyStops(stopsRes.data.stops || []);
      if (busesRes?.ok && busesRes.data) setNearbyBuses(busesRes.data.buses || []);
      if (!location) {
        setNearbyStops([]);
        setNearbyBuses([]);
      }
      setNearbyLocationAvailable(location !== null);
      setNearbyError(
        !location
          ? locationError
          : !busesRes?.ok
            ? busesRes?.message || 'Nearby buses could not be retrieved.'
            : !stopsRes?.ok
              ? stopsRes?.message || 'Nearby stops could not be retrieved.'
              : null,
      );
      if (noticesRes.ok && noticesRes.data) {
        setServiceNotices(noticesRes.data.notices);
        setServiceNoticesError(null);
      } else if (!noticesRes.ok) {
        setServiceNoticesError(noticesRes.message || 'Could not load current service notices.');
      }
      if (recentSearchesRes.ok && recentSearchesRes.data) {
        setRecentSearches(recentSearchesRes.data.searches);
        setRecentSearchError(null);
      } else if (!recentSearchesRes.ok) {
        setRecentSearchError(recentSearchesRes.message || 'Could not load recent journey searches.');
      }
    } catch (error) {
      setNearbyError(error instanceof Error ? error.message : 'Nearby transit data could not be retrieved.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadTransitData();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadTransitData]);

  const handleOpenRouteDetails = async (route: RouteInfo) => {
    setSelectedRoute(route);
    setRouteStops([]);
    setRouteDepartures([]);
    setDepartureError(null);
    setLoadingStops(true);
    setLoadingDepartures(true);
    try {
      const [stopsResult, departuresResult] = await Promise.all([
        getRouteStops(route.id),
        getRouteDepartures(route.id),
      ]);
      setRouteStops(stopsResult.ok && stopsResult.data ? stopsResult.data.stops : []);
      if (departuresResult.ok && departuresResult.data) {
        setRouteDepartures(departuresResult.data.departures);
      } else {
        setDepartureError(departuresResult.message || 'Unable to load scheduled departures.');
      }
    } catch {
      setRouteStops([]);
      setDepartureError('Unable to load route details. Please try again.');
    } finally {
      setLoadingStops(false);
      setLoadingDepartures(false);
    }
  };

  const reopenRecentSearch = async (search: RecentJourneySearch) => {
    if (!search.from_stop || !search.to_stop) return;
    setPlannerError(null);
    try {
      const [fromResult, toResult] = await Promise.all([
        searchStops(search.from_stop.name),
        searchStops(search.to_stop.name),
      ]);
      if (!fromResult.ok || !fromResult.data || !toResult.ok || !toResult.data) {
        setPlannerError(
          (!fromResult.ok && fromResult.message) ||
            (!toResult.ok && toResult.message) ||
            'Could not reload the selected stops.',
        );
        return;
      }
      const from = fromResult.data.stops.find((stop) => stop.id === search.from_stop?.id);
      const to = toResult.data.stops.find((stop) => stop.id === search.to_stop?.id);
      if (!from || !to) {
        setPlannerError('One of these stops is no longer available. Search again to choose active stops.');
        return;
      }
      setFromStop(from);
      setFromStopQuery(from.name);
      setToStop(to);
      setToStopQuery(to.name);
      setJourneyOptions([]);
      setPlannerLoading(true);
      const result = await getJourneyOptions(from.id, to.id);
      if (!result.ok || !result.data) {
        setPlannerError(result.message || 'Could not find routes for these stops.');
        return;
      }
      setJourneyOptions(result.data.routes);
    } catch (error) {
      setPlannerError(error instanceof Error ? error.message : 'Network error reopening this search.');
    } finally {
      setPlannerLoading(false);
    }
  };

  const filteredRoutes = routes.filter((r) => {
    if ((showFavoritesOnly || activeSegment === 'saved') && !favoriteRouteIds.includes(r.id)) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.code.toLowerCase().includes(q) ||
      (r.company_name && r.company_name.toLowerCase().includes(q)) ||
      (r.origin_stop && r.origin_stop.toLowerCase().includes(q)) ||
      (r.destination_stop && r.destination_stop.toLowerCase().includes(q))
    );
  });

  const searchPlannerStops = async (direction: 'from' | 'to') => {
    const stopQuery = direction === 'from' ? fromStopQuery : toStopQuery;
    if (stopQuery.trim().length < 2) {
      setPlannerError('Enter at least two characters to search for a stop.');
      return;
    }
    setPlannerError(null);
    const result = await searchStops(stopQuery.trim());
    if (!result.ok || !result.data) {
      setPlannerError(result.message || 'Could not search stops.');
      return;
    }
    if (direction === 'from') setFromStopResults(result.data.stops);
    else setToStopResults(result.data.stops);
  };

  const planJourney = async () => {
    if (!fromStop || !toStop) {
      setPlannerError('Choose both a starting stop and a destination.');
      return;
    }
    setPlannerError(null);
    setPlannerLoading(true);
    try {
      const result = await getJourneyOptions(fromStop.id, toStop.id);
      if (!result.ok || !result.data) {
        setPlannerError(result.message || 'Could not find routes for these stops.');
        setJourneyOptions([]);
        return;
      }
      setJourneyOptions(result.data.routes);
      const saved = await saveRecentJourneySearch(fromStop.id, toStop.id);
      if (saved.ok) {
        const recent = await getRecentJourneySearches();
        if (recent.ok && recent.data) setRecentSearches(recent.data.searches);
      } else {
        setRecentSearchError(saved.message || 'Journey found, but could not save it to recent searches.');
      }
    } catch (error) {
      setPlannerError(error instanceof Error ? error.message : 'Network error planning this journey.');
    } finally {
      setPlannerLoading(false);
    }
  };

  const toggleRouteFavorite = async (routeId: number) => {
    const nextFavorite = !favoriteRouteIds.includes(routeId);
    const result = await setRouteFavorite(routeId, nextFavorite);
    if (!result.ok) {
      Alert.alert('Could not update favorite', result.message || 'Please try again.');
      return;
    }
    setFavoriteRouteIds((current) =>
      nextFavorite ? [...current, routeId] : current.filter((id) => id !== routeId),
    );
  };

  const toggleStopFavorite = async (stopId: number) => {
    const nextFavorite = !favoriteStopIds.includes(stopId);
    const result = await setStopFavorite(stopId, nextFavorite);
    if (!result.ok) {
      Alert.alert('Could not update favorite', result.message || 'Please try again.');
      return;
    }
    setFavoriteStopIds((current) =>
      nextFavorite ? [...current, stopId] : current.filter((id) => id !== stopId),
    );
    setFavoriteStops((current) => {
      if (!nextFavorite) return current.filter((stop) => stop.id !== stopId);
      if (current.some((stop) => stop.id === stopId)) return current;
      const stop = nearbyStops.find((item) => item.id === stopId);
      return stop
        ? [
            ...current,
            {
              id: stop.id,
              name: stop.name,
              code: stop.code,
              latitude: stop.latitude,
              longitude: stop.longitude,
            },
          ]
        : current;
    });
  };

  const renderRouteList = (items: RouteInfo[], savedMode = false) => (
    <View style={styles.groupedSurface}>
      {items.map((route, index) => {
        const isFavorite = favoriteRouteIds.includes(route.id);
        return (
          <View key={route.id} style={[styles.routeRow, index > 0 && styles.rowDivider]}>
            <Pressable
              onPress={() => void handleOpenRouteDetails(route)}
              style={styles.routeOpenButton}
              accessibilityRole="button"
              accessibilityLabel={`View ${route.name} route details`}
            >
              <View style={styles.routeCodeBadge}>
                <AppText style={styles.routeCodeText}>{route.code}</AppText>
              </View>
              <View style={styles.routeTitleGroup}>
                <AppText style={styles.routeName}>{route.name}</AppText>
                <AppText style={styles.routeCompany} numberOfLines={1}>
                  {route.origin_stop && route.destination_stop
                    ? `${route.origin_stop} → ${route.destination_stop}`
                    : route.company_name || 'Public Transit'}
                </AppText>
                {(route.company_name || route.distance_km || route.estimated_minutes) ? (
                  <AppText style={styles.routeMetaLine} numberOfLines={1}>
                    {[
                      route.company_name,
                      route.distance_km ? `${route.distance_km} km` : null,
                      route.estimated_minutes ? `${route.estimated_minutes} min` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
            <Pressable
              onPress={() => void toggleRouteFavorite(route.id)}
              accessibilityRole="button"
              accessibilityLabel={
                savedMode
                  ? `Remove ${route.name} from saved routes`
                  : `${isFavorite ? 'Remove' : 'Save'} ${route.name} favorite`
              }
              hitSlop={10}
              style={styles.favoriteButton}
            >
              <SymbolView
                name={{
                  ios: isFavorite ? 'star.fill' : 'star',
                  android: isFavorite ? 'star' : 'star_outline',
                  web: isFavorite ? 'star' : 'star_outline',
                }}
                size={18}
                tintColor={isFavorite ? theme.tokens.actionPrimary : theme.tokens.textMuted}
              />
            </Pressable>
          </View>
        );
      })}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />

      <AppScreenHeader
        title="Transit"
        subtitle="Routes, nearby stops & live schedules"
        showBack={false}
      />

      <View style={styles.controlsWrap}>
        <View style={styles.searchBarWrap}>
          <SymbolView
            name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
            size={16}
            tintColor={theme.tokens.textMuted}
          />
          <AppTextInput
            style={styles.searchInput}
            placeholder="Search routes, buses, or stops"
            placeholderTextColor={theme.tokens.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <SymbolView
                name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
                size={16}
                tintColor={theme.tokens.textMuted}
              />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.segmentBar}>
          <Pressable
            onPress={() => setActiveSegment('routes')}
            style={[styles.segmentBtn, activeSegment === 'routes' && styles.segmentBtnActive]}
          >
            <AppText style={[styles.segmentText, activeSegment === 'routes' && styles.segmentTextActive]}>
              Routes
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => setActiveSegment('nearby')}
            style={[styles.segmentBtn, activeSegment === 'nearby' && styles.segmentBtnActive]}
          >
            <AppText style={[styles.segmentText, activeSegment === 'nearby' && styles.segmentTextActive]}>
              Nearby
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => {
              setShowFavoritesOnly(false);
              setActiveSegment('saved');
            }}
            style={[styles.segmentBtn, activeSegment === 'saved' && styles.segmentBtnActive]}
          >
            <AppText style={[styles.segmentText, activeSegment === 'saved' && styles.segmentTextActive]}>
              Saved
            </AppText>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 96 }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTransitData(true)}
            tintColor={theme.tokens.actionPrimary}
          />
        }
      >
        <View style={styles.exploreQuickActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/passenger/tracking' as any)}
            style={styles.quickActionPrimary}
          >
            <SymbolView
              name={{ ios: 'location.north.line.fill', android: 'near_me', web: 'near_me' }}
              size={15}
              tintColor={theme.tokens.actionPrimaryText}
            />
            <AppText style={styles.quickActionPrimaryText}>Live Bus Map</AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/travel' as any)}
            style={styles.quickActionSecondary}
          >
            <SymbolView
              name={{ ios: 'clock.arrow.circlepath', android: 'history', web: 'history' }}
              size={15}
              tintColor={theme.tokens.textPrimary}
            />
            <AppText style={styles.quickActionSecondaryText}>Travel History</AppText>
          </Pressable>
        </View>

        {activeSegment === 'routes' && (
          <View style={styles.sectionContainer}>
            {(serviceNotices.length > 0 || serviceNoticesError) && (
              <View style={styles.groupedSurface}>
                <View style={styles.panelHeader}>
                  <AppText style={styles.panelTitle}>Service notices</AppText>
                </View>
                {serviceNoticesError ? (
                  <View style={styles.noticePad}>
                    <StatusBanner tone="warning" message={serviceNoticesError} />
                  </View>
                ) : null}
                {serviceNotices.map((notice, index) => (
                  <View
                    key={notice.id}
                    style={[styles.serviceNoticeItem, index > 0 && styles.rowDivider]}
                  >
                    <View style={styles.serviceNoticeTitleRow}>
                      <AppText style={styles.serviceNoticeTitle}>{notice.title}</AppText>
                      <StatusBadge
                        label={notice.severity}
                        tone={
                          notice.severity === 'closure' || notice.severity === 'disruption'
                            ? 'danger'
                            : notice.severity === 'delay'
                              ? 'warning'
                              : 'info'
                        }
                      />
                    </View>
                    <AppText style={styles.serviceNoticeText}>{notice.message}</AppText>
                    <AppText style={styles.serviceNoticeMeta}>
                      {notice.company?.name || 'Transport operator'}
                      {notice.route?.name ? ` · ${notice.route.name}` : ''}
                      {notice.stop?.name ? ` · ${notice.stop.name}` : ''}
                    </AppText>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.plannerPanel}>
              <AppText style={styles.panelTitle}>Plan a journey</AppText>

              <View style={styles.plannerSearchRow}>
                <AppTextInput
                  style={styles.plannerInput}
                  placeholder="Starting stop"
                  placeholderTextColor={theme.tokens.textMuted}
                  value={fromStopQuery}
                  onChangeText={(value) => {
                    setFromStopQuery(value);
                    setFromStop(null);
                    setFromStopResults([]);
                  }}
                  accessibilityLabel="Starting stop"
                  returnKeyType="search"
                  onSubmitEditing={() => void searchPlannerStops('from')}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Search starting stops"
                  onPress={() => void searchPlannerStops('from')}
                  style={styles.plannerSearchButton}
                >
                  <AppText style={styles.plannerSearchButtonText}>Search</AppText>
                </Pressable>
              </View>

              {fromStopResults.length > 0 ? (
                <View style={styles.stopSuggestionList}>
                  {fromStopResults.map((stop, idx) => (
                    <Pressable
                      key={stop.id}
                      onPress={() => {
                        setFromStop(stop);
                        setFromStopQuery(stop.name);
                        setFromStopResults([]);
                      }}
                      style={[styles.plannerStopOption, idx > 0 && styles.rowDivider]}
                    >
                      <AppText style={styles.plannerStopText}>{stop.name}</AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <View style={styles.plannerSearchRow}>
                <AppTextInput
                  style={styles.plannerInput}
                  placeholder="Destination stop"
                  placeholderTextColor={theme.tokens.textMuted}
                  value={toStopQuery}
                  onChangeText={(value) => {
                    setToStopQuery(value);
                    setToStop(null);
                    setToStopResults([]);
                  }}
                  accessibilityLabel="Destination stop"
                  returnKeyType="search"
                  onSubmitEditing={() => void searchPlannerStops('to')}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Search destination stops"
                  onPress={() => void searchPlannerStops('to')}
                  style={styles.plannerSearchButton}
                >
                  <AppText style={styles.plannerSearchButtonText}>Search</AppText>
                </Pressable>
              </View>

              {toStopResults.length > 0 ? (
                <View style={styles.stopSuggestionList}>
                  {toStopResults.map((stop, idx) => (
                    <Pressable
                      key={stop.id}
                      onPress={() => {
                        setToStop(stop);
                        setToStopQuery(stop.name);
                        setToStopResults([]);
                      }}
                      style={[styles.plannerStopOption, idx > 0 && styles.rowDivider]}
                    >
                      <AppText style={styles.plannerStopText}>{stop.name}</AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <PrimaryButton
                title="Find direct routes"
                onPress={() => void planJourney()}
                loading={plannerLoading}
              />

              {plannerError ? <StatusBanner tone="error" message={plannerError} /> : null}

              {recentSearches.length > 0 ? (
                <View style={styles.recentSearches}>
                  <AppText style={styles.recentSearchesHeading}>Recent searches</AppText>
                  <View style={styles.stopSuggestionList}>
                    {recentSearches.slice(0, 5).map((search, idx) => (
                      <Pressable
                        key={search.id}
                        accessibilityRole="button"
                        onPress={() => void reopenRecentSearch(search)}
                        style={[styles.recentSearchRow, idx > 0 && styles.rowDivider]}
                      >
                        <AppText style={styles.recentSearchText} numberOfLines={1}>
                          {search.from_stop?.name || 'Unavailable stop'} → {search.to_stop?.name || 'Unavailable stop'}
                        </AppText>
                        <AppText style={styles.recentSearchDate}>
                          {new Date(search.searched_at).toLocaleDateString()}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                  {recentSearchError ? <AppText style={styles.plannerHint}>{recentSearchError}</AppText> : null}
                </View>
              ) : recentSearchError ? (
                <AppText style={styles.plannerHint}>{recentSearchError}</AppText>
              ) : null}

              {journeyOptions.length > 0 ? (
                <View style={styles.stopSuggestionList}>
                  {journeyOptions.map((route, idx) => (
                    <Pressable
                      key={route.id}
                      onPress={() => handleOpenRouteDetails(route)}
                      style={[styles.journeyOption, idx > 0 && styles.rowDivider]}
                    >
                      <AppText style={styles.journeyOptionName}>{route.name} · {route.code}</AppText>
                      <AppText style={styles.journeyOptionMeta}>
                        {route.company_name || 'Public Transit'}
                        {route.estimated_minutes ? ` · ~${route.estimated_minutes} min` : ''}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {journeyOptions.length === 0 && fromStop && toStop && !plannerLoading && !plannerError ? (
                <AppText style={styles.plannerHint}>No direct route was found for the selected stops.</AppText>
              ) : null}
            </View>

            <View style={styles.routesHeaderRow}>
              <SectionHeader title="All routes" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showFavoritesOnly
                    ? 'Show all routes'
                    : `Show saved routes, ${favoriteRouteIds.length} saved`
                }
                onPress={() => setShowFavoritesOnly((current) => !current)}
                style={[styles.filterPill, showFavoritesOnly && styles.filterPillActive]}
              >
                <AppText style={[styles.filterPillText, showFavoritesOnly && styles.filterPillTextActive]}>
                  {showFavoritesOnly ? 'Showing saved' : `Saved (${favoriteRouteIds.length})`}
                </AppText>
              </Pressable>
            </View>

            {loading && !refreshing ? (
              <RouteListSkeleton count={3} />
            ) : filteredRoutes.length > 0 ? (
              renderRouteList(filteredRoutes)
            ) : (
              <EmptyState
                title="No matching routes"
                description="Try clearing your filter or searching with another stop or route name."
              />
            )}
          </View>
        )}

        {activeSegment === 'nearby' && (
          <View style={styles.sectionContainer}>
            {loading && !refreshing ? <RouteListSkeleton count={2} /> : null}
            {nearbyError ? <StatusBanner tone="warning" message={nearbyError} /> : null}

            {favoriteStops.length > 0 ? (
              <View style={styles.nearbyGroup}>
                <SectionHeader title="Saved stops" />
                <View style={styles.groupedSurface}>
                  {favoriteStops.map((stop, index) => (
                    <View key={stop.id} style={[styles.stopRow, index > 0 && styles.rowDivider]}>
                      <View style={styles.stopIconBox}>
                        <SymbolView
                          name={{ ios: 'star.fill', android: 'star', web: 'star' }}
                          size={16}
                          tintColor={theme.tokens.actionPrimary}
                        />
                      </View>
                      <View style={styles.stopInfo}>
                        <AppText style={styles.stopName}>{stop.name}</AppText>
                        <AppText style={styles.stopCode}>{stop.code || 'Transit Stop'}</AppText>
                      </View>
                      <Pressable
                        onPress={() => void toggleStopFavorite(stop.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${stop.name} from saved stops`}
                        hitSlop={8}
                      >
                        <SymbolView
                          name={{ ios: 'star.slash', android: 'star', web: 'star' }}
                          size={18}
                          tintColor={theme.tokens.textMuted}
                        />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {!nearbyLocationAvailable && !loading ? (
              <EmptyState
                icon={{ ios: 'location.slash', android: 'location_off', web: 'location_off' }}
                title="Location access needed"
                description="Enable device GPS permissions to see live buses and stops closest to your position."
              />
            ) : null}

            {filteredNearbyBuses.length > 0 ? (
              <View style={styles.nearbyGroup}>
                <SectionHeader
                  title={searchQuery.trim() ? 'Matching buses' : 'Nearby active buses'}
                />
                <View style={styles.groupedSurface}>
                  {filteredNearbyBuses.map((bus, idx) => {
                    const fresh = isBusLocationFresh(bus.last_seen_at, bus.status);
                    return (
                      <View key={bus.bus_id} style={[styles.busRow, idx > 0 && styles.rowDivider]}>
                        <View style={styles.busIconBox}>
                          <SymbolView
                            name={{ ios: 'bus.fill', android: 'directions_bus', web: 'directions_bus' }}
                            size={16}
                            tintColor={theme.tokens.actionPrimary}
                          />
                        </View>
                        <View style={styles.busInfo}>
                          <AppText style={styles.busNumber}>{bus.bus_number}</AppText>
                          <AppText style={styles.busRouteName}>{bus.route.name || 'Active Line'}</AppText>
                          <AppText style={styles.busCompany}>
                            {bus.company.name || 'Operator unavailable'}
                            {typeof bus.distance_km === 'number'
                              ? ` · ${bus.distance_km.toFixed(1)} km away`
                              : ''}
                          </AppText>
                        </View>
                        <StatusBadge
                          label={fresh ? 'Live' : 'Stale'}
                          tone={fresh ? 'success' : 'neutral'}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {nearbyStops.length > 0 ? (
              <View style={styles.nearbyGroup}>
                <SectionHeader title="Nearby bus stops" />
                <View style={styles.groupedSurface}>
                  {nearbyStops.map((stop, idx) => {
                    const isFav = favoriteStopIds.includes(stop.id);
                    return (
                      <View key={stop.id} style={[styles.stopRow, idx > 0 && styles.rowDivider]}>
                        <View style={styles.stopIconBox}>
                          <SymbolView
                            name={{ ios: 'mappin.circle.fill', android: 'place', web: 'place' }}
                            size={16}
                            tintColor={theme.tokens.textSecondary}
                          />
                        </View>
                        <View style={styles.stopInfo}>
                          <AppText style={styles.stopName}>{stop.name}</AppText>
                          <AppText style={styles.stopCode}>
                            {stop.code || 'Transit Stop'}
                            {typeof stop.distance_km === 'number'
                              ? ` · ${Math.round(stop.distance_km * 1000)}m`
                              : ''}
                          </AppText>
                        </View>
                        <Pressable
                          onPress={() => void toggleStopFavorite(stop.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`${isFav ? 'Remove' : 'Save'} ${stop.name} favorite`}
                          hitSlop={8}
                        >
                          <SymbolView
                            name={{
                              ios: isFav ? 'star.fill' : 'star',
                              android: isFav ? 'star' : 'star_outline',
                              web: isFav ? 'star' : 'star_outline',
                            }}
                            size={18}
                            tintColor={isFav ? theme.tokens.actionPrimary : theme.tokens.textMuted}
                          />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {nearbyLocationAvailable &&
            !nearbyError &&
            !loading &&
            nearbyBuses.length === 0 &&
            nearbyStops.length === 0 ? (
              <EmptyState
                title="Nothing nearby"
                description={
                  searchQuery.trim()
                    ? `No nearby buses match “${searchQuery.trim()}”.`
                    : 'No buses or stops were found within the nearby search area.'
                }
              />
            ) : null}

            {searchQuery.trim() &&
            nearbyLocationAvailable &&
            !nearbyError &&
            !loading &&
            filteredNearbyBuses.length === 0 &&
            (nearbyBuses.length > 0 || nearbyStops.length > 0) ? (
              <EmptyState
                title="No matching buses"
                description={`No nearby buses match “${searchQuery.trim()}”.`}
              />
            ) : null}
          </View>
        )}

        {activeSegment === 'saved' && (
          <View style={styles.sectionContainer}>
            {loading && !refreshing ? (
              <RouteListSkeleton count={3} />
            ) : filteredRoutes.length > 0 ? (
              renderRouteList(filteredRoutes, true)
            ) : (
              <EmptyState
                icon={{ ios: 'star', android: 'star_outline', web: 'star_outline' }}
                title="No saved routes"
                description="Save a route from the Routes tab to find it quickly here."
                actionLabel="Browse routes"
                onAction={() => setActiveSegment('routes')}
              />
            )}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={selectedRoute !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedRoute(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, Spacing.five) }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <AppText style={styles.modalRouteCode}>{selectedRoute?.code}</AppText>
                <AppText style={styles.modalRouteName}>{selectedRoute?.name}</AppText>
              </View>
              <Pressable onPress={() => setSelectedRoute(null)} hitSlop={8}>
                <SymbolView
                  name={{ ios: 'xmark', android: 'close', web: 'close' }}
                  size={20}
                  tintColor={theme.tokens.textSecondary}
                />
              </Pressable>
            </View>

            <AppText style={styles.stopsHeading}>Scheduled departures · next 24 hours</AppText>
            {loadingDepartures ? (
              <View style={styles.departureLoading}>
                <ActivityIndicator size="small" color={theme.tokens.actionPrimary} />
                <AppText style={styles.loadingText}>Checking published trip schedules...</AppText>
              </View>
            ) : departureError ? (
              <View style={styles.departureBannerWrap}>
                <StatusBanner tone="error" message={departureError} />
              </View>
            ) : routeDepartures.length > 0 ? (
              <View style={styles.departureList}>
                {routeDepartures.slice(0, 5).map((departure, idx) => (
                  <View
                    key={departure.trip_id}
                    style={[styles.departureRow, idx > 0 && styles.rowDivider]}
                  >
                    <AppText style={styles.departureTime}>
                      {new Date(departure.scheduled_departure).toLocaleString()}
                    </AppText>
                    <AppText style={styles.departureMeta}>
                      {departure.company_name || 'Transport operator'}
                      {departure.bus_number ? ` · Bus ${departure.bus_number}` : ''}
                    </AppText>
                  </View>
                ))}
              </View>
            ) : (
              <AppText style={styles.departureEmpty}>
                No scheduled departures are published for this route in the next 24 hours.
              </AppText>
            )}

            <AppText style={styles.stopsHeading}>Stops along this route</AppText>

            {loadingStops ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={theme.tokens.actionPrimary} />
                <AppText style={styles.loadingText}>Fetching route stops...</AppText>
              </View>
            ) : routeStops.length > 0 ? (
              <ScrollView style={styles.stopsList} showsVerticalScrollIndicator={false}>
                {routeStops.map((stop, index) => {
                  const isFirst = index === 0;
                  const isLast = index === routeStops.length - 1;

                  return (
                    <View key={stop.id} style={styles.stopTimelineItem}>
                      <View style={styles.timelineLeft}>
                        <View
                          style={[
                            styles.timelineDot,
                            isFirst && styles.dotStart,
                            isLast && styles.dotEnd,
                          ]}
                        />
                        {!isLast && <View style={styles.timelineLine} />}
                      </View>
                      <View style={styles.timelineContent}>
                        <AppText style={styles.timelineStopName}>{stop.name}</AppText>
                        <AppText style={styles.timelineSequence}>Stop #{stop.sequence}</AppText>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            ) : (
              <AppText style={styles.departureEmpty}>No stops registered for this route.</AppText>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useTheme>) {
  const { tokens } = theme;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: tokens.background,
    },
    controlsWrap: {
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
      paddingBottom: Spacing.two,
      gap: Spacing.two + 2,
      backgroundColor: tokens.background,
    },
    searchBarWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.medium,
      paddingHorizontal: Spacing.three,
      height: 44,
      gap: Spacing.two,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      fontFamily: FontFamilies.regular,
      color: tokens.textPrimary,
    },
    segmentBar: {
      flexDirection: 'row',
      backgroundColor: tokens.surfaceSecondary,
      borderRadius: Radius.medium,
      padding: 3,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 7,
      alignItems: 'center',
      borderRadius: Radius.small,
    },
    segmentBtnActive: {
      backgroundColor: tokens.surfacePrimary,
    },
    segmentText: {
      fontSize: 13,
      fontFamily: FontFamilies.medium,
      color: tokens.textSecondary,
    },
    segmentTextActive: {
      color: tokens.textPrimary,
      fontFamily: FontFamilies.semiBold,
    },
    scrollContent: {
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.two,
      gap: Spacing.four,
    },
    exploreQuickActions: {
      flexDirection: 'row',
      gap: Spacing.two + 2,
    },
    quickActionPrimary: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.actionPrimary,
      borderRadius: Radius.medium,
      minHeight: 44,
      paddingHorizontal: Spacing.three,
      gap: Spacing.two,
    },
    quickActionPrimaryText: {
      color: tokens.actionPrimaryText,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    quickActionSecondary: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.surfacePrimary,
      borderColor: tokens.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: Radius.medium,
      minHeight: 44,
      paddingHorizontal: Spacing.three,
      gap: Spacing.two,
    },
    quickActionSecondaryText: {
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    sectionContainer: {
      gap: Spacing.four,
    },
    groupedSurface: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      overflow: 'hidden',
    },
    panelHeader: {
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
      paddingBottom: Spacing.one,
    },
    panelTitle: {
      color: tokens.textPrimary,
      fontSize: 15,
      fontFamily: FontFamilies.bold,
    },
    noticePad: {
      paddingHorizontal: Spacing.four,
      paddingBottom: Spacing.three,
    },
    serviceNoticeItem: {
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: 4,
    },
    serviceNoticeTitleRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: Spacing.two,
    },
    serviceNoticeTitle: {
      flex: 1,
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    serviceNoticeText: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      lineHeight: 18,
    },
    serviceNoticeMeta: {
      color: tokens.textMuted,
      fontSize: 11,
      fontFamily: FontFamilies.regular,
    },
    plannerPanel: {
      backgroundColor: tokens.surfacePrimary,
      borderRadius: Radius.large,
      padding: Spacing.four,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      gap: Spacing.three,
    },
    plannerSearchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    plannerInput: {
      flex: 1,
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
    plannerSearchButton: {
      paddingHorizontal: Spacing.three,
      minHeight: 44,
      justifyContent: 'center',
      borderRadius: Radius.medium,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
    },
    plannerSearchButtonText: {
      color: tokens.textPrimary,
      fontFamily: FontFamilies.semiBold,
      fontSize: 13,
    },
    stopSuggestionList: {
      borderRadius: Radius.medium,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
      overflow: 'hidden',
    },
    plannerStopOption: {
      paddingVertical: Spacing.two + 2,
      paddingHorizontal: Spacing.three,
    },
    plannerStopText: {
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.medium,
    },
    plannerHint: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
    },
    recentSearches: {
      gap: Spacing.two,
    },
    recentSearchesHeading: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.semiBold,
    },
    recentSearchRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: Spacing.two,
      paddingVertical: Spacing.two + 2,
      paddingHorizontal: Spacing.three,
    },
    recentSearchText: {
      flex: 1,
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.medium,
    },
    recentSearchDate: {
      color: tokens.textMuted,
      fontSize: 11,
      fontFamily: FontFamilies.regular,
    },
    journeyOption: {
      padding: Spacing.three,
      gap: 2,
    },
    journeyOptionName: {
      color: tokens.textPrimary,
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
    },
    journeyOptionMeta: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
    },
    routesHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    filterPill: {
      paddingHorizontal: Spacing.three,
      paddingVertical: 6,
      borderRadius: Radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      backgroundColor: tokens.surfacePrimary,
    },
    filterPillActive: {
      backgroundColor: tokens.brandTint,
      borderColor: tokens.actionPrimary,
    },
    filterPillText: {
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.semiBold,
    },
    filterPillTextActive: {
      color: tokens.actionPrimary,
    },
    routeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: Spacing.three,
    },
    routeOpenButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.three,
    },
    favoriteButton: {
      padding: 4,
    },
    routeCodeBadge: {
      backgroundColor: tokens.brandTint,
      paddingHorizontal: Spacing.two,
      paddingVertical: 4,
      borderRadius: Radius.xs,
      minWidth: 44,
      alignItems: 'center',
    },
    routeCodeText: {
      fontSize: 12,
      fontFamily: FontFamilies.bold,
      color: tokens.actionPrimary,
    },
    routeTitleGroup: {
      flex: 1,
      gap: 2,
    },
    routeName: {
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
    },
    routeCompany: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
    },
    routeMetaLine: {
      fontSize: 11,
      fontFamily: FontFamilies.regular,
      color: tokens.textMuted,
    },
    nearbyGroup: {
      gap: Spacing.two,
    },
    busRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: Spacing.three,
    },
    stopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      gap: Spacing.three,
    },
    rowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tokens.border,
    },
    busIconBox: {
      width: 36,
      height: 36,
      borderRadius: Radius.medium,
      backgroundColor: tokens.brandTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    busInfo: {
      flex: 1,
      gap: 1,
    },
    busNumber: {
      fontSize: 14,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    busRouteName: {
      fontSize: 12,
      fontFamily: FontFamilies.medium,
      color: tokens.textSecondary,
    },
    busCompany: {
      fontSize: 11,
      fontFamily: FontFamilies.regular,
      color: tokens.textMuted,
    },
    stopIconBox: {
      width: 36,
      height: 36,
      borderRadius: Radius.medium,
      backgroundColor: tokens.surfaceSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stopInfo: {
      flex: 1,
      gap: 1,
    },
    stopName: {
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
    },
    stopCode: {
      fontSize: 12,
      fontFamily: FontFamilies.regular,
      color: tokens.textMuted,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: tokens.surfacePrimary,
      borderTopLeftRadius: Radius.sheet,
      borderTopRightRadius: Radius.sheet,
      paddingHorizontal: Spacing.four,
      paddingTop: Spacing.three,
      maxHeight: '82%',
    },
    modalHandle: {
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: tokens.border,
      marginBottom: Spacing.three,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: Spacing.three,
      gap: Spacing.three,
    },
    modalTitleWrap: {
      flex: 1,
      gap: 2,
    },
    modalRouteCode: {
      fontSize: 12,
      fontFamily: FontFamilies.bold,
      color: tokens.actionPrimary,
    },
    modalRouteName: {
      fontSize: 18,
      fontFamily: FontFamilies.bold,
      color: tokens.textPrimary,
    },
    stopsHeading: {
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textSecondary,
      marginBottom: Spacing.two,
    },
    departureLoading: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
      paddingVertical: Spacing.two,
      marginBottom: Spacing.two,
    },
    departureBannerWrap: {
      marginBottom: Spacing.three,
    },
    loadingBox: {
      padding: Spacing.five,
      alignItems: 'center',
      gap: Spacing.two,
    },
    loadingText: {
      fontSize: 13,
      fontFamily: FontFamilies.regular,
      color: tokens.textSecondary,
    },
    departureList: {
      borderRadius: Radius.medium,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceSecondary,
      marginBottom: Spacing.four,
      overflow: 'hidden',
    },
    departureRow: {
      paddingVertical: Spacing.two + 2,
      paddingHorizontal: Spacing.three,
    },
    departureTime: {
      color: tokens.textPrimary,
      fontSize: 13,
      fontFamily: FontFamilies.semiBold,
    },
    departureMeta: {
      marginTop: 2,
      color: tokens.textSecondary,
      fontSize: 11,
      fontFamily: FontFamilies.regular,
    },
    departureEmpty: {
      marginBottom: Spacing.four,
      color: tokens.textSecondary,
      fontSize: 12,
      fontFamily: FontFamilies.regular,
    },
    stopsList: {
      marginTop: Spacing.one,
    },
    stopTimelineItem: {
      flexDirection: 'row',
      minHeight: 46,
    },
    timelineLeft: {
      width: 24,
      alignItems: 'center',
    },
    timelineDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: tokens.textMuted,
      marginTop: 5,
    },
    dotStart: {
      backgroundColor: tokens.actionPrimary,
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    dotEnd: {
      backgroundColor: tokens.textPrimary,
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    timelineLine: {
      width: 1.5,
      flex: 1,
      backgroundColor: tokens.border,
      marginVertical: 2,
    },
    timelineContent: {
      flex: 1,
      paddingLeft: Spacing.two,
      paddingBottom: Spacing.three,
    },
    timelineStopName: {
      fontSize: 14,
      fontFamily: FontFamilies.semiBold,
      color: tokens.textPrimary,
    },
    timelineSequence: {
      fontSize: 11,
      fontFamily: FontFamilies.regular,
      color: tokens.textMuted,
      marginTop: 1,
    },
  });
}
