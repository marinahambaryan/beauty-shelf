import { useMutation, useQueryClient } from '@tanstack/react-query';
import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert, Keyboard, StyleSheet, View } from 'react-native';

import { BackendTag } from '@/components/backend-tag';
import { AppText, Button, Notice, Row, Screen, Section, TextField, TopBar } from '@/components/ui';
import { deleteAccount, updateDisplayName, type Profile } from '@/data/profile';
import { keys, useProfile } from '@/data/queries';
import { displayNameSchema } from '@/domain/validation';
import { useAuth, useUserId } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { forgetRecentSearches } from '@/lib/recent-searches';
import { requireSupabase } from '@/lib/supabase';
import { showToast } from '@/lib/toast';
import { endSession, useSignOut } from '@/lib/use-sign-out';
import { colors, radius, space } from '@/theme/tokens';

const DELETE_TITLE = 'Delete your account?';
const DELETE_BODY =
  'This permanently deletes your account, products, Journal, notes, photos, videos and the reviews you shared. Products you added to the catalogue stay there for others, with any photo you shared for them. This can’t be undone.';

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
    mutationFn: async (value: string | null) => {
      await updateDisplayName(requireSupabase(), userId, value);
      // Profile falls back to the name from sign-up, so clearing your name clears that one too.
      if (value === null && session?.user.user_metadata?.name) {
        const { error } = await requireSupabase().auth.updateUser({ data: { name: null } });
        if (error) throw error;
      }
    },
    onSuccess: (_d, value) => {
      Keyboard.dismiss();
      // Here at once: until the profile was read again, the field went back to the old name.
      queryClient.setQueryData<Profile | null>(keys.profile, (p) => (p ? { ...p, displayName: value } : p));
      setSaved(true);
      setDraft(null);
      // Your reviews carry the name too.
      void queryClient.invalidateQueries({ queryKey: ['reviews'] });
      return queryClient.invalidateQueries({ queryKey: keys.profile });
    },
  });

  const signOut = useSignOut();

  // Web has no native alert with buttons, so it confirms inline instead.
  const [confirmInline, setConfirmInline] = useState(false);
  const remove = useMutation({
    mutationFn: async () => {
      await deleteAccount(requireSupabase());
      await endSession(userId);
      await forgetRecentSearches(userId);
    },
    onSuccess: () => {
      queryClient.clear();
      showToast('Your account is deleted');
    },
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
  // Going back with a new name typed asks first. Signing out and deleting the account close this
  // page too, and mustn't be held up by it.
  const ending = !session || !signOut.isIdle || !remove.isIdle;
  usePreventRemove(dirty && !ending && !saveName.isPending, ({ repeat }) => {
    const leave = () => {
      setDraft(null);
      repeat();
    };
    if (process.env.EXPO_OS === 'web') {
      if (globalThis.confirm?.('Discard your changes?')) leave();
      return;
    }
    Alert.alert('Discard your changes?', 'Your new name isn’t saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
  });

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/profile')} title="Settings" />

      <Section label="Your name" footer="Shown on your profile and with reviews you write.">
        <TextField
          label="Your name"
          autoCorrect={false}
          hideLabel
          placeholder="Your first name"
          value={name}
          onChangeText={(v) => {
            setDraft(v);
            setSaved(false);
            setNameError(undefined);
            if (saveName.isError) saveName.reset();
          }}
          error={nameError}
          maxLength={60}
          editable={!profile.isPending}
          returnKeyType="done"
          onSubmitEditing={() => dirty && onSaveName()}
        />
        {saveName.isError ? <Notice>{toAppError(saveName.error).message}</Notice> : null}
        {saved ? <Notice tone="info">{name ? 'Name saved' : 'Name removed'}</Notice> : null}
        {dirty ? <Button label="Save name" onPress={onSaveName} loading={saveName.isPending} /> : null}
      </Section>

      <Section label="Account" footer="Your products, notes and dates are private. Only ratings and reviews you share are public.">
        <View>
          <Row
            title={session?.user.email ?? 'Signed in'}
            chevron={false}
            accessibilityLabel={`Signed in as ${session?.user.email ?? 'unknown email'}`}
          />
          <Row title={signOut.isPending ? 'Signing out…' : 'Sign out'} chevron={false} onPress={signOut.isPending ? undefined : () => signOut.mutate()} />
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
