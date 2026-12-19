// Maps rejection text from Apple or Google to what it usually means and what to do next.
// The advice comes from patterns seen in real rejections; it is guidance, not a guarantee.

// Which code checks relate to each rejection reason, so a past rejection can raise their priority.
export const RULES_FOR = {
  "2.1": ["dev-urls", "hardcoded-unlock", "placeholder-content", "review-demo-account", "ipad-review", "paywall-no-exit", "login-first"],
  "2.1(b)": ["restore-purchases", "subscription-disclosures", "paywall-price"],
  "2.1-info": ["review-demo-account"],
  "2.3": ["placeholder-content", "app-name"],
  "3.1.1": ["external-payments", "hardcoded-unlock", "restore-purchases"],
  "3.1.2": ["subscription-disclosures", "paywall-price", "restore-purchases"],
  "4.2": ["web-wrapper"],
  "4.8": ["sign-in-with-apple"],
  "5.1.1": ["ios-purpose-strings", "account-deletion", "privacy-policy-link", "permission-timing", "permission-denied-path", "login-first", "location-always"],
  "5.1.2": ["tracking-att", "ai-data-consent"],
  "play-data-safety": ["data-safety-sdks", "android-ad-id"],
  "play-prominent-disclosure": ["location-always", "android-sensitive-permissions"],
  "play-target-api": ["android-target-sdk", "android-16kb"],
};

export const GUIDELINES = [
  {
    id: "2.1", match: /\b2\.1(\(a\))?\b|app completeness|performance - app completeness/i, store: "apple",
    name: "App Completeness",
    means: "The reviewer hit a crash, a bug, a broken link, placeholder content, or couldn't log in.",
    check: ["Install the exact build you submitted on a real device with the latest iOS and go through every screen.", "Log in with the demo account from your review notes and confirm it has data in it.", "Look at the reviewer's attached screenshot or crash log in App Store Connect."],
    reply: "Name the device and OS you tested on, what you fixed, and where the reviewer can see it.",
    resubmit: "Send a new build if code changed; reply only if it was a misunderstanding.",
  },
  {
    id: "2.1(b)", match: /2\.1\(b\)|in-app purchase products have not been submitted|not submitted (for review )?with the binary/i, store: "apple",
    name: "In-App Purchase not reviewable",
    means: "Your in-app purchases weren't attached to this version, failed to load, or are missing review info.",
    check: ["Paid Apps Agreement is active in App Store Connect > Business.", "Each product has a review screenshot, price, localized name and description, and status Ready to Submit.", "For your first purchase, attach it to the app version on the version page before submitting.", "Products load on a real device in sandbox, including iPad if the app supports it."],
    reply: "Give UTC timestamps, device, OS and any StoreKit error if you couldn't reproduce it.",
    resubmit: "New build only if code changed; otherwise fix the configuration and resubmit the same build with products attached.",
  },
  {
    id: "2.1-info", match: /information needed/i, store: "apple",
    name: "Information Needed",
    means: "Apple wants answers or a recording before reviewing further.",
    check: ["Answer every numbered item they asked, in the same order.", "Record the screen on a physical device if they asked for a video."],
    reply: "Reply with a numbered list that matches their questions one to one.",
    resubmit: "If there's no answer within about a week after a complete reply, developers often get things moving by submitting a new build.",
  },
  {
    id: "2.3", match: /\b2\.3(\.\d+)?\b|accurate metadata/i, store: "apple",
    name: "Accurate Metadata",
    means: "Screenshots, description, name or keywords don't match the app, or mention other platforms or prices.",
    check: ["Screenshots show the real app UI, not only marketing art.", "No mention of Android, other stores, or prices in the description or screenshots.", "Features in the description exist in this build."],
    reply: "Usually no reply needed; fix the metadata.",
    resubmit: "Metadata-only fixes don't need a new build.",
  },
  {
    id: "3.1.1", match: /\b3\.1\.1\b|payments - in-app purchase/i, store: "apple",
    name: "Payments - In-App Purchase",
    means: "Digital content or features are sold or unlocked without Apple's in-app purchase, or you link to outside payment.",
    check: ["Remove web checkout links and web pricing from the iOS build.", "Unlock codes and subscriptions for digital features must go through IAP."],
    reply: "If you sell physical goods or real-world services, say so plainly with an example.",
    resubmit: "New build.",
  },
  {
    id: "3.1.2", match: /\b3\.1\.2(\(c\))?\b|subscriptions?.*(eula|terms of use)|functional link to the terms/i, store: "apple",
    name: "Payments - Subscriptions",
    means: "Required subscription info is missing from the paywall or from App Store metadata.",
    check: ["Paywall shows each plan's title, length, price, and working Terms and Privacy links.", "Billed price is at least as clear as any free trial.", "App Store description contains a Terms of Use (EULA) link, or a custom EULA is set in App Information.", "Privacy Policy URL field is filled in App Store Connect.", "Subscriptions actually load during review (sandbox, iPad)."],
    reply: "List where each required item is, with a screenshot of the paywall.",
    resubmit: "Metadata fixes: no new build. Paywall fixes: new build.",
  },
  {
    id: "4.2", match: /\b4\.2(\.\d+)?\b|minimum functionality/i, store: "apple",
    name: "Minimum Functionality",
    means: "The reviewer thinks the app is too simple, a website in a wrapper, or not useful enough as an app.",
    check: ["What does the first minute show? Lead with the core feature, not onboarding.", "List features that only work as an app (offline, device features, notifications with real value).", "Screenshots should show the core feature."],
    reply: "Explain concretely what the app does, who uses it, and what the website can't do. A short screen recording helps.",
    resubmit: "If you add real functionality, new build. Don't bolt on unrelated native features.",
  },
  {
    id: "4.3", match: /\b4\.3(\([ab]\))?\b|design - spam|spam/i, store: "apple",
    name: "Spam",
    means: "4.3(a): the app looks too similar to others (or to your own other apps). 4.3(b): it's in a saturated category with nothing distinctive.",
    check: ["Do you have several similar apps or bundle IDs? Merge them.", "Was it built from a template others also use? Change concept, UI and metadata, not just colors.", "Do the first minute and the screenshots show what is unique?"],
    reply: "Don't just claim it's unique; show it. Quote their sentence, then list the specific features no similar app has and where to find them, with a recording.",
    resubmit: "Usually needs real changes and a new build. If you strongly disagree, appeal to the App Review Board with evidence.",
  },
  {
    id: "4.8", match: /\b4\.8\b|login services|sign in with apple/i, store: "apple",
    name: "Login Services",
    means: "You offer third-party login (Google, Facebook) without an equivalent privacy-focused option.",
    check: ["Add Sign in with Apple with equal prominence."],
    reply: "Not usually needed.",
    resubmit: "New build.",
  },
  {
    id: "5.1.1", match: /\b5\.1\.1(\([ivx]+\))?\b|data collection and storage|account deletion|purpose string/i, store: "apple",
    name: "Privacy - Data Collection",
    means: "Missing privacy policy, vague permission text, account creation without deletion, or asking for data you don't need.",
    check: ["Privacy policy linked in App Store Connect and inside the app.", "Each permission text says what and why with an example.", "In-app account deletion that really deletes on the server.", "Don't require login or personal data for features that don't need it."],
    reply: "Say where each fix is and how to reach it.",
    resubmit: "New build for code changes.",
  },
  {
    id: "5.1.2", match: /\b5\.1\.2(\([ivx]+\))?\b|data use and sharing|third-party ai|app tracking transparency/i, store: "apple",
    name: "Privacy - Data Use and Sharing",
    means: "Data goes to third parties (AI providers, ad networks) without disclosure and consent, or tracking happens without ATT.",
    check: ["Consent screen before sending data to an AI provider, naming the provider.", "ATT prompt if any SDK tracks; App Privacy answers match the SDKs.", "Tell the reviewer exactly where the consent screen appears; reviewers have missed screens shown only once."],
    reply: "Give the exact path to the consent screen and how to reset it to see it again.",
    resubmit: "New build.",
  },
  {
    id: "play-data-safety", match: /invalid data safety form|data safety section/i, store: "google",
    name: "Invalid Data safety form",
    means: "Google detected data leaving the device that your Data safety form doesn't declare, often from an SDK named in the email.",
    check: ["Look up the SDK listed under \"Possible SDKs\" and declare the data types it collects.", "Update or remove SDKs you don't need.", "Make sure the privacy policy matches."],
    reply: "Usually no reply; update the form and submit.",
    resubmit: "Update the form; send a new build only if you removed an SDK.",
  },
  {
    id: "play-prominent-disclosure", match: /prominent disclosure/i, store: "google",
    name: "Prominent disclosure missing",
    means: "The app collects sensitive data (installed apps, location, contacts) without an in-app disclosure and consent before collecting.",
    check: ["Show a full-screen disclosure in normal app flow, before the permission or collection, with Accept and Decline.", "Match it in the Data safety form."],
    reply: "Not usually needed.",
    resubmit: "New build. Watch the deadline in the warning email; removal can follow within days.",
  },
  {
    id: "play-production-access", match: /production access|more testing|testers did not|insufficient engagement/i, store: "google",
    name: "Production access denied",
    means: "Your closed test didn't prove that real people used the app over the 14 days.",
    check: ["At least 12 testers opted in continuously for 14 days, and actually opening the app.", "Push one or two updates during the test based on feedback.", "Answer the questionnaire with specifics: where testers came from, what they found, what you changed."],
    reply: "In the new application, quote real tester feedback and the fixes it led to.",
    resubmit: "Run another 14-day closed test with engaged testers.",
  },
  {
    id: "play-target-api", match: /target api level|targetsdk|api level 3\d/i, store: "google",
    name: "Target API level",
    means: "Your build targets an older Android version than Play currently accepts.",
    check: ["Raise targetSdk to the required level (36 since 31 Aug 2026).", "An extension may be available from the Play Console notification."],
    reply: "None.",
    resubmit: "New build.",
  },
  {
    id: "play-policy-generic", match: /policy violation|not compliant with (the )?google play|issue found/i, store: "google",
    name: "Google Play policy issue",
    means: "A specific Play policy was flagged; the email names it under \"Issue found\".",
    check: ["Read the policy named in the email and every version code listed.", "Fix all listed issues before resubmitting; Google may not list every violation."],
    reply: "Appeal only if you believe it's an error, with evidence.",
    resubmit: "Don't republish until fixed.",
  },
];

// reply: false leaves out the reply advice and draft (Ship Pass and Pro).
export function explain(text, { previous = [], reply = true } = {}) {
  const hits = GUIDELINES.filter((g) => g.match.test(text));
  // More specific entries win over generic ones.
  let matched = hits;
  if (hits.some((h) => h.id === "2.1(b)")) matched = matched.filter((h) => h.id !== "2.1");
  if (hits.length > 1) matched = matched.filter((h) => h.id !== "play-policy-generic");

  const lines = [];
  if (!matched.length) {
    lines.push("No known guideline matched this text. Paste the full message including the guideline number line (e.g. \"Guideline 4.3(a) - Design - Spam\").");
    return { text: lines.join("\n"), ids: [] };
  }
  lines.push(`# Rejection breakdown`);
  matched.forEach((g, i) => {
    lines.push(`## ${i + 1}. ${g.store === "apple" ? "Apple" : "Google Play"} ${g.id.startsWith("play") ? "" : g.id + " "}${g.name}`);
    lines.push(`What it usually means: ${g.means}`);
    lines.push("Check:");
    g.check.forEach((c) => lines.push(`- ${c}`));
    if (reply) lines.push(`How to reply: ${g.reply}`);
    lines.push(`Resubmit: ${g.resubmit}`);
    lines.push("");
  });

  // Flag a new reason that wasn't in earlier rounds.
  const prevIds = new Set(previous);
  const newOnes = matched.filter((g) => prevIds.size && !prevIds.has(g.id));
  if (newOnes.length) {
    lines.push(`Note: ${newOnes.map((g) => g.id).join(", ")} wasn't cited in earlier rounds. Point that out politely in your reply and ask which change triggered it.`);
    lines.push("");
  }

  if (!reply) return { text: lines.join("\n").trimEnd(), ids: matched.map((g) => g.id) };

  // Reply skeleton: quote each reviewer sentence, then what changed.
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 30 && !/^(dear|hello|hi|best regards|thank you|guideline\s+\d)/i.test(s)).slice(0, 6);
  lines.push("## Reply draft");
  lines.push("Hello App Review team,");
  lines.push("Thank you for the review. Here is what we changed, point by point:");
  sentences.forEach((s, i) => {
    lines.push(`${i + 1}. You wrote: "${s.length > 220 ? s.slice(0, 220) + "..." : s}"`);
    lines.push(`   What we changed: [describe the fix]. Where to see it: [screen and steps].`);
  });
  lines.push("A screen recording on [device, OS] is attached showing each change.");
  lines.push("Demo account: [email] / [password] (data preloaded).");
  lines.push("Thank you for your time.");
  return { text: lines.join("\n"), ids: matched.map((g) => g.id) };
}
