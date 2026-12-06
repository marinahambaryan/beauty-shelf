import { requireOptionalNativeModule } from 'expo';

/**
 * The phone's own "lift the subject" cut-out (D89): Apple's Vision on iOS 17+, Google's ML Kit
 * subject segmentation on Android. Runs on the device, free, no upload. Trimmed to the product
 * the same way the admin's cut-out is: 2% clear at the sides and top, none below, at most 900 px.
 */
export type NativeCutResult =
  | { base64: string; width: number; height: number }
  | { reason: 'unsupported' | 'small' | 'too_little' | 'too_much' | 'wide' | 'failed' };

type SubjectCutoutModule = {
  isAvailable(): boolean;
  cutOut(uri: string): Promise<NativeCutResult>;
};

/** Null in Expo Go, on the web, and in builds made before this module. */
const native = requireOptionalNativeModule<SubjectCutoutModule>('SubjectCutout');

export function canCutOutOnDevice(): boolean {
  try {
    return native?.isAvailable() ?? false;
  } catch {
    return false;
  }
}

/** Cuts the product out of the local image at `uri` (file://). Never throws. */
export async function cutOutOnDevice(uri: string): Promise<NativeCutResult> {
  if (!native) return { reason: 'unsupported' };
  try {
    return await native.cutOut(uri);
  } catch {
    return { reason: 'failed' };
  }
}
