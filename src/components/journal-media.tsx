import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { clock, photoBox, placeIn, stillOf, type Box, type JournalPhoto, type JournalPin, type Used } from '@/domain/journal';
import { imageSource } from '@/lib/image-source';
import { showToast } from '@/lib/toast';
import { colors, fonts, space, text, touchTarget } from '@/theme/tokens';
import { Icon } from './icons';
import { openItem } from './ProductRow';
import { Text, TEXT_GROWS_LITTLE } from './text';
import { UsedPicture } from './used-ledge';

type Frame = { width: number; height: number };

/** The photo, or a video's still, filling the frame from its top. */
export function Still({ item, frame, label }: { item: JournalPhoto; frame: Frame; label: string }) {
  const uri = stillOf(item);
  const box = photoBox(item, frame);
  return (
    <View style={[StyleSheet.absoluteFill, styles.clip]} accessible accessibilityRole="image" accessibilityLabel={label} pointerEvents="none">
      {uri ? <Image source={imageSource(uri)} style={box ? [styles.at, box] : StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" transition={150} /> : null}
    </View>
  );
}

/** How long a video is, or how many there are: white on dark, over a picture. */
export function PlayBadge({ ms }: { ms: number }) {
  return (
    <View style={styles.length}>
      <Icon name="play" size={12} color={colors.ground} />
      <Text maxFontSizeMultiplier={1} style={styles.lengthText}>{clock(ms)}</Text>
    </View>
  );
}

/** Over a thumbnail of a video. */
export function PlayMark() {
  return (
    <View style={styles.mark} pointerEvents="none">
      <Icon name="play" size={16} color={colors.ground} />
    </View>
  );
}

/** A video in its entry: its still with Play, then the video itself. Any tap on it stops it. */
export function EntryVideo({ item, frame, active, label }: { item: JournalPhoto; frame: Frame; active: boolean; label: string }) {
  const [playing, setPlaying] = useState(false);
  // Swiped away: it starts again from its picture.
  if (playing && !active) setPlaying(false);
  const stop = useCallback(() => setPlaying(false), []);
  useFocusEffect(useCallback(() => stop, [stop]));
  const box = photoBox(item, frame) ?? { left: 0, top: 0, ...frame };
  const length = clock(item.durationMs ?? 0);
  return (
    <>
      <Still item={item} frame={frame} label={`${label}, ${length}`} />
      {playing && item.url ? (
        <Playing uri={item.url} box={box} onStop={stop} />
      ) : (
        <View style={styles.middle} pointerEvents="box-none">
          <Pressable
            onPress={() => (item.url ? setPlaying(true) : showToast('That video didn’t load. Try again when you’re connected.'))}
            accessibilityRole="button"
            accessibilityLabel={`Play the video, ${length}`}
            style={({ pressed }) => [styles.play, pressed && styles.pressed]}
          >
            <Icon name="play" size={30} color={colors.ground} />
          </Pressable>
          <PlayBadge ms={item.durationMs ?? 0} />
        </View>
      )}
    </>
  );
}

function Playing({ uri, box, onStop }: { uri: string; box: Box; onStop: () => void }) {
  const player = useVideoPlayer(uri, (p) => {
    p.timeUpdateEventInterval = 0.2;
  });
  // Not above: in a browser there's nothing to play until the view is there.
  useEffect(() => player.play(), [player]);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  useEventListener(player, 'playToEnd', onStop);
  useEventListener(player, 'timeUpdate', ({ currentTime }) => setDone(player.duration ? Math.min(1, currentTime / player.duration) : 0));
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status !== 'error') return;
    onStop();
    showToast('That video didn’t play. Try again.');
  });
  return (
    <View style={[StyleSheet.absoluteFill, styles.clip]}>
      {/* The still stays under it until the first frame is there. */}
      <VideoView player={player} nativeControls={false} playsInline contentFit="cover" onFirstFrameRender={() => setShown(true)} style={[styles.at, box, !shown && styles.hidden]} />
      {shown ? null : (
        <View style={styles.middle}>
          <ActivityIndicator color={colors.ground} size="large" />
        </View>
      )}
      <Pressable onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop the video" style={StyleSheet.absoluteFill} />
      <View style={[styles.progress, { width: `${done * 100}%` }]} pointerEvents="none" />
    </View>
  );
}

/** The dot of a pin; the one being put is larger. */
export function PinDot({ large = false }: { large?: boolean }) {
  return (
    <View style={[styles.dot, large && styles.dotLarge]}>
      <View style={[styles.dotInside, large && styles.dotInsideLarge]} />
    </View>
  );
}

/** The pins of a photo that are in the frame. A tap picks one. */
export function Pins({ photo, frame, used, chosen, onChoose }: { photo: JournalPhoto; frame: Frame; used: readonly Used[]; chosen: string | null; onChoose: (productId: string | null) => void }) {
  const box = photoBox(photo, frame);
  if (!box) return null;
  return seen(photo.pins, box, frame).flatMap(({ pin, at }) => {
    const product = used.find((u) => u.key === pin.productId);
    if (!product) return [];
    const on = chosen === pin.productId;
    return (
      <Pressable
        key={pin.productId}
        onPress={() => onChoose(on ? null : pin.productId)}
        accessibilityRole="button"
        accessibilityLabel={`${product.name}, pinned`}
        accessibilityState={{ selected: on }}
        style={[styles.pin, { left: at.x - touchTarget / 2, top: at.y - touchTarget / 2 }]}
      >
        <PinDot />
      </Pressable>
    );
  });
}
const seen = (pins: readonly JournalPin[], box: Box, frame: Frame) =>
  pins.map((pin) => ({ pin, at: placeIn(box, pin) })).filter(({ at }) => at.x >= 0 && at.x <= frame.width && at.y <= frame.height);

/** The name of a tapped pin, by it: opens the product. */
export function PinName({ photo, frame, product }: { photo: JournalPhoto; frame: Frame; product: Used }) {
  const [width, setWidth] = useState(0);
  const box = photoBox(photo, frame);
  const pin = photo.pins.find((p) => p.productId === product.key);
  if (!box || !pin) return null;
  const at = placeIn(box, pin);
  const id = product.libraryItemId;
  const left = Math.max(space.lg, Math.min(frame.width - space.lg - width, at.x - width / 2));
  // Near the bottom are the small photos: above it there.
  const top = at.y > frame.height - 130 ? at.y - 20 - touchTarget : at.y + 20;
  return (
    <Pressable
      disabled={!id}
      onPress={() => id && openItem(id)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole={id ? 'button' : 'text'}
      accessibilityLabel={id ? `Open ${product.name}` : product.name}
      style={({ pressed }) => [styles.name, { left, top, maxWidth: frame.width - 2 * space.lg, opacity: !width ? 0 : pressed ? 0.7 : 1 }]}
    >
      <UsedPicture product={product} width={20} height={34} />
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} numberOfLines={1} style={styles.nameText}>{product.name}</Text>
      {id ? <Icon name="chevronRight" size={16} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  at: { position: 'absolute' },
  hidden: { opacity: 0 },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  play: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(17, 17, 17, 0.6)', alignItems: 'center', justifyContent: 'center' },
  length: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: space.sm, borderRadius: 11, backgroundColor: 'rgba(17, 17, 17, 0.72)' },
  lengthText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.ground },
  mark: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17, 17, 17, 0.3)', alignItems: 'center', justifyContent: 'center' },
  progress: { position: 'absolute', left: 0, bottom: 0, height: 4, backgroundColor: colors.ground },
  pin: { position: 'absolute', width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ground, alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 6px rgba(0, 0, 0, 0.4)' },
  dotLarge: { width: 30, height: 30, borderRadius: 15 },
  dotInside: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.ink },
  dotInsideLarge: { width: 14, height: 14, borderRadius: 7 },
  name: {
    position: 'absolute',
    height: touchTarget,
    borderRadius: touchTarget / 2,
    paddingHorizontal: space.md,
    backgroundColor: colors.ground,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.25)',
  },
  nameText: { ...text.strongSm, color: colors.ink, flexShrink: 1 },
  pressed: { opacity: 0.7 },
});
