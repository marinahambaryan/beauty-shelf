import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import { useSetPhoto } from '@/data/mutations';
import { useSubmission } from '@/data/queries';
import { toAppError } from '@/lib/errors';
import { pickPhoto } from '@/lib/photo-picker';
import { colors, radius, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Text } from './text';

/**
 * A product added from a link stands as a drawing until the catalogue has its photo (D38).
 * This card says so on its page, and lets you use your own photo instead.
 */
export function PhotoSoon({ entry }: { entry: LibraryEntry & { personalProductId: string } }) {
  const submission = useSubmission(entry.personalProductId);
  const setPhoto = useSetPhoto();
  const [error, setError] = useState<string | null>(null);
  const pending = submission.data?.status === 'pending';

  const choose = async (source: 'library' | 'camera') => {
    setError(null);
    try {
      const photo = await pickPhoto(source);
      if (photo) setPhoto.mutate({ entry, uri: photo.uri }, { onError: (e) => setError(toAppError(e).message) });
    } catch (e) {
      setError(toAppError(e).message);
    }
  };
  const ask = () => {
    if (process.env.EXPO_OS === 'web') return void choose('library');
    Alert.alert('Your own photo', undefined, [
      { text: 'Take photo', onPress: () => void choose('camera') },
      { text: 'Choose photo', onPress: () => void choose('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <View style={styles.card}>
      <Icon name="camera" size={20} />
      <View style={styles.flex}>
        <Text style={styles.title}>{pending ? 'Photo coming soon · In review' : 'Photo coming soon'}</Text>
        <Text style={styles.body}>
          {pending
            ? `We’re adding ${entry.name} to the catalogue. You’ll get its photo and everyone’s ratings when it’s in.`
            : 'Until it’s in the catalogue, it stands on your shelf as a drawing.'}
        </Text>
        <Pressable onPress={ask} disabled={setPhoto.isPending} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <Text style={styles.linkLabel}>{setPhoto.isPending ? 'Adding your photo…' : 'Take my own photo instead'}</Text>
        </Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.wash },
  flex: { flex: 1 },
  title: { ...text.strong, color: colors.ink },
  body: { ...text.caption, color: colors.inkSoft, marginTop: 2 },
  link: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' },
  linkLabel: { ...text.bodySm, color: colors.ink, textDecorationLine: 'underline' },
  error: { ...text.caption, color: colors.danger },
  pressed: { opacity: 0.55 },
});
