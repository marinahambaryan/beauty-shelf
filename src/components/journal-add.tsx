import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLastLike } from '@/data/journal-queries';
import { addTitle, sameLabel, sessionOf, timeNow } from '@/domain/journal';
import { setDraftPhotos } from '@/lib/journal-draft';
import { usePickPhotos } from '@/lib/use-pick-photos';
import { useToday } from '@/lib/use-today';
import { colors, space, text } from '@/theme/tokens';
import { BusyOver } from './busy-over';
import { Icon, type IconName } from './icons';
import { Sheet } from './sheet';
import { Text } from './text';
import { Button } from './ui';

/** "Add to today" (D130): with photos, just products, or the same as last time. Then "What did you use?". */
export function AddToJournal({ day, visible, onClose }: { day: string; visible: boolean; onClose: () => void }) {
  const today = useToday();
  // Looked at again each time it opens: by the evening, "last morning" is over.
  const [time, setTime] = useState(timeNow);
  const [was, setWas] = useState(visible);
  if (visible !== was) {
    setWas(visible);
    if (visible) setTime(timeNow());
  }
  const last = useLastLike({ day, time });
  const { pick, preparing } = usePickPhotos();

  const products = (same = false) => {
    setDraftPhotos([]);
    router.push({ pathname: '/entry/products', params: same ? { day, same: '1' } : { day } });
  };
  const photos = () =>
    pick((picked) => {
      setDraftPhotos(picked);
      router.push({ pathname: '/entry/products', params: { day } });
    });

  return (
    <>
      <Sheet visible={visible} onClose={onClose}>
        {(close) => (
          <View>
            <Text style={styles.title} accessibilityRole="header">
              {addTitle(day, today)}
            </Text>
            <Choice icon="camera" label="Photos" onPress={() => close(() => void setTimeout(photos, 0))} />
            <Choice icon="shelf" label="Just products" onPress={() => close(() => products())} />
            {last ? <Choice icon="repeat" label={sameLabel(sessionOf(time))} onPress={() => close(() => products(true))} /> : null}
            <View style={styles.cancel}>
              <Button label="Cancel" variant="secondary" onPress={() => close()} />
            </View>
          </View>
        )}
      </Sheet>
      {preparing ? <BusyOver label="Getting your photos ready" /> : null}
    </>
  );
}

function Choice({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
      <Icon name={icon} size={22} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { ...text.subheading, color: colors.ink, marginBottom: space.xs },
  choice: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderColor: colors.rule },
  label: { ...text.strong, fontSize: 16, color: colors.ink },
  cancel: { marginTop: space.lg },
  pressed: { opacity: 0.55 },
});
