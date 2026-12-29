import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking } from 'react-native';

import { MAX_VIDEO_BYTES, type NewPhoto, type VideoType } from '@/data/journal';
import { videoTooLong } from '@/domain/journal';
import { videoStill } from './video-still';

/** Long edge of a stored photo: plenty for a shelf card, and keeps uploads well under 5 MB. */
const MAX_EDGE = 1600;

export type PickedPhoto = { uri: string; width: number; height: number };

export class CameraPermissionError extends Error {
  constructor() {
    super('camera_permission');
  }
}

/**
 * Opens the photo library (or camera) and returns a JPEG resized to at most 1600 px on its
 * long edge, or null if the person cancelled. Converting here means HEIC and large
 * originals never reach storage, so the 5 MB cap is a safety net rather than a hurdle.
 * `unasked`: the camera opens by itself, so a refusal from before is left alone.
 */
export async function pickPhoto(source: 'library' | 'camera', { unasked = false } = {}): Promise<PickedPhoto | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    // Refused earlier: the system won't ask again, so offer the way to turn it on.
    const before = await ImagePicker.getCameraPermissionsAsync();
    if (!before.granted && !before.canAskAgain && process.env.EXPO_OS !== 'web') {
      if (unasked) return null;
      Alert.alert('Allow the camera?', 'Beauty Shelf can’t use the camera. Turn it on in Settings, or choose a photo instead.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => void Linking.openSettings() },
      ]);
      return null;
    }
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new CameraPermissionError();
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    // The system photo picker needs no library permission on iOS 14+ and Android 13+.
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return preparePhoto(asset);
}

/** The long edge of the small copy the Journal shows in its calendar and thumbnails. */
const THUMB_EDGE = 480;

/** Why a video can't be in the Journal; `durationMs` when it's too long. */
export type VideoProblem = { why: 'long'; durationMs: number } | { why: 'big' | 'type' };

/**
 * Photos and videos for the Journal, in the order they were tapped: each photo with a small copy,
 * each video with a still picture. Empty when the person cancelled. `picked` is how many they
 * chose: a browser can't be told the limit, so more may come than fit. The camera takes photos.
 */
export async function pickPhotos(
  source: 'library' | 'camera',
  limit: number,
  onPicked?: (items: { kind: 'photo' | 'video' }[]) => void,
): Promise<{ photos: NewPhoto[]; picked: number; problems: VideoProblem[] }> {
  let assets: (PickedPhoto & Partial<ImagePicker.ImagePickerAsset>)[];
  if (source === 'camera') {
    const one = await pickPhoto('camera');
    assets = one ? [one] : [];
  } else {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 1,
      exif: false,
      allowsMultipleSelection: limit > 1,
      selectionLimit: limit,
      orderedSelection: true,
      // iPhone hands over a small MP4 that plays everywhere, and doesn't ask for the whole library.
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
    });
    assets = result.canceled ? [] : result.assets;
  }
  const isVideo = (a: (typeof assets)[number]) => a.type === 'video';
  const taken = assets.slice(0, limit);
  if (taken.length) onPicked?.(taken.map((a) => ({ kind: isVideo(a) ? 'video' : 'photo' })));
  const photos: NewPhoto[] = [];
  const problems: VideoProblem[] = [];
  // One after another: ten full-size photos at once is more memory than some phones have.
  for (const asset of taken) {
    if (isVideo(asset)) {
      const video = await prepareVideo(asset);
      if ('why' in video) problems.push(video);
      else photos.push(video);
      continue;
    }
    const photo = source === 'camera' ? { uri: asset.uri, width: asset.width, height: asset.height } : await preparePhoto(asset);
    const small = await ImageManipulator.manipulate(photo.uri)
      .resize(photo.width >= photo.height ? { width: THUMB_EDGE } : { height: THUMB_EDGE })
      .renderAsync();
    const saved = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    photos.push({ ...photo, thumbUri: saved.uri });
  }
  return { photos, picked: assets.length, problems };
}

function videoTypeOf({ mimeType, uri }: { mimeType?: string; uri: string }): VideoType | null {
  if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') return mimeType;
  if (/\.(mp4|m4v)$/i.test(uri)) return 'video/mp4';
  return /\.mov$/i.test(uri) ? 'video/quicktime' : null;
}

async function prepareVideo(asset: PickedPhoto & Partial<ImagePicker.ImagePickerAsset>): Promise<NewPhoto | VideoProblem> {
  const type = videoTypeOf(asset);
  if (!type) return { why: 'type' };
  // The picker counts milliseconds on a phone and seconds in a browser.
  const said = asset.duration ? asset.duration * (process.env.EXPO_OS === 'web' ? 1000 : 1) : null;
  if (said && videoTooLong(said)) return { why: 'long', durationMs: said };
  if (asset.fileSize && asset.fileSize > MAX_VIDEO_BYTES) return { why: 'big' };
  const still = await videoStill(asset.uri).catch(() => null);
  if (!still) return { why: 'type' };
  const durationMs = said ?? still.durationMs;
  if (videoTooLong(durationMs)) return { why: 'long', durationMs };
  return { uri: asset.uri, width: still.width, height: still.height, thumbUri: still.uri, video: { durationMs, type } };
}

async function preparePhoto(asset: { uri: string; width: number; height: number }): Promise<PickedPhoto> {
  const context = ImageManipulator.manipulate(asset.uri);
  const landscape = asset.width >= asset.height;
  if (Math.max(asset.width, asset.height) > MAX_EDGE) {
    context.resize(landscape ? { width: MAX_EDGE } : { height: MAX_EDGE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/**
 * The shop's photo from Add from a link, made into the same kind of JPEG as a picked photo,
 * so it uploads to the person's private folder like any other. Throws if it can't be loaded.
 */
export async function photoFromUrl(url: string): Promise<PickedPhoto> {
  const image = await ImageManipulator.manipulate(url).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
  return Math.max(saved.width, saved.height) > MAX_EDGE ? preparePhoto(saved) : saved;
}
