import { router } from 'expo-router';

import { Button, EmptyState, Screen } from '@/components/ui';

/** A link the app doesn't know, such as one from a newer version. */
export default function NotFoundScreen() {
  return (
    <Screen bottomInset contentStyle={{ paddingTop: 64 }}>
      <EmptyState title="This page isn’t here" body="The link may be old or incomplete." />
      <Button label="Go to Beauty Shelf" onPress={() => router.replace('/')} />
    </Screen>
  );
}
