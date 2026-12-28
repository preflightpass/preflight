// Works out what kind of app this is, so rules only run where they apply
// and the report can explain its reasoning.
import { hasDep, grep } from "./project.js";

export const DEPS = {
  auth: ["@react-native-firebase/auth", "firebase", "@supabase/supabase-js", "@clerk/clerk-expo", "aws-amplify", "@aws-amplify/auth", "expo-auth-session", "@react-native-google-signin/google-signin", "react-native-fbsdk-next", "@auth0/auth0-react-native", "react-native-auth0", "appwrite"],
  thirdPartyLogin: ["@react-native-google-signin/google-signin", "react-native-fbsdk-next", "expo-auth-session", "@clerk/clerk-expo", "react-native-auth0", "@auth0/auth0-react-native"],
  iap: ["react-native-purchases", "react-native-purchases-ui", "expo-iap", "react-native-iap", "@superwall/react-native-superwall", "expo-in-app-purchases", "react-native-adapty"],
  ads: ["react-native-google-mobile-ads", "react-native-fbads", "react-native-applovin-max", "react-native-unity-ads", "react-native-ironsource-mediation"],
  tracking: ["facebook_app_events", "FBSDKCoreKit", "FacebookCore", "com.facebook.android:facebook-core", "react-native-fbsdk-next", "react-native-appsflyer", "react-native-adjust", "react-native-google-mobile-ads", "react-native-branch", "react-native-applovin-max"],
  ai: ["openai", "@anthropic-ai/sdk", "@google/generative-ai", "@google/genai", "ai", "@ai-sdk/openai", "groq-sdk", "@mistralai/mistralai", "replicate", "@fal-ai/client"],
  chat: ["stream-chat", "stream-chat-expo", "stream-chat-react-native", "@sendbird/chat", "@sendbird/uikit-react-native", "react-native-gifted-chat", "@cometchat/chat-sdk-react-native", "react-native-agora", "twilio-chat"],
  location: ["expo-location", "react-native-geolocation-service", "@react-native-community/geolocation", "react-native-background-geolocation"],
  health: ["react-native-health", "@kingstinct/react-native-healthkit", "react-native-health-connect", "expo-health-connect"],
  crypto: ["ethers", "web3", "@walletconnect/react-native-dapp", "@reown/appkit-react-native", "@solana/web3.js", "viem"],
};

function semver(v) {
  if (!v) return null;
  const m = String(v).match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  return m ? { major: +m[1], minor: +m[2], patch: +(m[3] || 0), raw: v } : null;
}

export function detectProfile(p) {
  const has = (k) => hasDep(p, ...DEPS[k]).length > 0;
  const cfg = p.appConfigText || "";
  const expoPlatforms = (cfg.match(/["']?platforms["']?\s*:\s*\[([^\]]*)\]/) || [])[1];
  let ios = true, android = true;
  if (expoPlatforms) {
    ios = /ios/.test(expoPlatforms);
    android = /android/.test(expoPlatforms);
  } else if (["native", "react-native", "flutter"].includes(p.framework)) {
    ios = !!p.infoPlist || !!(p.framework === "native" && p.pbxproj) || p.sources.some((s) => s.file.startsWith("ios/"));
    android = !!p.manifest || p.gradle.length > 0;
    if (!ios && !android) { ios = true; android = true; }
  }

  // User content: chat SDKs, or code that creates posts/comments/messages others can see.
  const ugcSdk = hasDep(p, ...DEPS.chat);
  const ugcCode = grep(p, /(collection|from|table)\(\s*["'`](posts|comments|messages|chats|feed|reviews|stories)["'`]/i, { limit: 3 });
  const aiImage = grep(p, /images\/generations|dall-?e|stable-?diffusion|flux|text-to-image|generateImage/i, { limit: 2 });
  const shares = grep(p, /(Share\.share|expo-sharing|shareAsync|publish(Post|ToFeed)|createPost|postToFeed)/, { limit: 2 });
  const nativeCode = p.framework === "native" || p.framework === "flutter";
  const code = (re) => nativeCode && grep(p, re, { limit: 1, code: true }).length > 0;
  // Flutter and native SDKs are only listed when the app adds them on purpose, so the dependency is enough.
  const declared = (list) => hasDep(p, ...list).some((d) => typeof d === "string" && p.depFrom?.[d] && p.depFrom[d] !== "package.json");

  return {
    ios,
    android,
    expoSdk: semver(p.deps["expo"]),
    reactNative: semver(p.deps["react-native"]),
    auth: has("auth") || p.sources.some((s) => /(sign[-_]?in|log[-_]?in)/i.test(s.file.split("/").pop()) && /secureTextEntry|password|obscureText|SecureField|isSecureTextEntry|PasswordVisualTransformation/i.test(s.text)),
    // Generic OAuth libraries sign in to many kinds of account (often the app's own), so they aren't "Google or Facebook login".
    thirdPartyLogin: hasDep(p, ...DEPS.thirdPartyLogin).filter((d) => !["flutter_appauth", "flutter_web_auth_2", "AppAuth", "AppAuth-iOS", "net.openid:appauth"].includes(d)),
    // Native iOS apps can sell with StoreKit itself, with no SDK.
    iap: has("iap") || code(/\bProduct\.products\(for:|SKProductsRequest\(|SKPaymentQueue\.default\(\)\.add\(|\.purchase\(options:|SubscriptionStoreView\(/),
    subscriptions: (has("iap") || code(/\bProduct\.products\(for:|SKProductsRequest\(|SubscriptionStoreView\(/)) && grep(p, /\$rc_(monthly|annual|weekly|six_month|three_month|lifetime)|PACKAGE_TYPE\.(MONTHLY|ANNUAL|WEEKLY|SIX_MONTH|THREE_MONTH)|PackageType\.(monthly|annual|weekly|sixMonth|threeMonth)|SubscriptionStoreView|\.subscription\b|subscriptionPeriod|auto-?renew|\bper (week|month|year)\b|\/\s?(week|month|year|mo|yr)\b|free trial|requestSubscription|subscription(s)? (plan|group)|\b(monthly|yearly|annual|weekly) (plan|subscription)/i, { limit: 1, code: true }).length > 0,
    hostedPaywall: hasDep(p, "react-native-purchases-ui").length > 0,
    ads: has("ads"),
    tracking: hasDep(p, ...DEPS.tracking),
    // A dependency alone isn't enough for AI (the "ai" package is often only in scripts or tests): it must be imported.
    ai: declared(DEPS.ai) || hasDep(p, ...DEPS.ai).some((d) => grep(p, new RegExp(`from\\s+["'\`]${d.replace(/[/.]/g, "\\$&")}["'\`]|require\\(["'\`]${d.replace(/[/.]/g, "\\$&")}["'\`]\\)`), { limit: 1, server: true }).length > 0) || grep(p, /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.groq\.com|openrouter\.ai/, { limit: 1, server: true }).length > 0,
    aiOnServer: grep(p, /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.groq\.com|openrouter\.ai/, { limit: 1 }).length === 0,
    ugc: { sdk: ugcSdk, code: ugcCode, aiImage, shares, likely: ugcSdk.length > 0 || ugcCode.length > 0 },
    location: has("location") || code(/CLLocationManager\(\)|FusedLocationProviderClient|LocationServices\.getFusedLocationProviderClient/),
    health: has("health") || code(/HKHealthStore\(\)|HealthConnectClient\.getOrCreate/),
    crypto: has("crypto"),
    // Native and Flutter: the Xcode project's device family includes iPad (2).
    tablet: /supportsTablet["']?\s*:\s*true/.test(cfg) || (nativeCode && /TARGETED_DEVICE_FAMILY = "?[\d,]*2/.test(p.pbxproj?.text || "")),
    name: p.expo?.name || p.pkg.name || p.appName || null,
  };
}

export function describeProfile(pr, project) {
  const yes = [];
  if (pr.auth) yes.push("accounts / sign-in");
  if (pr.iap) yes.push("in-app purchases");
  if (pr.ads) yes.push("ads");
  if (pr.ai) yes.push("AI features");
  if (pr.ugc.likely) yes.push("user content or chat");
  if (pr.location) yes.push("location");
  if (pr.health) yes.push("health data");
  if (pr.crypto) yes.push("crypto");
  const stores = [pr.ios && "App Store", pr.android && "Google Play"].filter(Boolean).join(" + ");
  const fw = project.framework === "expo" && pr.expoSdk ? `Expo SDK ${pr.expoSdk.major}` : project.framework === "flutter" ? "Flutter" : project.framework === "native" ? [pr.ios && "native iOS", pr.android && "native Android"].filter(Boolean).join(" + ") : project.framework;
  return `${pr.name || "App"} · ${fw}${pr.reactNative ? ` · React Native ${pr.reactNative.major}.${pr.reactNative.minor}` : ""} · targets ${stores}${yes.length ? ` · uses ${yes.join(", ")}` : ""}`;
}
