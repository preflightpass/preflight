// The same SDK under its Flutter, iOS (CocoaPods / Swift Package) and Android (Gradle) names.
// hasDep() looks these up, so a check written for the React Native package also sees the others,
// and reports the name the app really uses.
const F = (...n) => n; // Flutter pub packages
const I = (...n) => n; // iOS pods, Swift packages and their products
const A = (...n) => n; // Android Gradle group:artifact

export const EQUIVALENTS = {
  // Purchases
  "react-native-purchases": [...F("purchases_flutter"), ...I("RevenueCat", "purchases-ios", "purchases-ios-spm"), ...A("com.revenuecat.purchases:purchases")],
  "react-native-purchases-ui": [...F("purchases_ui_flutter"), ...I("RevenueCatUI"), ...A("com.revenuecat.purchases:purchases-ui")],
  "react-native-iap": [...F("in_app_purchase", "flutter_inapp_purchase"), ...A("com.android.billingclient:billing", "com.android.billingclient:billing-ktx")],
  "@superwall/react-native-superwall": [...F("superwallkit_flutter"), ...I("SuperwallKit", "Superwall-iOS"), ...A("com.superwall.sdk:superwall-android")],
  "react-native-adapty": [...F("adapty_flutter"), ...I("Adapty", "AdaptyUI", "AdaptySDK-iOS"), ...A("io.adapty:android-sdk")],
  "@stripe/stripe-react-native": [...F("flutter_stripe"), ...I("Stripe", "StripePaymentSheet", "stripe-ios", "stripe-ios-spm"), ...A("com.stripe:stripe-android", "com.stripe:paymentsheet")],

  // Sign-in
  "@react-native-firebase/auth": [...F("firebase_auth"), ...I("FirebaseAuth", "Firebase/Auth"), ...A("com.google.firebase:firebase-auth")],
  "@supabase/supabase-js": [...F("supabase_flutter", "supabase"), ...I("Supabase", "supabase-swift"), ...A("io.github.jan-tennert.supabase:auth-kt", "io.github.jan-tennert.supabase:gotrue-kt")],
  "aws-amplify": [...F("amplify_auth_cognito"), ...I("AWSCognitoAuthPlugin"), ...A("com.amplifyframework:aws-auth-cognito")],
  "@react-native-google-signin/google-signin": [...F("google_sign_in"), ...I("GoogleSignIn", "GoogleSignIn-iOS"), ...A("com.google.android.gms:play-services-auth", "com.google.android.libraries.identity.googleid:googleid")],
  "react-native-fbsdk-next": [...F("flutter_facebook_auth"), ...I("FBSDKLoginKit", "FacebookLogin"), ...A("com.facebook.android:facebook-login", "com.facebook.android:facebook-android-sdk")],
  "expo-auth-session": [...F("flutter_appauth", "flutter_web_auth_2"), ...I("AppAuth", "AppAuth-iOS"), ...A("net.openid:appauth")],
  "react-native-auth0": [...F("auth0_flutter"), ...I("Auth0", "Auth0.swift"), ...A("com.auth0.android:auth0")],
  "@clerk/clerk-expo": [...F("clerk_flutter"), ...I("Clerk", "clerk-ios"), ...A("com.clerk:clerk-android")],
  "expo-apple-authentication": [...F("sign_in_with_apple", "the_apple_sign_in")],

  // Ads, attribution and analytics
  "react-native-google-mobile-ads": [...F("google_mobile_ads"), ...I("Google-Mobile-Ads-SDK", "GoogleMobileAds", "swift-package-manager-google-mobile-ads"), ...A("com.google.android.gms:play-services-ads", "com.google.android.gms:play-services-ads-lite")],
  "react-native-applovin-max": [...F("applovin_max"), ...I("AppLovinSDK"), ...A("com.applovin:applovin-sdk")],
  "react-native-unity-ads": [...F("unity_ads_plugin"), ...I("UnityAds"), ...A("com.unity3d.ads:unity-ads")],
  "react-native-ironsource-mediation": [...F("ironsource_mediation"), ...I("IronSourceSDK"), ...A("com.ironsource.sdk:mediationsdk")],
  "react-native-fbads": [...F("facebook_audience_network"), ...I("FBAudienceNetwork"), ...A("com.facebook.android:audience-network-sdk")],
  "react-native-appsflyer": [...F("appsflyer_sdk"), ...I("AppsFlyerFramework", "AppsFlyerLib"), ...A("com.appsflyer:af-android-sdk")],
  "react-native-adjust": [...F("adjust_sdk"), ...I("Adjust", "AdjustSdk"), ...A("com.adjust.sdk:adjust-android")],
  "react-native-branch": [...F("flutter_branch_sdk"), ...I("BranchSDK", "Branch", "ios-branch-sdk-spm"), ...A("io.branch.sdk.android:library")],
  "expo-tracking-transparency": [...F("app_tracking_transparency")],
  "@react-native-firebase/analytics": [...F("firebase_analytics"), ...I("FirebaseAnalytics", "Firebase/Analytics"), ...A("com.google.firebase:firebase-analytics")],
  "@react-native-firebase/crashlytics": [...F("firebase_crashlytics"), ...I("FirebaseCrashlytics", "Firebase/Crashlytics"), ...A("com.google.firebase:firebase-crashlytics")],
  "@react-native-firebase/messaging": [...F("firebase_messaging"), ...I("FirebaseMessaging", "Firebase/Messaging"), ...A("com.google.firebase:firebase-messaging")],
  "@sentry/react-native": [...F("sentry_flutter"), ...I("Sentry", "sentry-cocoa"), ...A("io.sentry:sentry-android")],
  "@bugsnag/react-native": [...F("bugsnag_flutter"), ...I("Bugsnag", "bugsnag-cocoa"), ...A("com.bugsnag:bugsnag-android")],
  "mixpanel-react-native": [...F("mixpanel_flutter"), ...I("Mixpanel", "Mixpanel-swift", "mixpanel-swift"), ...A("com.mixpanel.android:mixpanel-android")],
  "@amplitude/analytics-react-native": [...F("amplitude_flutter"), ...I("AmplitudeSwift", "Amplitude", "Amplitude-Swift"), ...A("com.amplitude:analytics-android", "com.amplitude:android-sdk")],
  "posthog-react-native": [...F("posthog_flutter"), ...I("PostHog", "posthog-ios"), ...A("com.posthog:posthog-android")],
  "react-native-onesignal": [...F("onesignal_flutter"), ...I("OneSignalFramework", "OneSignalXCFramework", "OneSignal"), ...A("com.onesignal:OneSignal")],

  // AI
  "openai": [...F("dart_openai", "openai_dart"), ...I("OpenAI"), ...A("com.aallam.openai:openai-client")],
  "@anthropic-ai/sdk": [...F("anthropic_sdk_dart"), ...I("SwiftAnthropic")],
  "@google/generative-ai": [...F("google_generative_ai", "firebase_vertexai", "firebase_ai"), ...I("GoogleGenerativeAI", "generative-ai-swift", "FirebaseVertexAI", "FirebaseAI"), ...A("com.google.ai.client.generativeai:generativeai", "com.google.firebase:firebase-vertexai", "com.google.firebase:firebase-ai")],

  // Chat and calls
  "stream-chat-expo": [...F("stream_chat_flutter", "stream_chat"), ...I("StreamChat", "StreamChatUI", "StreamChatSwiftUI", "stream-chat-swift"), ...A("io.getstream:stream-chat-android-client", "io.getstream:stream-chat-android-compose", "io.getstream:stream-chat-android-ui-components")],
  "@sendbird/chat": [...F("sendbird_chat_sdk"), ...I("SendbirdChatSDK", "SendBirdSDK"), ...A("com.sendbird.sdk:sendbird-chat")],
  "react-native-gifted-chat": [...F("flutter_chat_ui", "dash_chat_2")],
  "react-native-agora": [...F("agora_rtc_engine"), ...I("AgoraRtcEngine_iOS"), ...A("io.agora.rtc:full-sdk")],
  "@cometchat/chat-sdk-react-native": [...F("cometchat_sdk", "cometchat_chat_uikit"), ...I("CometChatSDK"), ...A("com.cometchat:chat-sdk-android")],

  // Device features
  "expo-location": [...F("geolocator", "location"), ...A("com.google.android.gms:play-services-location")],
  "react-native-background-geolocation": [...F("flutter_background_geolocation")],
  "react-native-health": [...F("health")],
  "react-native-health-connect": [...F("health"), ...A("androidx.health.connect:connect-client")],
  "ethers": [...F("web3dart", "walletconnect_flutter_v2", "reown_appkit"), ...I("web3swift", "web3.swift", "WalletConnectSwiftV2", "reown-swift"), ...A("org.web3j:core", "com.reown:appkit")],
  "expo-camera": [...F("camera", "mobile_scanner", "camerawesome")],
  "expo-image-picker": [...F("image_picker", "wechat_assets_picker")],
  "expo-media-library": [...F("photo_manager")],
  "expo-contacts": [...F("flutter_contacts", "contacts_service", "fast_contacts")],
  "expo-audio": [...F("record", "flutter_sound")],
  "@react-native-voice/voice": [...F("speech_to_text")],
  "expo-calendar": [...F("device_calendar")],
  "expo-local-authentication": [...F("local_auth")],
  "expo-notifications": [...F("firebase_messaging", "onesignal_flutter")],
  "react-native-webview": [...F("webview_flutter", "flutter_inappwebview")],
};

// Several React Native names share one set of equivalents.
for (const [rn, same] of [["react-native-iap", "expo-iap"], ["react-native-auth0", "@auth0/auth0-react-native"], ["expo-apple-authentication", "@invertase/react-native-apple-authentication"],
  ["expo-tracking-transparency", "react-native-tracking-transparency"], ["openai", "@ai-sdk/openai"], ["@google/generative-ai", "@google/genai"], ["stream-chat-expo", "stream-chat-react-native"], ["stream-chat-expo", "stream-chat"],
  ["expo-location", "react-native-geolocation-service"], ["expo-location", "@react-native-community/geolocation"], ["react-native-health", "@kingstinct/react-native-healthkit"], ["react-native-health-connect", "expo-health-connect"],
  ["ethers", "web3"], ["ethers", "viem"], ["ethers", "@solana/web3.js"], ["ethers", "@walletconnect/react-native-dapp"], ["ethers", "@reown/appkit-react-native"],
  ["expo-camera", "react-native-vision-camera"], ["expo-camera", "react-native-camera"], ["expo-image-picker", "react-native-image-picker"], ["expo-image-picker", "react-native-image-crop-picker"],
  ["expo-contacts", "react-native-contacts"], ["expo-audio", "expo-av"], ["expo-audio", "react-native-audio-recorder-player"], ["expo-calendar", "react-native-calendar-events"], ["expo-local-authentication", "react-native-biometrics"],
  ["@react-native-firebase/messaging", "onesignal-expo-plugin"], ["@sentry/react-native", "sentry-expo"], ["@bugsnag/react-native", "@bugsnag/expo"],
  ["@react-native-firebase/analytics", "expo-firebase-analytics"], ["@superwall/react-native-superwall", "expo-superwall"], ["@sendbird/chat", "@sendbird/uikit-react-native"]]) {
  if (rn !== same && !EQUIVALENTS[same]) EQUIVALENTS[same] = EQUIVALENTS[rn];
}
// expo-av is mostly playback, so its equivalents are recorders only: the microphone check still looks for recording code.
