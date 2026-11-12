import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text } from 'react-native';

import { AuthFrame, AuthMasthead } from '@/components/auth-frame';
import { Button, LoadingState, Notice, PasswordField } from '@/components/ui';
import { parseAuthLink } from '@/domain/auth-link';
import { newPasswordSchema, type NewPasswordInput } from '@/domain/validation';
import { useAuth } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';
import { fonts } from '@/theme/tokens';

type Stage = { kind: 'opening' } | { kind: 'ready' } | { kind: 'expired' } | { kind: 'failed'; message: string };

/**
 * Set a new password, opened from the Forgot password email. Lives outside the signed-in
 * and signed-out groups, because opening the link signs you in for this one change.
 * The link carries tokens (#access_token…) or a code (?code=…), or an error if it expired.
 */
export default function ResetPasswordScreen() {
  const url = Linking.useLinkingURL();
  const { session } = useAuth();
  const [stage, setStage] = useState<Stage>({ kind: 'opening' });
  const [done, setDone] = useState(false);
  const { control, handleSubmit, formState } = useForm<NewPasswordInput>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '' },
  });

  useEffect(() => {
    const link = parseAuthLink(url);
    const auth = requireSupabase().auth;
    let live = true;
    const settle = (s: Stage) => live && setStage(s);
    if (!link) {
      // Opened without a link (or it was already used): fine if you're signed in.
      settle(session ? { kind: 'ready' } : { kind: 'expired' });
    } else if (link.kind === 'error') {
      settle(link.reason === 'expired' ? { kind: 'expired' } : { kind: 'failed', message: link.description ?? 'This link didn’t work.' });
    } else {
      const open =
        link.kind === 'tokens'
          ? auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
          : auth.exchangeCodeForSession(link.code);
      open
        .then(({ error }) => settle(error ? { kind: 'expired' } : { kind: 'ready' }))
        .catch((e) => settle({ kind: 'failed', message: toAppError(e).message }));
    }
    return () => {
      live = false;
    };
    // The link is read once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const onSubmit = handleSubmit(async ({ password }) => {
    const { error } = await requireSupabase().auth.updateUser({ password });
    if (error) return setStage({ kind: 'failed', message: toAppError(error).message });
    setDone(true);
  });

  if (stage.kind === 'opening') {
    return (
      <AuthFrame>
        <LoadingState label="Opening your link" />
      </AuthFrame>
    );
  }
  if (stage.kind === 'expired') {
    return (
      <AuthFrame>
        <AuthMasthead title="This link has expired" body="Links to set a new password work once, for a short while. Ask for a new one." />
        <Button label="Send a new link" onPress={() => router.replace('/forgot')} />
      </AuthFrame>
    );
  }
  if (done) {
    return (
      <AuthFrame>
        <AuthMasthead title="Password changed" body="You’re signed in on this phone. Other devices will need the new password." />
        <Button label="Go to my shelf" onPress={() => router.replace('/')} />
      </AuthFrame>
    );
  }
  return (
    <AuthFrame>
      <AuthMasthead
        title="Set a new password"
        body={session?.user.email ? <Text>{`For ${session.user.email}.`}</Text> : 'Choose a new password.'}
      />
      {stage.kind === 'failed' ? <Notice>{stage.message}</Notice> : null}
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <PasswordField
            label="New password"
            hint="At least 8 characters. Your phone can suggest a strong one."
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoComplete="new-password"
            textContentType="newPassword"
            passwordRules="minlength: 8; maxlength: 72;"
            autoFocus
            returnKeyType="go"
            onSubmitEditing={() => onSubmit()}
          />
        )}
      />
      <Button label="Save and sign in" onPress={onSubmit} loading={formState.isSubmitting} />
      <Text style={styles.small}>You’ll stay signed in on this phone. Other devices will need the new password.</Text>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#626262', textAlign: 'center' },
});
