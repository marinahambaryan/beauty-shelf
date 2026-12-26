import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { GlobalToast } from '@/components/global-toast';
import { AppText, Screen } from '@/components/ui';
import { onCutoutSaved } from '@/data/cutout';
import { keys } from '@/data/queries';
import { AuthProvider, useAuth } from '@/lib/auth';
import { reportFailure, retryRead } from '@/lib/connectivity';
import { env } from '@/lib/env';
import { useAccountCache } from '@/lib/query-persist';
import { supabase } from '@/lib/supabase';
import { tellUnseenFailures } from '@/lib/unseen-failures';
import { fontAssets } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Keeps native tab switches and stack transitions on the ground colour instead of flashing white.
const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.ink,
    background: colors.ground,
    card: colors.ground,
    text: colors.ink,
    border: colors.rule,
  },
};

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // Any network failure switches the app to offline until the server answers (D39).
        queryCache: new QueryCache({ onError: reportFailure }),
        mutationCache: new MutationCache({ onError: reportFailure }),
        defaultOptions: {
          // Offline reads pause on the saved copy instead of showing an error.
          queries: { retry: retryRead, staleTime: 30_000 },
          // Writes are never queued or replayed: offline, they fail and say nothing was saved.
          mutations: { retry: 0, networkMode: 'always' },
        },
      }),
  );
  // A save that fails after its page was left is still said.
  useEffect(() => tellUnseenFailures(queryClient), [queryClient]);
  // A cut-out finished in the background (D85): show it.
  useEffect(() => onCutoutSaved(() => void queryClient.invalidateQueries({ queryKey: keys.library })), [queryClient]);
  // The web loads the fonts first; iOS and Android have them built in, so this is ready at once (D109).
  // If the font fails to load, carry on with the system face rather than a blank app.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const fontsReady = fontsLoaded || Boolean(fontError);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <StatusBar style="dark" />
        {!fontsReady ? null : 'missing' in env ? (
          <SetupRequired missing={env.missing} />
        ) : (
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <RootNavigator />
              <GlobalToast />
            </AuthProvider>
          </QueryClientProvider>
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * Where a fresh sign-in lands: Profile while the library is empty (that's where "Add a product"
 * is), Home once there's something in it. Opening the app with a saved sign-in keeps its route.
 */
async function landAfterSignIn() {
  if (!supabase) return;
  const { count, error } = await supabase.from('library_items').select('id', { count: 'exact', head: true });
  router.replace(!error && count === 0 ? '/(tabs)/profile' : '/(tabs)/(home)');
}

function RootNavigator() {
  const { session, ready } = useAuth();
  const userId = session?.user.id ?? null;
  const cacheReady = useAccountCache(userId);
  // The link in the Forgot password email signs you in just to set a new password: stay there.
  const resetting = usePathname() === '/reset-password';

  // undefined until auth is ready; the first value is the sign-in restored at launch.
  const lastUser = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!ready) return;
    const before = lastUser.current;
    lastUser.current = userId;
    if (before === undefined || !userId || before === userId) return;
    if (!resetting) void landAfterSignIn();
  }, [ready, userId, resetting]);

  useEffect(() => {
    if (ready && cacheReady) SplashScreen.hideAsync().catch(() => {});
  }, [ready, cacheReady]);
  // That page doesn't use the saved copy, and closing it here would open its link a second time.
  if (!ready || (!cacheReady && !resetting)) return null;

  const signedIn = Boolean(session);
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add/index" />
        <Stack.Screen name="add/[productId]" />
        <Stack.Screen name="add/manual" />
        <Stack.Screen name="add/photo" />
        <Stack.Screen name="add/find-online" />
        <Stack.Screen name="add/link" options={{ presentation: 'modal' }} />
        <Stack.Screen name="item/[id]" />
        <Stack.Screen name="review/[productId]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="reviews/[productId]" />
        <Stack.Screen name="shelf" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="archived" />
        <Stack.Screen name="spares" />
        <Stack.Screen name="diary" />
        <Stack.Screen name="collection/[id]" />
        <Stack.Screen name="collection/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="collection/add" options={{ presentation: 'modal' }} />
        <Stack.Screen name="collection/pick" options={{ presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      {/* Opened from the Forgot password email, signed in or not. */}
      <Stack.Screen name="reset-password" />
    </Stack>
  );
}

function SetupRequired({ missing }: { missing: string[] }) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  return (
    <Screen contentStyle={{ paddingTop: 64 }}>
      <AppText variant="title">Setup needed</AppText>
      <AppText>Beauty Shelf can’t reach its backend because these environment variables are missing:</AppText>
      <AppText variant="bodySoft" selectable>
        {missing.join('\n')}
      </AppText>
      <AppText>Copy .env.example to .env.local, add your Supabase URL and anon key, then restart Expo.</AppText>
    </Screen>
  );
}
