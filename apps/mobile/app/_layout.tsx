import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '../lib/theme';
import { BottomNav } from '../lib/BottomNav';

/**
 * Root layout: light header surface, dark status-bar icons on light
 * surfaces, native back behaviour via expo-router. The authenticated
 * bottom navigation lives below the stack and renders only for signed-in
 * users (hidden on login).
 */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: colors.page }}>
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
          <Stack.Screen name="listing/[id]" options={{ title: 'Listing' }} />
          <Stack.Screen name="login" options={{ title: 'Sign in' }} />
          <Stack.Screen name="register" options={{ title: 'Create account' }} />
          <Stack.Screen name="account" options={{ title: 'My SpaceCadet' }} />
        </Stack>
        <BottomNav />
      </View>
    </SafeAreaProvider>
  );
}
