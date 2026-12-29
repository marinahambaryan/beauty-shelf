import { useState, type ReactNode } from 'react';
import { Alert, Platform, type AlertButton } from 'react-native';

import { AskSheet, type Ask } from '@/components/ask-sheet';
import { BusyOver } from '@/components/busy-over';
import type { NewPhoto } from '@/data/journal';
import { clock, MAX_PHOTOS, mediaLabel } from '@/domain/journal';
import { toAppError } from './errors';
import { pickPhotos, type VideoProblem } from './photo-picker';
import { showToast } from './toast';

/**
 * Photos and videos for the Journal: from the library, several at once, or a photo from the camera
 * (D130). Put `over` at the end of the page: it says they're being made ready, and asks what to do
 * about a video that's too long.
 */
export function usePickPhotos(have = 0): { pick: (onPhotos: (photos: NewPhoto[]) => void) => void; over: ReactNode } {
  const [preparing, setPreparing] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);

  const pick = (onPhotos: (photos: NewPhoto[]) => void) => {
    // `kept` are fine and wait while another video is chosen.
    const from = async (source: 'library' | 'camera', kept: NewPhoto[] = []) => {
      const room = MAX_PHOTOS - have - kept.length;
      let photos: NewPhoto[] = [];
      let problems: VideoProblem[] = [];
      try {
        const got = await pickPhotos(source, room, (items) => setPreparing(`Getting ${mediaLabel(items)} ready`));
        ({ photos, problems } = got);
        if (got.picked > room) showToast(`Up to ${MAX_PHOTOS} photos and videos fit together. The first ${room} ${room === 1 ? 'is' : 'are'} here.`);
      } catch (e) {
        const { kind, message } = toAppError(e);
        showToast(kind === 'photo' ? message : 'That couldn’t be opened. Choose another one.');
      } finally {
        setPreparing(null);
      }
      const all = [...kept, ...photos];
      if (!problems.length) {
        if (all.length) onPhotos(all);
        return;
      }
      setAsk({
        ...problemWords(problems),
        choices: [
          { label: 'Choose another one', tone: 'main', onPress: () => void from('library', all) },
          ...(all.length ? [{ label: problems.length === 1 ? 'Go on without it' : 'Go on without them', onPress: () => onPhotos(all) }] : []),
        ],
      });
    };
    // Browsers have their own chooser, with the camera in it on a phone.
    if (Platform.OS === 'web') return void from('library');
    const cancel: AlertButton = { text: 'Cancel', style: 'cancel' };
    Alert.alert(
      'Add photos or a video',
      'A video can be up to 15 seconds.',
      [{ text: 'Choose from your photos', onPress: () => void from('library') }, { text: 'Take photo', onPress: () => void from('camera') }, cancel],
      { cancelable: true },
    );
  };
  return {
    pick,
    over: (
      <>
        {preparing ? <BusyOver label={preparing} /> : null}
        <AskSheet ask={ask} onClose={() => setAsk(null)} />
      </>
    ),
  };
}

export function problemWords(problems: readonly VideoProblem[]): { title: string; body: string } {
  const [one, second] = problems;
  if (!one || second) return { title: `${problems.length} videos can’t be added`, body: 'A video can be up to 15 seconds and 50 MB, as MP4 or MOV.' };
  if (one.why === 'long') return { title: 'That video is too long', body: `It’s ${clock(one.durationMs)}, and a video can be up to 15 seconds. Trim it in your photos first, or choose another one.` };
  if (one.why === 'big') return { title: 'That video is too big', body: 'A video can be up to 50 MB. Choose a shorter one.' };
  return { title: 'That video can’t be used', body: 'It couldn’t be opened. Use an MP4 or MOV video.' };
}
