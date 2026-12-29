import { Stack } from 'expo-router';

import { tabStackOptions } from '@/components/stack-options';

export default function JournalStack() {
  return (
    <Stack screenOptions={tabStackOptions}>
      <Stack.Screen name="index" options={{ title: 'Journal' }} />
    </Stack>
  );
}
