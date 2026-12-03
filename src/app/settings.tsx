import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { BackendTag } from '@/components/backend-tag';
import { AppText, Button, Notice, Row, Screen, Section, TextField, TopBar } from '@/components/ui';
import { deleteAccount, updateDisplayName } from '@/data/profile';
import { keys, useProfile } from '@/data/queries';
import { displayNameSchema } from '@/domain/validation';
import { useAuth, useUserId } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { useSignOut } from '@/lib/use-sign-out';
import { requireSupabase } from '@/lib/supabase';
import { forgetCache } from '@/lib/query-persist';
import { colors, radius, space } from '@/theme/tokens';

const DELETE_TITLE = 'Delete your account?';
const DELETE_BODY = 'This permanently deletes your account, library, notes, photos and the reviews you shared. This can’t be undone.';

/** Settings: your name and your account. */
export default function SettingsScreen() {
  const { session } = useAuth();
  const userId = useUserId();
  const queryClient = useQueryClient();
  const profile = useProfile();

  // null = untouched: show the stored name until the user starts editing.
  const [draft, setDraft] = useState<string | null>(null);
  const name = draft ?? profile.data?.displayName ?? '';
  const [nameError, setNameError] = useState<string | undefined>();
  const [saved, setSaved] = useState(false);

  const saveName = useMutation({
    mutationFn: (value: string | null) => updateDisplayName(requireSupabase(), userId, value),
    onSuccess: () => {
      setSaved(true);
      setDraft(null);
      return queryClient.invalidateQueries({ queryKey: keys.profile });
    },
  });

  const signOut = useSignOut();

  // Web has no native alert with buttons, so it confirms inline instead.
  const [confirmInline, setConfirmInline] = useState(false);
  const remove = useMutation({
    mutationFn: async () => {
      const userId = (await requireSupabase().auth.getSession()).data.session?.user.id;
      await deleteAccount(requireSupabase());
      await requireSupabase().auth.signOut({ scope: 'local' });
      if (userId) await forgetCache(userId);
    },
    onSuccess: () => queryClient.clear(),
  });

  const askDelete = () => {
    if (process.env.EXPO_OS === 'web') return setConfirmInline(true);
    Alert.alert(DELETE_TITLE, DELETE_BODY, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate() },
    ]);
  };

  const onSaveName = () => {
    setSaved(false);
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) return setNameError(parsed.error.issues[0]?.message);
    setNameError(undefined);
    saveName.mutate(parsed.data);
  };

  const dirty = draft !== null && draft !== (profile.data?.displayName ?? '');

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/profile')} title="Settings" />

      <Section label="Your name" footer="Shown on your profile and next to ratings and reviews you share.">
        <TextField
          label="Display name"
          placeholder="What should we call you?"
          value={name}
          onChangeText={(v) => {
            setDraft(v);
            setSaved(false);
          }}
          error={nameError}
          maxLength={60}
          editable={!profile.isPending}
          returnKeyType="done"
          onSubmitEditing={onSaveName}
        />
        {saveName.isError ? <Notice>{toAppError(saveName.error).message}</Notice> : null}
        {saved ? <Notice tone="info">Name saved</Notice> : null}
        {dirty ? <Button label="Save name" onPress={onSaveName} loading={saveName.isPending} /> : null}
      </Section>

      <Section label="Account" footer="Your library, statuses, notes and dates are private. Only ratings and reviews you choose to share are public.">
        <View>
          <Row
            title={session?.user.email ?? 'Signed in'}
            chevron={false}
            accessibilityLabel={`Signed in as ${session?.user.email ?? 'unknown email'}`}
          />
          <Row title={signOut.isPending ? 'Logging out…' : 'Log out'} onPress={() => signOut.mutate()} />
          <Row
            title={remove.isPending ? 'Deleting account…' : 'Delete account'}
            tone="danger"
            onPress={remove.isPending ? undefined : askDelete}
          />
        </View>
        {signOut.isError ? <Notice>{toAppError(signOut.error).message}</Notice> : null}
        {remove.isError ? <Notice>{toAppError(remove.error).message}</Notice> : null}
        {confirmInline ? (
          <View style={styles.confirm} accessibilityRole="alert">
            <AppText variant="label">{DELETE_TITLE}</AppText>
            <AppText variant="body">{DELETE_BODY}</AppText>
            <Button label="Delete" variant="danger" onPress={() => remove.mutate()} loading={remove.isPending} />
            <Button label="Cancel" variant="plain" onPress={() => setConfirmInline(false)} disabled={remove.isPending} />
          </View>
        ) : null}
      </Section>
      <BackendTag />
    </Screen>
  );
}

const styles = StyleSheet.create({
  confirm: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.dangerWash,
  },
});
