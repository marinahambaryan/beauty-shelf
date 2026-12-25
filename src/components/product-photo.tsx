import { Image, type ImageProps } from 'expo-image';
import { useState, type ReactNode } from 'react';

import { useOnline } from '@/lib/connectivity';
import { imageSource } from '@/lib/image-source';

/**
 * A product's photo, or `fallback` (its drawing) when the photo can't be loaded: gone from where it
 * was, or not on the phone yet while offline. It used to leave a gap on the shelf. It's tried again
 * when the connection comes back.
 */
export function ProductPhoto({
  uri,
  fallback,
  ...rest
}: { uri: string; fallback: ReactNode } & Pick<ImageProps, 'style' | 'contentPosition'>) {
  const online = useOnline();
  const attempt = `${uri} ${online}`;
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === attempt) return fallback;
  return <Image source={imageSource(uri)} contentFit="contain" transition={150} onError={() => setFailed(attempt)} {...rest} />;
}
