// Builds a map of the app the way a reviewer meets it: screens, what each screen is for,
// the path from launch to the first useful screen, when permissions are asked,
// and what each paywall shows. Plain code reading, so the result is the same every run.

const SCREEN_EXT = /\.(tsx|jsx|ts|js)$/;

// ---------- screens ----------
function routeFromFile(file, base) {
  let r = file.slice(base.length).replace(SCREEN_EXT, "");
  r = r.replace(/\/index$/, "").replace(/^index$/, "");
  const groups = (r.match(/\(([^)]+)\)/g) || []).map((g) => g.slice(1, -1));
  r = r.split("/").filter((s) => !/^\(.+\)$/.test(s)).join("/");
  return { route: "/" + r, groups };
}

const ROLE_TESTS = [
  ["login", (f, t) => /(sign-?in|log-?in|auth|welcome|otp|verify)/i.test(f) || /secureTextEntry|signInWith(Password|Email|Otp)|signInWithEmailAndPassword|signIn\(|\.auth\.signIn|useSignIn\(|GoogleSignin\.signIn|appleAuth|AppleAuthentication\.signInAsync/.test(t)],
  ["signup", (f, t) => /(sign-?up|register|create-account)/i.test(f) || /createUserWithEmailAndPassword|\.auth\.signUp|useSignUp\(/.test(t)],
  ["onboarding", (f) => /(onboard|intro|walkthrough|get-?started|tutorial)/i.test(f)],
  ["paywall", (f, t) => (/(paywall|subscri|upgrade|premium|pricing|\bpro\b|shop|store)/i.test(f.split("/").pop()) && /purchase|priceString|localizedPrice|\bprice\b|offerings?\b|getProducts|getSubscriptions|buy\w*\(|\/\s*(month|year|week)|per (month|year|week)/i.test(t)) || /Purchases\.(purchasePackage|purchaseStoreProduct|getOfferings)|RevenueCatUI|presentPaywall|requestSubscription|requestPurchase|useIAP\(/.test(t)],
  ["settings", (f) => /(settings|profile|account|preferences)/i.test(f)],
  ["webview", (f, t) => /from ["']react-native-webview["']/.test(t)],
  ["camera", (f, t) => /<CameraView|<Camera\b|useCameraDevice|launchCameraAsync/.test(t)],
  ["chat", (f, t) => /(chat|messages|inbox|conversation)/i.test(f) || /GiftedChat|<Chat\b|<MessageList/.test(t)],
  ["feed", (f) => /(feed|explore|discover|community|posts)/i.test(f)],
];

function rolesFor(file, text) {
  return ROLE_TESTS.filter(([, test]) => test(file, text)).map(([r]) => r);
}

export function findScreens(p) {
  const files = p.sources.filter((s) => SCREEN_EXT.test(s.file) && !/\.d\.ts$/.test(s.file));
  const routerBase = p.deps["expo-router"] ? ["app/", "src/app/"].find((b) => files.some((s) => new RegExp(`^${b}_layout\\.(t|j)sx?$`).test(s.file))) : null;
  const screens = [];
  if (routerBase) {
    for (const s of files) {
      if (!s.file.startsWith(routerBase)) continue;
      const name = s.file.split("/").pop();
      if (name.startsWith("_layout") || name.startsWith("+") || /\+api\./.test(name)) continue;
      const { route, groups } = routeFromFile(s.file, routerBase);
      screens.push({ route, groups, file: s.file, roles: rolesFor(s.file, s.text) });
    }
    return { router: "expo-router", base: routerBase, screens };
  }
  // React Navigation: <Stack.Screen name="X" component={Y} /> (either order), and the static API
  // createXNavigator({ screens: { X: Y, Z: createNativeStackScreen({ screen: W }) } }).
  const reg = [];
  for (const s of files) {
    let m;
    // Each <X.Screen …> segment runs to the next screen tag; "() =>" inside props has a ">" so props can't end at the first ">".
    const segs = s.text.split(/<\w+\.Screen\b/).slice(1).map((seg) => seg.split(/\/>|<\/\w+\.Screen>/)[0].slice(0, 1500));
    for (const seg of segs) {
      m = [null, seg];
      const name = m[1].match(/name=\{?\s*["'`]([^"'`]+)["'`]/)?.[1] || m[1].match(/name=\{\s*([\w.]+)\s*\}/)?.[1];
      const comp = m[1].match(/component=\{\s*(\w+)/)?.[1] || m[1].match(/getComponent=\{\s*\(\)\s*=>\s*(?:require\([^)]*\)\.)?(\w+)/)?.[1];
      if (name && comp) reg.push({ name, component: comp, navFile: s.file });
    }
    // react-native-navigation (Wix): Navigation.registerComponent(Screens.HOME, () => Home)
    const rnn = /registerComponent\(\s*([\w.'"`-]+)\s*,\s*\(\)\s*=>\s*(?:\w+\()?(\w+)/g;
    while ((m = rnn.exec(s.text))) reg.push({ name: m[1].replace(/["'`]/g, "").split(".").pop(), component: m[2], navFile: s.file });
    if (/create\w*Navigator\(\s*\{[\s\S]*?screens\s*:/.test(s.text)) {
      const blockRe = /screens\s*:\s*\{/g;
      while ((m = blockRe.exec(s.text))) {
        let depth = 1, i = blockRe.lastIndex; const st = i;
        while (i < s.text.length && depth) { if (s.text[i] === "{") depth++; else if (s.text[i] === "}") depth--; i++; }
        const body = s.text.slice(st, i - 1);
        // top-level keys only
        let d = 0, buf = "";
        const entries = [];
        for (const ch of body) { if ("({[".includes(ch)) d++; if (")}]".includes(ch)) d--; if (ch === "," && d === 0) { entries.push(buf); buf = ""; } else buf += ch; }
        entries.push(buf);
        for (const e of entries) {
          const k = e.match(/^\s*["']?(\w+)["']?\s*:\s*([\s\S]*)$/); if (!k) continue;
          const comp = k[2].match(/screen\s*:\s*(\w+)/)?.[1] || k[2].match(/^\s*(\w+)\s*$/)?.[1];
          if (comp && !/^(true|false|null|undefined)$/.test(comp)) reg.push({ name: k[1], component: comp, navFile: s.file });
        }
      }
    }
  }
  const resolveFile = (fromFile, spec) => {
    if (!spec.startsWith(".")) return null;
    const base = fromFile.split("/").slice(0, -1).concat(spec.split("/")).reduce((acc, part) => (part === ".." ? acc.slice(0, -1) : part === "." ? acc : [...acc, part]), []).join("/");
    return files.find((s) => s.file === base || new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(/index)?\\.(t|j)sx?$`).test(s.file)) || null;
  };
  const locate = (ident, navFile, hops = 0) => {
    const nav = files.find((s) => s.file === navFile);
    if (nav && hops < 3) {
      const imp = nav.text.match(new RegExp(`import\\s+${ident}\\s+from\\s+["'\`]([^"'\`]+)["'\`]`)) || nav.text.match(new RegExp(`import\\s*\\{[^}]*\\b${ident}\\b[^}]*\\}\\s*from\\s+["'\`]([^"'\`]+)["'\`]`));
      if (imp) { const f = resolveFile(navFile, imp[1]); if (f) return f; }
      const wrap = nav.text.match(new RegExp(`const\\s+${ident}\\b[^=]*=\\s*(?:\\w+\\()?\\s*(\\w+)`));
      if (wrap && wrap[1] !== ident) return locate(wrap[1], navFile, hops + 1);
    }
    return files.find((s) => new RegExp(`(function|class)\\s+${ident}\\b|const\\s+${ident}\\s*[:=]\\s*(\\([^)]*\\)|\\w+)\\s*=>`).test(s.text)) || null;
  };
  const seenRoute = new Set();
  for (const r of reg) {
    if (seenRoute.has(r.name + r.navFile)) continue; seenRoute.add(r.name + r.navFile);
    const def = locate(r.component, r.navFile);
    const file = def ? def.file : r.navFile;
    screens.push({ route: r.name, groups: [], file, roles: rolesFor(file + " " + r.name, def ? def.text : "") });
  }
  return { router: reg.length ? "react-navigation" : "unknown", base: null, screens };
}

// ---------- launch path ----------
const REDIRECT = /<Redirect\s+href=\{?["'`]([^"'`]+)["'`]|router\.(replace|push)\(\s*["'`]([^"'`]+)["'`]|navigation\.(replace|navigate|reset)\(\s*["'`]?([\w/-]+)/g;

function redirectsIn(text) {
  const out = []; let m; REDIRECT.lastIndex = 0;
  while ((m = REDIRECT.exec(text))) out.push(m[1] || m[3] || m[5]);
  return out;
}

export function launchPath(p, map) {
  const byFile = (f) => p.sources.find((s) => s.file === f);
  const steps = [];
  if (map.router === "expo-router") {
    const rootLayout = byFile(`${map.base}_layout.tsx`) || byFile(`${map.base}_layout.jsx`) || byFile(`${map.base}_layout.js`) || byFile(`${map.base}_layout.ts`);
    const entry = map.screens.find((s) => s.route === "/") || null;
    const gate = [];
    for (const src of [rootLayout, entry && byFile(entry.file)].filter(Boolean)) {
      const hits = redirectsIn(src.text);
      const guarded = /(session|user|isSignedIn|isLoggedIn|authenticated|token|currentUser)/.test(src.text);
      for (const h of hits) gate.push({ from: src.file, to: h, guarded });
      const protectedGuard = /Stack\.Protected\s+guard=/.test(src.text);
      if (protectedGuard) gate.push({ from: src.file, to: "(protected routes)", guarded: true });
    }
    steps.push({ step: "App opens", file: rootLayout?.file || null });
    const toLogin = gate.find((g) => /(sign|log|auth|welcome|onboard|intro)/i.test(g.to));
    if (toLogin) steps.push({ step: `Sends people without an account to ${toLogin.to}`, file: toLogin.from });
    const onboarding = map.screens.find((s) => s.roles.includes("onboarding"));
    if (onboarding) steps.push({ step: `Onboarding at ${onboarding.route}`, file: onboarding.file });
    if (entry) steps.push({ step: `First real screen: ${entry.route}`, file: entry.file });
    const loginWall = !!toLogin && /(sign|log|auth|welcome)/i.test(toLogin.to);
    const guest = p.sources.some((s) => /(continue as guest|skip for now|guestMode|signInAnonymously|anonymous)/i.test(s.text));
    return { steps, loginWall, guest, gate };
  }
  // React Navigation: only call it a wall when the navigator starts on a sign-in screen, or switches on a signed-in check.
  const gate = [];
  for (const s of p.sources) {
    if (!/\.Screen\b|createStackNavigator|createNativeStackNavigator/.test(s.text)) continue;
    const init = s.text.match(/initialRouteName\s*[=:]\s*\{?\s*["'`]?([\w./-]*(login|signin|sign-in|auth|welcome)[\w./-]*)/i);
    if (init) gate.push({ from: s.file, to: init[1], guarded: false });
    if (/\b(isSignedIn|isLoggedIn|isAuthenticated|userToken|session|currentUser|user)\s*\?[\s\S]{0,400}name=["'](\w*(Login|SignIn|Auth|Welcome)\w*)["']|!\s*(isSignedIn|isLoggedIn|isAuthenticated|userToken|session|currentUser|user)\s*\?[\s\S]{0,200}name=["'](\w*(Login|SignIn|Auth|Welcome)\w*)/.test(s.text)) gate.push({ from: s.file, to: "sign-in (when signed out)", guarded: true });
  }
  const guest = p.sources.some((s) => /(continue as guest|skip for now|guestMode|signInAnonymously)/i.test(s.text));
  if (gate.length) steps.push({ step: `Sends people without an account to ${gate[0].to}`, file: gate[0].from });
  return { steps, loginWall: gate.length > 0, guest, gate };
}

// ---------- permission timing ----------
const PERMISSION_CALLS = [
  [/requestCameraPermissionsAsync\(|requestCameraPermission\(|Camera\.requestCameraPermission\(|useCameraPermissions\(/, "camera"],
  [/requestMediaLibraryPermissionsAsync\(|MediaLibrary\.requestPermissionsAsync\(|MediaLibrary\.usePermissions\(/, "photos"],
  [/requestForegroundPermissionsAsync|requestBackgroundPermissionsAsync|Geolocation\.requestAuthorization/, "location"],
  [/Notifications\.requestPermissionsAsync|requestPermission\(\)\s*;?\s*$|messaging\(\)\.requestPermission/, "notifications"],
  [/requestTrackingPermissionsAsync|requestTrackingPermission\b/, "tracking"],
  [/Contacts\.requestPermissionsAsync/, "contacts"],
  [/requestRecordingPermissionsAsync|Audio\.requestPermissionsAsync|requestMicrophonePermission/, "microphone"],
  [/Calendar\.requestCalendarPermissionsAsync/, "calendar"],
  [/PermissionsAndroid\.request(Multiple)?\(/, "android permission"],
  [/\brequest\(PERMISSIONS\./, "permission"],
];

// Walks back from a line to find what encloses it: a useEffect (runs when the screen opens),
// an event handler (runs on a tap), or the module top level.
function enclosing(lines, idx) {
  let depth = 0;
  for (let i = idx; i >= 0 && i > idx - 120; i--) {
    const line = lines[i];
    for (let c = line.length - 1; c >= 0; c--) {
      const ch = line[c];
      if (ch === "}") depth++;
      else if (ch === "{") {
        if (depth > 0) { depth--; continue; }
        const head = lines.slice(Math.max(0, i - 2), i + 1).join(" ");
        if (/useEffect\s*\(|useFocusEffect\s*\(|componentDidMount|useLayoutEffect\s*\(/.test(head)) return { timing: "on screen open" };
        if (/\bon[A-Z]\w*\s*=\s*\{\s*(async\s*)?\(/.test(lines[i])) return { timing: "on tap" };
        const fn = lines[i].match(/(?:const|let)\s+(\w+)\s*=\s*(?:useCallback\(\s*)?(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::\s*[^=]+)?=>/) || lines[i].match(/function\s+(\w+)\s*\(/) || lines[i].match(/^\s*(?:async\s+)?(\w+)\s*\([^)]*\)\s*(?::[^{]+)?\{\s*$/);
        if (fn && !/^(if|for|while|switch|catch|return)$/.test(fn[1])) return { fn: fn[1] };
      }
    }
  }
  return { timing: "unknown" };
}

// Decides when a named function runs: wired to a tap handler, called from an effect, or elsewhere.
function timingOfFunction(name, text) {
  const esc = name.replace(/[$]/g, "\\$");
  if (new RegExp(`on[A-Z]\\w*\\s*=\\s*\\{\\s*(${esc}\\b|\\(?[^)]*\\)?\\s*=>\\s*\\{?\\s*(void\\s+|await\\s+)?${esc}\\()`).test(text)) return "on tap";
  const effects = text.match(/use(Layout|Focus)?Effect\s*\(([\s\S]*?)\}\s*,\s*\[/g) || [];
  if (effects.some((e) => new RegExp(`\\b${esc}\\(`).test(e))) return "on screen open";
  return `in ${name}()`;
}

function handlesDenial(lines, idx) {
  // A helper that returns the result leaves the "denied" case to its caller.
  if (/\breturn\b/.test(lines[idx]) || /^\s*return\s+\w+\s*;?\s*$/m.test(lines.slice(idx + 1, idx + 4).join("\n"))) return true;
  const after = lines.slice(idx, idx + 18).join("\n");
  return /granted|denied|blocked|canAskAgain|openSettings|NEVER_ASK_AGAIN/i.test(after);
}

export function permissionTiming(p, map) {
  const launchFiles = new Set();
  if (map.base) for (const s of p.sources) if (s.file.startsWith(map.base) && /^_layout\./.test(s.file.slice(map.base.length))) launchFiles.add(s.file);
  const entry = map.screens.find((s) => s.route === "/");
  if (entry) launchFiles.add(entry.file);
  for (const s of p.sources) if (/^(src\/)?App\.(t|j)sx?$/.test(s.file)) launchFiles.add(s.file);

  const out = [];
  for (const s of p.sources) {
    if (!/\.(t|j)sx?$/.test(s.file)) continue;
    const lines = s.text.split("\n");
    lines.forEach((line, i) => {
      for (const [re, what] of PERMISSION_CALLS) {
        if (!re.test(line) || /^\s*(\/\/|\*|import)/.test(line)) continue;
        let timing;
        if (/use(Camera|Media)?Permissions\(/.test(line)) timing = "hook (check where it is requested)";
        else { const e = enclosing(lines, i); timing = e.timing || timingOfFunction(e.fn, s.text); }
        if (timing === "on screen open" && launchFiles.has(s.file)) timing = "at launch";
        // A camera, scanner or map screen asking on open is in context: the person just chose to open it.
        const KIND_FILE = { camera: /camera|scan|qr|barcode|capture/i, photos: /photo|gallery|picker|media/i, location: /map|location|nearby|gps/i, microphone: /record|voice|audio|mic/i, contacts: /contact|invite|friends/i };
        if (timing === "on screen open" && KIND_FILE[what]?.test(s.file.split("/").pop())) timing = "on opening its own screen";
        out.push({ what, file: s.file, line: i + 1, text: line.trim().slice(0, 140), timing, handlesDenial: handlesDenial(lines, i) });
        break;
      }
    });
  }
  return out;
}

// ---------- paywalls ----------
export function paywalls(p, map) {
  const files = map.screens.filter((s) => s.roles.includes("paywall")).map((s) => s.file);
  for (const s of p.sources) if (/(paywall|Paywall)/.test(s.file.split("/").pop()) && /\.(t|j)sx$/.test(s.file) && !files.includes(s.file)) files.push(s.file);
  // Flutter and native screens: files named like a paywall that show purchase or price code.
  if (p.framework === "flutter" || p.framework === "native") for (const s of p.sources) {
    if (!/\.(dart|swift|kt|java)$/.test(s.file) || files.includes(s.file)) continue;
    const name = s.file.split("/").pop();
    if ((/paywall/i.test(name) || (/(subscri|upgrade|premium|pro_?(page|screen|view)|Pro(View|Screen|Page))/i.test(name) && /purchase|priceString|displayPrice|formattedPrice|localizedPrice|Product\.products|getOfferings|SubscriptionStoreView|BillingClient/.test(s.text))) && /Widget\s+build\(|var\s+body\s*:\s*some\s+View|UIViewController|@Composable|setContentView|onCreateView/.test(s.text)) files.push(s.file);
  }
  return files.map((f) => {
    const t = p.sources.find((s) => s.file === f)?.text || "";
    return {
      file: f,
      ui: /<[A-Z]\w*[\s/>]/.test(t) || (!/\.(t|j)sx?$/.test(f) && /Widget\s+build\(|var\s+body\s*:\s*some\s+View|UIViewController|@Composable|setContentView|onCreateView/.test(t)),
      // RevenueCat's PaywallView is hosted; an app's own screen that happens to be called PaywallView isn't.
      hosted: /RevenueCatUI|presentPaywall|<Paywall\b|Superwall|PaywallFooterView|presentPaywallIfNeeded|SubscriptionStoreView/.test(t) || (/PaywallView\b/.test(t) && !/(struct|class|func|fun|object)\s+PaywallView\b/.test(t)),
      price: /priceString|localizedPrice|displayPrice|formattedPrice|\.price\b|pricePerMonth|\$\d|€\d|£\d/.test(t),
      period: /(per |\/\s?)(week|month|year|wk|mo|yr)|weekly|monthly|yearly|annual|subscriptionPeriod|periodUnit|billingPeriod/i.test(t),
      terms: /terms of (use|service)|\bEULA\b|stdeula|\/terms|TERMS_URL|termsUrl|\.terms\b/i.test(t),
      privacy: /privacy/i.test(t),
      restore: /restorePurchases|restoreTransactions|restore purchases|getAvailablePurchases|Restore/i.test(t),
      close: /router\.back\(|navigation\.goBack\(|onClose|onDismiss|dismiss\(|Navigator\.(of\([^)]*\)\.)?pop\(|context\.pop\(|\.popBackStack\(|\bfinish\(\)|Icons\.close|xmark|"Not now"|'Not now'|["'`>](Not now|Skip|Maybe later|Close|Continue with free)["'`<]|name=["'`](close|x)["'`]|accessibilityLabel=["'`]Close/i.test(t),
      trial: /free trial|try (it )?free|\d+[- ]day(s)? free/i.test(t),
    };
  });
}

// ---------- WebView share ----------
export function webviewShare(map) {
  const total = map.screens.length;
  const web = map.screens.filter((s) => s.roles.includes("webview"));
  return { total, web: web.map((s) => s.file), share: total ? web.length / total : 0, entryIsWeb: web.some((s) => s.route === "/") };
}

export function buildAppMap(p) {
  const map = findScreens(p);
  return {
    ...map,
    launch: launchPath(p, map),
    permissions: permissionTiming(p, map),
    paywalls: paywalls(p, map),
    webview: webviewShare(map),
    accountDeletion: p.sources.find((s) => /delete (my )?account|deleteAccount(?!From)|(?<![a-z])deleteUser\(|\.auth\.admin\.deleteUser|account deletion/i.test(s.text))?.file || null,
  };
}

export function describeAppMap(m) {
  const L = [];
  L.push(`Navigation: ${m.router}${m.base ? ` (screens in ${m.base})` : ""} · ${m.screens.length} screens`);
  const byRole = {};
  m.screens.forEach((s) => s.roles.forEach((r) => (byRole[r] = byRole[r] || []).push(s.route)));
  Object.entries(byRole).forEach(([r, list]) => L.push(`- ${r}: ${list.slice(0, 6).join(", ")}${list.length > 6 ? ` and ${list.length - 6} more` : ""}`));
  return L.join("\n");
}
