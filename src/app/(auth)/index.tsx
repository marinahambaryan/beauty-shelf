import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AuthFrame, AuthMasthead, AuthSwitch } from '@/components/auth-frame';
import { AUTH_SPOTS } from '@/components/empty-shelf';
import { Button, Notice, PasswordField, TextAction, TextField } from '@/components/ui';
import { signInSchema, type SignInInput } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';

/** Sign in: the shelf from the first screen, email and password, and a way back in if you forgot. */
export default function SignInScreen() {
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState, getValues } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const { error } = await requireSupabase().auth.signInWithPassword(values);
    // On success the auth listener swaps the navigator to the signed-in area.
    if (error) setFormError(toAppError(error).message);
  });

  return (
    <AuthFrame footer={<AuthSwitch text="New here?" action="Create an account" onPress={() => router.push('/sign-up')} />}>
      <AuthMasthead shelf={AUTH_SPOTS} note="your shelf, your notes" title="Welcome back" body="Sign in to see your shelf." />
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
            returnKeyType="next"
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <PasswordField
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
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  forgot: { alignItems: 'flex-end', marginTop: -space.md },
});
