import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { AuthFrame, AuthMasthead, AuthSwitch, canOpenMail, openMail } from '@/components/auth-frame';
import { Envelope } from '@/components/envelope';
import { Button, Notice, PasswordField, TextAction, TextField } from '@/components/ui';
import { Text } from '@/components/text';
import { signUpSchema, type SignUpInput } from '@/domain/validation';
import { resendConfirmation } from '@/lib/auth-email';
import { authMessage } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';
import { colors, fonts, space, text } from '@/theme/tokens';

// Mirrors signUpSchema so iOS-generated strong passwords always pass validation.
const PASSWORD_RULES = 'minlength: 8; maxlength: 72;';
/** Seconds before the confirmation email can be sent again. */
const RESEND_WAIT = 60;

/**
 * Sign up: an optional name (kept private, shown on Profile), email and one password field
 * (show/hide and the phone's strong passwords replace "Confirm password"). With email
 * confirmation on, "Check your email" follows, with Open Mail, Resend and Change the email.
 */
export default function SignUpScreen() {
  const [formError, setFormError] = useState<string | null>(null);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState<string | null>(null);
  const emailField = useRef<TextInputInstance>(null);
  const passwordField = useRef<TextInputInstance>(null);
  const { control, handleSubmit, formState } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const onSubmit = handleSubmit(async ({ name, email, password }) => {
    setFormError(null);
    const { data, error } = await requireSupabase().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: Linking.createURL('/'), data: name ? { name } : {} },
    });
    if (error) return setFormError(authMessage(error));
    // With email confirmation enabled there is no session yet — say so instead of pretending.
    if (!data.session) setAwaitingConfirmation(email);
  });

  if (awaitingConfirmation) {
    return <CheckEmail email={awaitingConfirmation} onChangeEmail={() => setAwaitingConfirmation(null)} />;
  }

  return (
    <AuthFrame footer={<AuthSwitch text="Have an account?" action="Sign in" onPress={() => router.back()} />}>
      <AuthMasthead
        note="make it yours"
        title="Make your shelf"
        body="Keep track of what you have, want and use up."
      />
      {formError ? <Notice>{formError}</Notice> : null}
      <Controller
        control={control}
        name="name"
        render={({ field, fieldState }) => (
          <TextField
            label="Your name"
            autoCorrect={false}
            hint="Optional. Shown on your profile and with reviews you write."
            placeholder="Your first name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            maxLength={60}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailField.current?.focus()}
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            ref={emailField}
            label="Email"
            placeholder="you@example.com"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="email"
            keyboardType="email-address"
            // "username" pairs this field with the new password so iOS offers a strong password and saves both.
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
            hint="At least 8 characters."
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoComplete="new-password"
            textContentType="newPassword"
            passwordRules={PASSWORD_RULES}
            returnKeyType="go"
            onSubmitEditing={() => onSubmit()}
          />
        )}
      />
      <Button label="Create account" onPress={onSubmit} loading={formState.isSubmitting} />
      <Text style={styles.privacy}>Your products and notes are private. Only ratings and reviews you share are public.</Text>
    </AuthFrame>
  );
}

/** After signing up: open Mail, resend after a short wait, or go back and fix the address. */
function CheckEmail({ email, onChangeEmail }: { email: string; onChangeEmail: () => void }) {
  // Counts from the first email too: the server refuses another one straight after.
  const [wait, setWait] = useState(RESEND_WAIT);
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    setSending(true);
    const problem = await resendConfirmation(email);
    setSending(false);
    if (problem) return setNotice({ tone: 'error', text: problem });
    setNotice({ tone: 'info', text: 'Sent again. It can take a minute to arrive.' });
    setWait(RESEND_WAIT);
  };

  return (
    <AuthFrame footer={<AuthSwitch action="Back to sign in" onPress={() => router.back()} />}>
      <AuthMasthead
        art={<Envelope note="on its way" />}
        title="Check your email"
        body={
          <>
            {'We sent a link to '}
            <Text style={styles.strong}>{email}</Text>
            {'. Open it on this phone to finish, then sign in.'}
          </>
        }
      />
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      {canOpenMail ? <Button label="Open Mail" onPress={openMail} /> : null}
      <Button
        label={wait > 0 ? `Resend in ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : 'Resend the link'}
        variant="secondary"
        onPress={resend}
        loading={sending}
        disabled={wait > 0}
      />
      {/* The server doesn't say when an address already has an account, and then sends nothing. */}
      <Text style={styles.privacy}>
        Nothing there? Check spam. If you already have an account with this email, no link comes: sign in, or set a new password.
      </Text>
      <View style={styles.actions}>
        <TextAction label="Change the email" onPress={onChangeEmail} />
        <TextAction label="Forgot password?" onPress={() => router.push({ pathname: '/forgot', params: { email } })} />
      </View>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  privacy: { ...text.caption, color: colors.inkSoft, textAlign: 'center' },
  strong: { fontFamily: fonts.semibold, color: colors.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.xl },
});
