import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet } from 'react-native';

import { AuthFrame, AuthMasthead, canOpenMail, openMail } from '@/components/auth-frame';
import { Button, IconButton, LoadingState, Notice, PasswordField } from '@/components/ui';
import { Text } from '@/components/text';
import { parseAuthLink } from '@/domain/auth-link';
import { newPasswordSchema, type NewPasswordInput } from '@/domain/validation';
import { useAuth } from '@/lib/auth';
import { sendResetLink } from '@/lib/auth-email';
import { authMessage, toAppError } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';
import { endSession } from '@/lib/use-sign-out';
import { colors, text } from '@/theme/tokens';

type Stage =
  | { kind: 'opening' }
  | { kind: 'ready' }
  /** The link may be fine, but the server couldn't be asked. */
  | { kind: 'retry'; message: string }
  | { kind: 'dead'; expired: boolean };

/**
 * Set a new password, opened from the Forgot password email. Lives outside the signed-in
 * and signed-out groups, because opening the link signs you in for this one change.
 * The link carries tokens (#access_token…) or a code (?code=…), or an error if it expired.
 */
export default function ResetPasswordScreen() {
  const url = Linking.useLinkingURL();
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const [stage, setStage] = useState<Stage>({ kind: 'opening' });
  const [attempt, setAttempt] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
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
    // Offline isn't an expired link: it can be opened again.
    const fail = (error: unknown) => {
      const { kind } = toAppError(error);
      settle(kind === 'network' || kind === 'server' ? { kind: 'retry', message: authMessage(error) } : { kind: 'dead', expired: true });
    };
    const openTokens = async (accessToken: string, refreshToken: string) => {
      const { data, error } = await auth.getUser(accessToken);
      if (error) return fail(error);
      // The link is for another account than the one signed in here: that one is logged out
      // first, so nothing of it stays on screen or on the phone.
      if (session && session.user.id !== data.user.id) {
        await endSession(session.user.id);
        queryClient.clear();
      }
      const opened = await auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      return opened.error ? fail(opened.error) : settle({ kind: 'ready' });
    };
    if (!link) {
      // Opened without a link (or it was already used): fine if you're signed in.
      settle(session ? { kind: 'ready' } : { kind: 'dead', expired: true });
    } else if (link.kind === 'error') {
      settle({ kind: 'dead', expired: link.reason === 'expired' });
    } else if (link.kind === 'tokens') {
      openTokens(link.accessToken, link.refreshToken).catch(fail);
    } else {
      auth
        .exchangeCodeForSession(link.code)
        .then(({ error }) => (error ? fail(error) : settle({ kind: 'ready' })))
        .catch(fail);
    }
    return () => {
      live = false;
    };
    // The link is read once, when the screen opens, and again on Try again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, attempt]);

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    const { error } = await requireSupabase().auth.updateUser({ password });
    // Logged out meanwhile: only a new link helps.
    if (error?.name === 'AuthSessionMissingError') return setStage({ kind: 'dead', expired: true });
    if (error) return setFormError(authMessage(error));
    setDone(true);
  });

  if (stage.kind === 'opening') {
    return (
      <AuthFrame>
        <Close />
        <LoadingState label="Opening your link" />
      </AuthFrame>
    );
  }
  if (stage.kind === 'retry') {
    return (
      <AuthFrame>
        <Close />
        <AuthMasthead title="Your link didn’t open" body={stage.message} />
        <Button
          label="Try again"
          onPress={() => {
            setStage({ kind: 'opening' });
            setAttempt((n) => n + 1);
          }}
        />
      </AuthFrame>
    );
  }
  if (stage.kind === 'dead') return <DeadLink expired={stage.expired} email={session?.user.email} />;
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
      <Close />
      <AuthMasthead
        title="Set a new password"
        body={session?.user.email ? <Text>{`For ${session.user.email}.`}</Text> : 'Choose a new password.'}
      />
      {formError ? <Notice>{formError}</Notice> : null}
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

/** Out of here: to your shelf if you're signed in, else to Sign in. */
const Close = () => <IconButton icon="close" onPress={() => router.replace('/')} accessibilityLabel="Close" />;

/**
 * A link that no longer works. Signed out, Forgot password asks for the address; that page is
 * closed while you're signed in, so then the new link is sent from here, to your own address.
 */
function DeadLink({ expired, email }: { expired: boolean; email: string | undefined }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    if (!email) return router.replace('/forgot');
    setSending(true);
    const p = await sendResetLink(email);
    setSending(false);
    setProblem(p);
    setSent(!p);
  };
  if (sent) {
    return (
      <AuthFrame>
        <Close />
        <AuthMasthead title="Check your email" body={`A new link is on its way to ${email}.`} />
        {canOpenMail ? <Button label="Open Mail" onPress={openMail} /> : null}
      </AuthFrame>
    );
  }
  const why = expired ? 'Links to set a new password work once, for a short while.' : 'Something was wrong with it.';
  return (
    <AuthFrame>
      <Close />
      <AuthMasthead
        title={expired ? 'This link has expired' : 'This link didn’t work'}
        body={`${why} ${email ? `We can send a new one to ${email}.` : 'Ask for a new one.'}`}
      />
      {problem ? <Notice>{problem}</Notice> : null}
      <Button label="Send a new link" onPress={send} loading={sending} />
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  small: { ...text.caption, color: colors.inkSoft, textAlign: 'center' },
});
