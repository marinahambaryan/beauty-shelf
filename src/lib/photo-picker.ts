import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking } from 'react-native';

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
