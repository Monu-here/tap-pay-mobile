import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/typography/app-text';
import type { PublicStop } from '@/features/transit/services/transitApi';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  origin: PublicStop | null;
  destination: PublicStop | null;
  originResultCount: number;
  destinationResultCount: number;
  selectionTarget: 'origin' | 'destination';
  onSelectionTargetChange: (target: 'origin' | 'destination') => void;
};

export function RouteStopMapControls({
  origin,
  destination,
  originResultCount,
  destinationResultCount,
  selectionTarget,
  onSelectionTargetChange,
}: Props) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <AppText style={[styles.title, { color: theme.tokens.textPrimary }]}>
          Route stop map
        </AppText>
        <AppText style={[styles.subtitle, { color: theme.tokens.textSecondary }]}>
          Find origin and destination stops to show both on this map.
        </AppText>
      </View>

      <View style={styles.selectionRow}>
        <View
          style={[
            styles.stopSummary,
            {
              backgroundColor: theme.tokens.surfaceSecondary,
              borderColor: theme.tokens.border,
            },
          ]}
        >
          <AppText style={[styles.summaryLabel, { color: theme.tokens.textMuted }]}>ORIGIN</AppText>
          <AppText
            numberOfLines={1}
            style={[styles.summaryValue, { color: theme.tokens.textPrimary }]}
          >
            {origin?.name ?? (originResultCount > 0 ? `${originResultCount} found` : 'Not found yet')}
          </AppText>
        </View>
        <View
          style={[
            styles.stopSummary,
            {
              backgroundColor: theme.tokens.surfaceSecondary,
              borderColor: theme.tokens.border,
            },
          ]}
        >
          <AppText style={[styles.summaryLabel, { color: theme.tokens.textMuted }]}>DESTINATION</AppText>
          <AppText
            numberOfLines={1}
            style={[styles.summaryValue, { color: theme.tokens.textPrimary }]}
          >
            {destination?.name ?? (destinationResultCount > 0 ? `${destinationResultCount} found` : 'Not found yet')}
          </AppText>
        </View>
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.tokens.actionPrimary }]} />
          <AppText style={[styles.legendText, { color: theme.tokens.textSecondary }]}>
            Origin {originResultCount > 0 ? `(${originResultCount})` : ''}
          </AppText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.tokens.info }]} />
          <AppText style={[styles.legendText, { color: theme.tokens.textSecondary }]}>
            Destination {destinationResultCount > 0 ? `(${destinationResultCount})` : ''}
          </AppText>
        </View>
      </View>

      <AppText style={[styles.selectLabel, { color: theme.tokens.textSecondary }]}>
        To add a new stop by pin, use:
      </AppText>
      <View
        style={[
          styles.targetRow,
          { backgroundColor: theme.tokens.surfaceSecondary, borderColor: theme.tokens.border },
        ]}
      >
        {(['origin', 'destination'] as const).map((target) => {
          const selected = selectionTarget === target;
          return (
            <Pressable
              key={target}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onSelectionTargetChange(target)}
              style={[
                styles.targetButton,
                {
                  backgroundColor: selected ? theme.tokens.surfacePrimary : 'transparent',
                  borderColor: selected ? theme.tokens.actionPrimary : 'transparent',
                },
              ]}
            >
              <AppText
                style={{
                  color: selected ? theme.tokens.actionPrimary : theme.tokens.textSecondary,
                  fontSize: 13,
                  fontWeight: selected ? '700' : '600',
                }}
              >
                {target === 'origin' ? 'Origin' : 'Destination'}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  header: {
    gap: 3,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
  },
  selectionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
  },
  stopSummary: {
    minWidth: 0,
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  summaryLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  summaryValue: {
    marginTop: 3,
    fontSize: 12,
    fontWeight: '600',
  },
  selectLabel: {
    marginBottom: -8,
    fontSize: 11,
    fontWeight: '600',
  },
  targetRow: {
    flexDirection: 'row',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 4,
  },
  targetButton: {
    minHeight: 40,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 7,
  },
});
