// Builds the review packet: what the App Review person reads before and during review.
// The idea: most rejections come from the reviewer's first minutes, so prepare the reviewer.
import { hasDep, grep } from "./project.js";
import { scan } from "./scan.js";

const IAP = ["react-native-purchases", "react-native-purchases-ui", "expo-iap", "react-native-iap", "@superwall/react-native-superwall"];
const AI = ["openai", "@anthropic-ai/sdk", "@google/generative-ai", "@google/genai", "ai", "@ai-sdk/openai", "groq-sdk"];
const AUTH = ["@react-native-firebase/auth", "firebase", "@supabase/supabase-js", "@clerk/clerk-expo", "aws-amplify", "expo-auth-session", "@react-native-google-signin/google-signin", "react-native-auth0"];

const PERMS = [
  [["expo-camera", "react-native-vision-camera"], "Camera"],
  [["expo-image-picker", "react-native-image-picker", "expo-media-library"], "Photos"],
  [["expo-location", "react-native-geolocation-service", "@react-native-community/geolocation"], "Location"],
  [["expo-contacts", "react-native-contacts"], "Contacts"],
  [["expo-audio", "expo-av", "@react-native-voice/voice"], "Microphone"],
  [["expo-notifications", "@react-native-firebase/messaging", "react-native-onesignal"], "Notifications"],
  [["expo-tracking-transparency"], "Tracking (ATT)"],
  [["expo-local-authentication"], "Face ID"],
];

export function reviewPacket(root, input = {}) {
  const { project, findings } = scan(root);
  const name = input.app_name || project.expo?.name || project.pkg.name || "[App name]";
  const hasIap = hasDep(project, ...IAP).length > 0;
  const hasAi = hasDep(project, ...AI).length > 0 || grep(project, /api\.openai\.com|api\.anthropic\.com/, { limit: 1 }).length > 0;
  const hasAuth = hasDep(project, ...AUTH).length > 0;
  const perms = PERMS.filter(([deps]) => hasDep(project, ...deps).length).map(([, label]) => label);
  const blockers = findings.filter((f) => f.severity === "blocker");
  const todo = (s) => `[${s}]`;

  const L = [];
  L.push(`# Review packet: ${name}`);
  if (blockers.length) {
    L.push(`> Fix the ${blockers.length} blocker(s) from scan_project before submitting: ${[...new Set(blockers.map((b) => b.title))].join("; ")}.`);
  }
  L.push("");
  L.push("## 1. App Review notes (paste into App Store Connect > App Review Information > Notes)");
  L.push("");
  L.push(`${name} ${input.purpose || todo("one sentence: what the app does and for whom")}.`);
  L.push("");
  if (hasAuth) {
    L.push("Demo account (data already loaded):");
    L.push(`- Email: ${input.demo_email || todo("demo email")}`);
    L.push(`- Password: ${input.demo_password || todo("demo password")}`);
    if (grep(project, /(otp|verification code|signInWithOtp)/i, { limit: 1 }).length) {
      L.push(`- Login code for this account: ${input.demo_code || todo("fixed test code")}`);
    }
    L.push("");
  }
  L.push("How to see the main feature in under a minute:");
  const steps = input.core_steps?.length ? input.core_steps : [todo("step 1, e.g. Tap Add on the home screen"), todo("step 2"), todo("step 3: what the reviewer should see")];
  steps.forEach((s, i) => L.push(`${i + 1}. ${s}`));
  L.push("");
  if (hasIap) {
    L.push("In-app purchases:");
    L.push(`- Where: ${input.paywall_path || todo("how to open the paywall, e.g. Settings > Upgrade")}`);
    L.push(`- What it unlocks: ${input.paid_features || todo("list of paid features")}`);
    L.push("- All products are attached to this version and use Apple in-app purchase. Terms of Use and Privacy Policy links are on the paywall.");
    L.push("");
  }
  if (hasAi) {
    L.push("AI features:");
    L.push(`- Provider: ${input.ai_provider || todo("e.g. OpenAI")}. What is sent: ${input.ai_data || todo("e.g. the text the user types; no account data")}.`);
    L.push(`- Consent screen: ${input.ai_consent_path || todo("where it appears, and how to see it again (e.g. Settings > AI data sharing)")}.`);
    L.push("- AI output is filtered and users can report content.");
    L.push("");
  }
  if (perms.length) {
    L.push(`Permissions asked: ${perms.join(", ")}. Each is requested only when the related feature is used.`);
    L.push("");
  }
  L.push(`What makes this app different from similar apps: ${input.unique || todo("2 or 3 concrete features, not adjectives")}.`);
  L.push("");
  L.push("A screen recording of the full flow is attached.");
  L.push("");
  L.push("## 2. Before you press Submit");
  const checks = [
    "The first screen after launch shows the core feature (or one tap away), not a long onboarding.",
    "Screenshots show real app screens, and every feature in the description exists in this build.",
    "Privacy Policy URL is set in App Store Connect and opens.",
    "App Privacy answers (App Store) and Data safety form (Google Play) match the SDKs in this build.",
  ];
  if (hasAuth) checks.push("Demo account logs in on a fresh install and shows data, not an empty dashboard.", "Delete account works and removes the account on the server.");
  if (hasIap) checks.push("Paid Apps Agreement is active; each product has price, localized name, review screenshot, and is attached to this version.", "Purchases load on a real device in sandbox, including iPad if the app runs there.", "App Store description includes a Terms of Use (EULA) link.");
  if (hasAi) checks.push("The AI consent screen appears before the first request and can be found again later.");
  checks.forEach((c) => L.push(`- [ ] ${c}`));
  L.push("");
  L.push("## 3. Recording script (60 to 90 seconds, on a real device)");
  const rec = ["Fresh install, open the app."];
  if (hasAuth) rec.push("Sign in with the demo account.");
  if (hasAi) rec.push("Show the AI consent screen and tap Agree.");
  rec.push("Do the main feature from start to finish.");
  if (perms.length) rec.push(`Show each permission prompt (${perms.join(", ")}) appearing when its feature is used.`);
  if (hasIap) rec.push("Open the paywall, show prices and Terms/Privacy links, then cancel.");
  if (hasAuth) rec.push("Open settings and show where Delete account is.");
  rec.forEach((r, i) => L.push(`${i + 1}. ${r}`));
  L.push("");
  if (project.framework !== "unknown") {
    L.push("## 4. Google Play (if you publish there)");
    L.push("- App access: same demo account in Play Console > App content > App access.");
    L.push("- Data safety: declare what your SDKs collect (see scan_project notes).");
    if (hasAuth) L.push("- Account deletion: add a web link where users can request deletion.");
    L.push("- New personal accounts: 12 testers opted in for 14 days in a closed test, and they must actually use the app.");
  }
  return L.join("\n");
}
