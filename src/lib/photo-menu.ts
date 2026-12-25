import { Alert, type AlertButton } from 'react-native';

type PhotoMenu = {
  hasPhoto: boolean;
  android: boolean;
  onChoose: () => void;
  onTake: () => void;
  onFindOnline?: () => void;
  onRemove: () => void;
};

/**
 * What to do with a product's photo. Android's dialog shows three buttons and leaves out the rest,
 * so there a photo you have asks in two steps, and a tap outside closes instead of Cancel.
 */
export function photoMenu({ hasPhoto, android, onChoose, onTake, onFindOnline, onRemove }: PhotoMenu) {
  const cancel: AlertButton = { text: 'Cancel', style: 'cancel' };
  const remove: AlertButton = { text: 'Remove', style: 'destructive', onPress: onRemove };
  const sources: AlertButton[] = [
    { text: hasPhoto ? 'Choose another' : 'Choose photo', onPress: onChoose },
    { text: 'Take photo', onPress: onTake },
    ...(onFindOnline ? [{ text: 'Find online', onPress: onFindOnline }] : []),
  ];
  const title = hasPhoto ? 'Your photo' : 'Add a photo';
  if (!android) return Alert.alert(title, undefined, [...sources, ...(hasPhoto ? [remove] : []), cancel]);

  const askSource = (heading: string) =>
    Alert.alert(heading, undefined, sources.length < 3 ? [...sources, cancel] : sources, { cancelable: true });
  if (!hasPhoto) return askSource(title);
  Alert.alert(title, undefined, [cancel, remove, { text: 'Change photo', onPress: () => askSource('Change photo') }], {
    cancelable: true,
  });
}
