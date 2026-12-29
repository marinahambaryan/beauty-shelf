import { useState } from 'react';
import { Alert, Platform, type AlertButton } from 'react-native';

import { MAX_PHOTOS } from '@/domain/journal';
import type { NewPhoto } from '@/data/journal';
import { toAppError } from './errors';
import { pickPhotos } from './photo-picker';
import { showToast } from './toast';

/** Photos for the Journal: from the library, several at once, or the camera (D130). `preparing` while they're made smaller. */
export function usePickPhotos(have = 0) {
  const [preparing, setPreparing] = useState(false);
  const room = MAX_PHOTOS - have;

  const pick = (onPhotos: (photos: NewPhoto[]) => void) => {
    const from = async (source: 'library' | 'camera') => {
      try {
        const { photos, picked } = await pickPhotos(source, room, () => setPreparing(true));
        if (picked > room) showToast(`Up to ${MAX_PHOTOS} photos fit together. The first ${room} ${room === 1 ? 'is' : 'are'} here.`);
        if (photos.length) onPhotos(photos);
      } catch (e) {
        const { kind, message } = toAppError(e);
        showToast(kind === 'photo' ? message : 'That photo couldn’t be opened. Choose another one.');
      } finally {
        setPreparing(false);
      }
    };
    // Browsers have their own chooser, with the camera in it on a phone.
    if (Platform.OS === 'web') return void from('library');
    const cancel: AlertButton = { text: 'Cancel', style: 'cancel' };
    Alert.alert(
      'Add photos',
      undefined,
      [{ text: 'Choose photos', onPress: () => void from('library') }, { text: 'Take photo', onPress: () => void from('camera') }, cancel],
      { cancelable: true },
    );
  };
  return { pick, preparing };
}
