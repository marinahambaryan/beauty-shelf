import * as Linking from 'expo-linking';

import { authMessage, resetLinkProblem } from './errors';
import { requireSupabase } from './supabase';

/** Emails a link that opens Set a new password. Returns what to say if it didn't go, else null. */
export async function sendResetLink(email: string): Promise<string | null> {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: Linking.createURL('/reset-password'),
  });
  return resetLinkProblem(error);
}

/** Sends the sign-up confirmation again. Returns what to say if it didn't go, else null. */
export async function resendConfirmation(email: string): Promise<string | null> {
  const { error } = await requireSupabase().auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: Linking.createURL('/') },
  });
  return error ? authMessage(error) : null;
}
