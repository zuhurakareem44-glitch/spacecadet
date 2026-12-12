import { useEffect, useState } from 'react';
import { Redirect, Stack, usePathname } from 'expo-router';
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

  useEffect(() => {
    let alive = true;
    void hasOnboarded().then((done) => {
      if (alive) setOnboarded(done);
    });
    return () => {
      alive = false;
    };
  }, [pathname]);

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
              headerStyle: { backgroundColor: colors.surface },
              headerShadowVisible: false,
              headerTintColor: colors.text,
              headerTitleStyle: { fontWeight: '700', color: colors.text },
              contentStyle: { backgroundColor: colors.page },
            }}
          >
            <Stack.Screen name="index" options={{ title: 'SpaceCadet' }} />
            <Stack.Screen name="onboarding" options={{ headerShown: false }} />
            <Stack.Screen name="listing/[id]" options={{ title: 'Listing' }} />
            <Stack.Screen name="login" options={{ title: 'Sign in' }} />
            <Stack.Screen name="register" options={{ title: 'Create account' }} />
            <Stack.Screen name="saved" options={{ title: 'Saved listings' }} />
            <Stack.Screen name="activity" options={{ title: 'Activity' }} />
            <Stack.Screen name="messages/index" options={{ title: 'Messages' }} />
            <Stack.Screen name="messages/[id]" options={{ title: 'Conversation' }} />
            <Stack.Screen name="account" options={{ title: 'Profile' }} />
          </Stack>
        )}
        <BottomNav />
      </View>
    </SafeAreaProvider>
  );
}
