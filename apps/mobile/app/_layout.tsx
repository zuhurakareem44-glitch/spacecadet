import { useEffect, useRef, useState } from 'react';
import { Redirect, Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '../lib/theme';
import { BottomNav } from '../lib/BottomNav';
import { hasOnboarded } from '../lib/prefs';

/**
 * Root layout: light header surface, dark status-bar icons on light
 * surfaces, native back behaviour via expo-router. The authenticated
 * bottom navigation lives below the stack and renders only for signed-in
 * users (hidden on login/register/onboarding).
 *
 * First-launch gate: until onboarding is completed (SecureStore flag),
 * every route redirects to /onboarding. Once done, the flag short-circuits
 * and returning users never see it again.
 */
export default function RootLayout() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  // Once the gate has decided "onboarded", never re-read the flag: the
  // permission dialog pauses the JS thread on Android, and re-checking on
  // every route change raced the SecureStore write from the onboarding
  // last page — re-showing onboarding a second time right after allowing
  // notifications. The flag is still re-read once at cold start.
  const onboardedRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (onboardedRef.current === true) return;
    let alive = true;
    void hasOnboarded().then((done) => {
      if (!alive) return;
      onboardedRef.current = done;
      setOnboarded(done);
      if (!done) router.replace('/onboarding');
    });
    return () => {
      alive = false;
    };
    // Cold start / initial route only — deliberately NOT on pathname.
  }, [router]);

  const needsOnboarding = onboarded === false && pathname !== '/onboarding';

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: colors.page }}>
        {needsOnboarding ? <Redirect href="/onboarding" /> : null}
        {onboarded === null ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <Stack
            screenOptions={{
              // ONE header system: the native stack header is hidden on
              // every screen (it duplicated each screen's own in-page
              // heading — e.g. "Saved listings" twice stacked). Screens
              // render their own heading; back navigation for pushed
              // screens is provided in-page where needed.
              headerShown: false,
              contentStyle: { backgroundColor: colors.page },
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="listing/[id]" />
            <Stack.Screen name="login" />
            <Stack.Screen name="register" />
            <Stack.Screen name="saved" />
            <Stack.Screen name="activity" />
            <Stack.Screen name="messages/index" />
            <Stack.Screen name="messages/[id]" />
            <Stack.Screen name="account" />
          </Stack>
        )}
        <BottomNav />
      </View>
    </SafeAreaProvider>
  );
}
