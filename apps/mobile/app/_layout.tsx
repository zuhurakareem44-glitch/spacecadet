import { useEffect, useState } from 'react';
import { Redirect, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../lib/theme';
import { BottomNav } from '../lib/BottomNav';
import { hasOnboarded, subscribeOnboarded } from '../lib/prefs';

/**
 * Root layout: light header surface, dark status-bar icons on light
 * surfaces, native back behaviour via expo-router. The authenticated
 * bottom navigation lives below the stack and renders only for signed-in
 * users (hidden on login/register/onboarding).
 *
 * First-launch gate (LOOP-PROOF — v0.1.7 shipped a spinner/crash loop here):
 * the SecureStore flag is read exactly ONCE at cold start (empty-deps
 * effect) and the result is held in state. Navigation is declarative
 * (<Redirect>) only — never an imperative router.replace() from an
 * effect keyed on the router object, which re-fires as the router
 * identity changes during startup, thrashing navigation state until
 * the process dies ("spinner gets faster, loses state, crashes").
 * Once resolved, the flag is never re-read, so finishing onboarding
 * can never re-trigger the gate (the original retrigger bug).
 */
export default function RootLayout() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let alive = true;
    void hasOnboarded().then((done) => {
      if (alive) setOnboarded(done);
    });
    // In-session completion flips the held state false → true exactly
    // once (prefs.markOnboarded). Without this, the gate would bounce
    // the user back to /onboarding after they finish it. The listener
    // performs no navigation — the declarative <Redirect> below simply
    // stops rendering — so this cannot loop.
    const unsubscribe = subscribeOnboarded(() => {
      if (alive) setOnboarded(true);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
    // Deliberately empty deps: read once at cold start. No pathname, no
    // router — nothing here may re-fire during the app's lifetime.
  }, []);

  const needsOnboarding = onboarded === false && pathname !== '/onboarding';

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: colors.page, paddingTop: insets.top }}>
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
