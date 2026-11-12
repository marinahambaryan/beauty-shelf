import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text } from 'react-native';

import { AuthFrame, AuthMasthead, AuthSwitch, canOpenMail, openMail } from '@/components/auth-frame';
import { SIGN_UP_SPOTS } from '@/components/empty-shelf';
import { Envelope } from '@/components/envelope';
import { Button, Notice, PasswordField, TextField } from '@/components/ui';
import { signUpSchema, type SignUpInput } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme/tokens';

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
    if (error) return setFormError(toAppError(error).message);
    // With email confirmation enabled there is no session yet — say so instead of pretending.
    if (!data.session) setAwaitingConfirmation(email);
  });

  if (awaitingConfirmation) {
    return <CheckEmail email={awaitingConfirmation} onChangeEmail={() => setAwaitingConfirmation(null)} />;
  }

  return (
    <AuthFrame footer={<AuthSwitch text="Have an account?" action="Sign in" onPress={() => router.back()} />}>
      <AuthMasthead
        shelf={SIGN_UP_SPOTS}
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
            label="What should we call you?"
            hint="Optional. Shown on your profile."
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
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label="Email"
            placeholder="you@example.com"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            // "username" pairs this field with the new password so iOS offers a strong password and saves both.
            textContentType="username"
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <PasswordField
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
      <Text style={styles.privacy}>Your shelf and notes are private. Only ratings you choose to share are public.</Text>
    </AuthFrame>
  );
}

/** After signing up: open Mail, resend after a short wait, or go back and fix the address. */
function CheckEmail({ email, onChangeEmail }: { email: string; onChangeEmail: () => void }) {
  const [wait, setWait] = useState(0);
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    setSending(true);
    const { error } = await requireSupabase().auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: Linking.createURL('/') },
    });
    setSending(false);
    if (error) return setNotice({ tone: 'error', text: toAppError(error).message });
    setNotice({ tone: 'info', text: 'Sent again. It can take a minute to arrive.' });
    setWait(RESEND_WAIT);
  };

  return (
    <AuthFrame footer={<AuthSwitch action="Back to sign in" onPress={() => router.back()} />}>
      <AuthMasthead
        art={<Envelope note="on its way!" />}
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
        label={wait > 0 ? `Resend in 0:${String(wait).padStart(2, '0')}` : 'Resend the link'}
        variant="secondary"
        onPress={resend}
        loading={sending}
        disabled={wait > 0}
      />
      <Text style={styles.privacy}>
        {'Nothing there? Check spam, or '}
        <Text style={styles.link} onPress={onChangeEmail} accessibilityRole="link">
          change the email
        </Text>
        .
      </Text>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  privacy: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#626262', textAlign: 'center' },
  strong: { fontFamily: fonts.semibold, color: colors.ink },
  link: { color: colors.ink, textDecorationLine: 'underline' },
});
