import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { AuthFrame, AuthMasthead, AuthSwitch } from '@/components/auth-frame';
import { BackendTag } from '@/components/backend-tag';
import { Button, Notice, PasswordField, TextAction, TextField } from '@/components/ui';
import { emailInToken, parseAuthLink } from '@/domain/auth-link';
import { signInSchema, type SignInInput } from '@/domain/validation';
import { resendConfirmation } from '@/lib/auth-email';
import { authMessage, isUnconfirmedEmail } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';

// The confirmation link already answered for, so it isn't brought up again after logging out.
let handledLink: string | null = null;
const markHandled = (url: string | null) => {
  handledLink = url;
};

/** A confirmation link from sign-up that no longer works; the reset link has its own page. */
const isDeadConfirmLink = (url: string | null) =>
  url !== null && url !== handledLink && !url.includes('reset-password') && parseAuthLink(url)?.kind === 'error';

/** The link from sign-up, opened and good: the email is confirmed. Null for any other link. */
function confirmedBy(url: string | null): { email: string | null } | null {
  if (url === null || url === handledLink || url.includes('reset-password')) return null;
  const link = parseAuthLink(url);
  return link?.kind === 'tokens' && link.type === 'signup' ? { email: emailInToken(link.accessToken) } : null;
}

/** Sign in: the shelf from the first screen, email and password, and a way back in if you forgot. */
export default function SignInScreen() {
  const [formError, setFormError] = useState<string | null>(null);
  // The address whose sign-up isn't confirmed yet: offers the link again.
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [resend, setResend] = useState<'idle' | 'sending' | 'sent'>('idle');
  const passwordField = useRef<TextInputInstance>(null);
  const url = Linking.useLinkingURL();
  const confirmed = confirmedBy(url);
  const confirmedEmail = confirmed?.email ?? '';
  const { control, handleSubmit, formState, getValues, setValue } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: confirmedEmail, password: '' },
  });
  // The link can also open this page while it's already there.
  useEffect(() => {
    if (confirmedEmail && !getValues('email')) setValue('email', confirmedEmail);
  }, [confirmedEmail, getValues, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setUnconfirmed(null);
    setResend('idle');
    markHandled(url);
    const { error } = await requireSupabase().auth.signInWithPassword(values);
    // On success the auth listener swaps the navigator to the signed-in area.
    if (!error) return;
    setFormError(authMessage(error));
    if (isUnconfirmedEmail(error)) setUnconfirmed(values.email);
  });

  const sendAgain = async (email: string) => {
    setResend('sending');
    const problem = await resendConfirmation(email);
    setFormError(problem);
    setResend(problem ? 'idle' : 'sent');
  };

  return (
    <AuthFrame footer={<AuthSwitch text="New here?" action="Create an account" onPress={() => router.push('/sign-up')} />}>
      <AuthMasthead note="start here" title={confirmed ? 'Welcome' : 'Welcome back'} body="Sign in to see your shelf." />
      {formError ? (
        <Notice>{formError}</Notice>
      ) : resend === 'sent' ? (
        <Notice tone="info">Sent. Open the link on this phone, then sign in.</Notice>
      ) : confirmed ? (
        <Notice tone="info">Your email is confirmed.</Notice>
      ) : isDeadConfirmLink(url) ? (
        <Notice tone="info">That link has expired or was already used. Sign in, and we’ll offer a new one if you need it.</Notice>
      ) : null}
      {unconfirmed && resend !== 'sent' ? (
        <Button label="Resend the link" variant="secondary" onPress={() => sendAgain(unconfirmed)} loading={resend === 'sending'} />
      ) : null}
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label="Email"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordField.current?.focus()}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <PasswordField
            ref={passwordField}
            label="Password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => onSubmit()}
          />
        )}
      />
      <View style={styles.forgot}>
        <TextAction
          label="Forgot password?"
          onPress={() => router.push({ pathname: '/forgot', params: { email: getValues('email').trim() } })}
        />
      </View>
      <Button label="Sign in" onPress={onSubmit} loading={formState.isSubmitting} />
      <BackendTag />
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  forgot: { alignItems: 'flex-end', marginTop: -space.md },
});
