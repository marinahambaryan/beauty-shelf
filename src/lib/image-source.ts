/**
 * What to give expo-image for a photo (D106). Own photos are private and shown through signed
 * links that change every time they're signed, and expo-image caches by link, so each library
 * refresh downloaded every own photo again, and offline the saved links stopped working after
 * an hour. A signed link is cached by the photo's storage path instead, which never changes
 * for a given photo (a new photo gets a new path). Every other address is cached as is.
 */
const SIGNED = /\/storage\/v1\/object\/sign\/([^?#]+)/;

export function imageSource(uri: string): { uri: string; cacheKey?: string } {
  const m = SIGNED.exec(uri);
  if (!m?.[1]) return { uri };
  let path = m[1];
  try {
    path = decodeURIComponent(path);
  } catch {
    // A malformed escape: the raw path is still a stable key.
  }
  return { uri, cacheKey: `photo:${path}` };
}
