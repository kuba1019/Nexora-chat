# NEXORA Android

This is an Android WebView wrapper for the existing NEXORA website, with an optional draggable system overlay bubble. The Android module uses the Kotlin Gradle plugin to compile its Kotlin source files.

## Build
GitHub Actions builds a debug APK on pushes to `android/**` or via Actions > Build NEXORA Android APK > Run workflow. Download the `NEXORA-Android-debug` artifact.

## Overlay
Open the app and tap **Włącz dymek**. Android will ask for permission to display over other apps. The floating N button can be dragged; tapping it opens NEXORA. A persistent Android notification provides a way to turn the bubble off.

The overlay is a launcher shortcut, not a live Messenger-style message bubble yet. Background message delivery still depends on the existing NEXORA web push setup; native push/FCM integration requires Firebase app credentials and configuration.
