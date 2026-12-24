import { Image } from 'expo-image';
import { imageSource } from '@/lib/image-source';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { toAppError } from '@/lib/errors';
import { pickPhoto } from '@/lib/photo-picker';
import { colors, radius, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { AppText, Notice, TextAction } from './ui';
import { Text } from './text';

/**
 * A product photo card with its actions underneath: Choose photo · Take photo · Remove.
 * Shows `placeholder` (the neutral stand-in) when there is no photo yet.
 */
export function PhotoField({
  uri,
  onChange,
  busy = false,
  busyLabel = 'Uploading photo',
  placeholder,
  error,
  removable = true,
  height = 220,
  overlay,
  framed = false,
}: {
  /** Shows the photo on a small white card, like a packshot on the tile. */
  framed?: boolean;
  /** Height of the picture card. */
  height?: number;
  /** Drawn over the picture's corner, e.g. a back button on the product page. */
  overlay?: ReactNode;
  uri: string | null;
  /** False when the picture shown isn't the person's own (a catalogue image): no Remove. */
  removable?: boolean;
  /** A prepared JPEG's local URI, or null to remove the photo. */
  onChange: (uri: string | null) => void;
  busy?: boolean;
  busyLabel?: string;
  placeholder?: ReactNode;
  error?: string | null;
}) {
  const [pickError, setPickError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const working = busy || preparing;

  const choose = async (source: 'library' | 'camera') => {
    setPickError(null);
    setPreparing(true);
    try {
      const photo = await pickPhoto(source);
      if (photo) onChange(photo.uri);
    } catch (e) {
      setPickError(toAppError(e).message);
    } finally {
      setPreparing(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.frame, { height }]}>
        <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={uri ? 'Photo' : 'No photo yet'} />
        {uri && framed ? (
          <View style={[styles.card, { height: height - 44 }]}>
            <Image source={imageSource(uri)} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
          </View>
        ) : uri ? (
          <Image source={imageSource(uri)} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
        ) : (
          (placeholder ?? <AppText variant="small">No photo yet</AppText>)
        )}
        {working ? (
          <View style={styles.busy} accessible accessibilityLabel={preparing ? 'Preparing photo' : busyLabel}>
            <ActivityIndicator color={colors.ink} />
            <AppText variant="small" style={styles.busyText}>
              {preparing ? 'Preparing photo' : busyLabel}
            </AppText>
          </View>
        ) : null}
        {overlay}
      </View>
      <View style={styles.actions}>
        <TextAction
          label={uri && removable ? 'Change photo' : 'Choose photo'}
          onPress={() => void choose('library')}
          disabled={working}
        />
        {process.env.EXPO_OS !== 'web' ? (
          <TextAction label="Take photo" onPress={() => void choose('camera')} disabled={working} />
        ) : null}
        {uri && removable ? <TextAction label="Remove" tone="danger" onPress={() => onChange(null)} disabled={working} /> : null}
      </View>
      {pickError || error ? <Notice>{pickError ?? error}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  frame: {
    borderRadius: radius.xl,
    backgroundColor: colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
  },
  busyText: { color: colors.ink },
  card: { aspectRatio: 0.7, borderRadius: radius.lg, backgroundColor: colors.ground, overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, paddingHorizontal: space.xs },
});

/**
 * A small photo tile with a camera button on its corner (D55): Choose photo · Take photo ·
 * Remove open from the button instead of sitting as links under a big card.
 */
export function PhotoThumb({
  uri,
  onChange,
  busy = false,
  placeholder,
  width = 104,
  height = 136,
  onFindOnline,
  display,
}: {
  uri: string | null;
  onChange: (uri: string | null) => void;
  busy?: boolean;
  placeholder?: ReactNode;
  width?: number;
  height?: number;
  /** Offers "Find online" in the menu too (D86). */
  onFindOnline?: () => void;
  /** Drawn in place of the photo, e.g. how a found photo will stand on the shelf (D90). */
  display?: ReactNode;
}) {
  const [pickError, setPickError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const working = busy || preparing;

  const choose = async (source: 'library' | 'camera') => {
    setPickError(null);
    setPreparing(true);
    try {
      const photo = await pickPhoto(source);
      if (photo) onChange(photo.uri);
    } catch (e) {
      setPickError(toAppError(e).message);
    } finally {
      setPreparing(false);
    }
  };
  const menu = () => {
    // The web has no action sheet: go straight to choosing a file.
    if (process.env.EXPO_OS === 'web') return void choose('library');
    Alert.alert(uri ? 'Your photo' : 'Add a photo', undefined, [
      { text: uri ? 'Choose another' : 'Choose photo', onPress: () => void choose('library') },
      { text: 'Take photo', onPress: () => void choose('camera') },
      ...(onFindOnline ? [{ text: 'Find online', onPress: onFindOnline }] : []),
      ...(uri ? [{ text: 'Remove', style: 'destructive' as const, onPress: () => onChange(null) }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  return (
    <View style={[thumb.wrap, { width }]}>
      <Pressable
        onPress={menu}
        disabled={working}
        accessibilityRole="button"
        accessibilityLabel={uri ? 'Photo. Change or remove it' : 'Add a photo'}
        style={[thumb.tile, { width, height }]}
      >
        {uri && display ? display : uri ? <Image source={imageSource(uri)} style={thumb.image} contentFit="contain" transition={150} /> : placeholder}
        {working ? (
          <View style={thumb.busy}>
            <ActivityIndicator color={colors.ink} />
          </View>
        ) : null}
      </Pressable>
      <Pressable onPress={menu} disabled={working} accessible={false} hitSlop={6} style={[thumb.camera, { top: height - 30 }]}>
        <Icon name="camera" size={18} />
      </Pressable>
      {/* The web's button only chooses a file, so removing needs its own. */}
      {process.env.EXPO_OS === 'web' && uri && !working ? <TextAction label="Remove" onPress={() => onChange(null)} /> : null}
      {pickError ? <Text style={thumb.error}>{pickError}</Text> : null}
    </View>
  );
}

const thumb = StyleSheet.create({
  // flex: 0 collapses it to nothing on web (flex-basis 0); it keeps its width beside the fields.
  wrap: { flexGrow: 0, flexShrink: 0 },
  tile: {
    borderRadius: radius.xl,
    backgroundColor: colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { position: 'absolute', top: space.sm, bottom: space.sm, left: space.sm, right: space.sm },
  busy: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.78)' },
  camera: {
    position: 'absolute',
    right: -6,
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.ground,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
  },
  error: { ...text.caption, color: colors.danger, marginTop: space.sm },
});

