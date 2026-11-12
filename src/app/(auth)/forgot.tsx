import { zodResolver } from '@hookform/resolvers/zod';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text } from 'react-native';
import { z } from 'zod';

import { AuthFrame, AuthMasthead, canOpenMail, openMail } from '@/components/auth-frame';
import { Envelope } from '@/components/envelope';
import { Button, IconButton, Notice, TextField } from '@/components/ui';
import { signInSchema } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { requireSupabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme/tokens';

const forgotSchema = signInSchema.pick({ email: true });
type ForgotInput = z.infer<typeof forgotSchema>;

/**
 * Forgot password: we email a link that opens Set a new password in the app
 * (app/reset-password.tsx). The answer is the same whether or not the address has an
 * account, so this screen can't be used to find out who uses Beauty Shelf.
 */
export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<ForgotInput>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: params.email ?? '' },
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: Linking.createURL('/reset-password'),
    });
    // Only a network or rate-limit problem is worth showing; "no such user" is never revealed.
    if (error && (error.status === 429 || /network|fetch/i.test(error.message))) return setFormError(toAppError(error).message);
    setSentTo(email);
  });

  return (
    <AuthFrame>
      <IconButton icon="back" onPress={() => goBack('/')} accessibilityLabel="Back" />
      {sentTo ? (
        <>
          <AuthMasthead
            art={<Envelope />}
            title="Check your email"
            body={
              <>
                {'If there’s an account for '}
                <Text style={styles.strong}>{sentTo}</Text>
                {', a link to set a new password is on its way.'}
              </>
            }
          />
          {canOpenMail ? <Button label="Open Mail" onPress={openMail} /> : null}
          <Button label="Use a different email" variant="plain" onPress={() => setSentTo(null)} />
        </>
      ) : (
        <>
          <AuthMasthead title="Forgot your password?" body="Enter your email and we’ll send you a link to set a new one." />
          {formError ? <Notice>{formError}</Notice> : null}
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
                autoComplete="email"
                keyboardType="email-address"
                textContentType="username"
                autoFocus={!params.email}
                returnKeyType="send"
                onSubmitEditing={() => onSubmit()}
              />
            )}
          />
          <Button label="Send the link" onPress={onSubmit} loading={formState.isSubmitting} />
        </>
      )}
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  strong: { fontFamily: fonts.semibold, color: colors.ink },
});
