import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AppText } from '@/components/typography/app-text';
import { IconSizes, Radius, Spacing } from '@/constants/theme';
import { FontFamilies } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import type { DocumentImage } from '../types';

export type DocumentUploadProps = {
  label: string;
  hint?: string;
  value: DocumentImage | null;
  onChange: (image: DocumentImage | null) => void;
  required?: boolean;
};

export function DocumentUpload({
  label,
  hint,
  value,
  onChange,
  required,
}: DocumentUploadProps) {
  const theme = useTheme();
  const [permissionStatus, setPermissionStatus] = useState<'undetermined' | 'granted' | 'denied'>(
    'undetermined',
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (mounted) setPermissionStatus(status);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const openPicker = async () => {
    if (permissionStatus === 'denied') {
      Alert.alert(
        'Permission denied',
        'Enable gallery access in your device settings to upload a document photo.',
      );
      return;
    }

    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
        exif: false,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to pick an image.';
      Alert.alert('Unable to pick image', message);
      return;
    }

    if (result.canceled) return;

    const asset = result.assets?.[0];
    if (!asset?.uri) {
      Alert.alert('Unable to pick image', 'No image was selected.');
      return;
    }

    onChange({
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      fileName: asset.fileName ?? undefined,
      mimeType: asset.mimeType ?? undefined,
    });
  };

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppText style={[styles.fieldLabel, { color: theme.text }]}>{label}</AppText>
        {required ? <AppText style={[styles.requiredMark, { color: theme.error }]}>*</AppText> : null}
      </View>
      {hint ? <AppText style={[styles.hint, { color: theme.textSecondary }]}>{hint}</AppText> : null}

      {value ? (
        <View style={styles.previewContainer}>
          <Image
            source={{ uri: value.uri }}
            style={[styles.preview, { backgroundColor: theme.surfaceSecondary }]}
          />
          <View style={styles.previewActions}>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              style={[styles.actionButton, { backgroundColor: theme.surfaceSecondary }]}
              onPress={openPicker}
            >
              <AppText style={[styles.actionText, { color: theme.actionPrimary }]}>Replace</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              style={[styles.actionButton, { backgroundColor: theme.dangerSoft }]}
              onPress={() => onChange(null)}
            >
              <AppText style={[styles.actionText, { color: theme.danger }]}>Remove</AppText>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={openPicker}
          style={[
            styles.placeholder,
            {
              backgroundColor: theme.surfacePrimary,
              borderColor: theme.border,
            },
          ]}
        >
          <SymbolView
            name={{ ios: 'photo', android: 'photo', web: 'photo' }}
            size={IconSizes.large}
            tintColor={theme.actionPrimary}
          />
          <AppText style={[styles.placeholderText, { color: theme.actionPrimary }]}>
            Add photo
          </AppText>
          <AppText style={[styles.placeholderHint, { color: theme.textMuted }]}>
            Select from gallery
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
  },
  fieldLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  requiredMark: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  hint: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    lineHeight: 17,
  },
  placeholder: {
    height: 112,
    borderRadius: Radius.medium,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  placeholderText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 14,
  },
  placeholderHint: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  previewContainer: {
    gap: Spacing.two,
  },
  preview: {
    width: '100%',
    height: 160,
    borderRadius: Radius.medium,
  },
  previewActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.small,
    alignItems: 'center',
  },
  actionText: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 13,
  },
});
