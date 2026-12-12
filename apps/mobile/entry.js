// Metro entry shim — the JS entry point of the installed app.
//
// History: this file used to `export * from 'expo-router/entry'` to forward
// to Expo Router's real entry in the hoisted pnpm store. That forwarding was
// fragile on Windows: Gradle's BundleHermesCTask relativizes --entry-file
// against the project root, and any resolution failure here produced an
// empty/missing bundle — the APK installed fine but white-screened/crashed
// on launch ("Application ... has stopped" / blank screen) because no JS
// ever registered the "main" component.
//
// Fix: import Expo Router's entry for its side effect (it registers the
// root component via expo-router/entry-classic) and re-export nothing.
// Metro resolves 'expo-router/entry' relative to THIS file inside
// apps/mobile, so the Windows relative-path trap in build.gradle no longer
// applies, and the app boots regardless of which physical path Gradle
// hands Metro.
import 'expo-router/entry';
