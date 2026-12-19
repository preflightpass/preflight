// Guided store setup for the terminal: npx preflight-dev-mcp connect [apple|google]
// Opens the right pages, picks up the key file from Downloads, stores it privately and tests it.
// Network: only the test sign-in, straight to Apple or Google with the developer's own key.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { appRoot, loadProject } from "./project.js";
import { CONFIG_DIR, readConfig, writeConfig, testApple, fetchGoogle, googleToken, explainStoreError, appIds, GUIDE_URL } from "./stores.js";

const APPLE_PAGE = "https://appstoreconnect.apple.com/access/integrations/api";
const SHELL_PAGE = "https://shell.cloud.google.com/?show=terminal";
const PLAY_PAGE = "https://play.google.com/console";
const KEY_NAME = /^AuthKey_([A-Z0-9]{8,12})(?: ?\(\d+\)| \d+)?\.p8$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Pasted into Google Cloud Shell. One line, so the questions it asks don't swallow the rest of the paste.
// It only adds: turns on the API and makes one service account with no roles in the project.
export const CLOUD_SHELL = [
  `( set -e; echo; echo "Your Google Cloud projects:"; gcloud projects list --format="value(projectId)"`,
  `read -p "Type the project ID to use: " P; test -n "$P"`,
  `gcloud services enable androidpublisher.googleapis.com iam.googleapis.com --project="$P"`,
  `find_sa() { gcloud iam service-accounts list --project="$P" --filter="email~^preflightpass-readonly@" --format="value(email)" | head -n 1; }`,
  `E=$(find_sa)`,
  `if [ -z "$E" ]; then gcloud iam service-accounts create preflightpass-readonly --display-name="PreflightPass read-only" --project="$P"; for i in 1 2 3 4 5 6; do sleep 5; E=$(find_sa); if [ -n "$E" ]; then break; fi; done; fi`,
  `F="$HOME/preflightpass-play-key.json"; rm -f "$F"`,
  `gcloud iam service-accounts keys create "$F" --iam-account="$E" --project="$P"`,
  `cloudshell download "$F"`,
  `read -p "Click Download in the pop-up. When the file is saved, press Enter to delete this copy: " X; rm -f "$F"; echo "Done. Go back to your own terminal." )`,
].join("; ");

const readText = (f) => { try { return fs.statSync(f).size < 20000 ? fs.readFileSync(f, "utf8") : ""; } catch { return ""; } };
const isAppleKey = (f) => KEY_NAME.test(path.basename(f)) && readText(f).includes("BEGIN PRIVATE KEY");
const isGoogleKey = (f) => {
  if (!f.endsWith(".json")) return false;
  try { const j = JSON.parse(readText(f)); return j.type === "service_account" && !!j.client_email && !!j.private_key; } catch { return false; }
};

// Newest matching key in the folder that arrived after `since`.
export function findKey(dir, kind, since) {
  const ok = kind === "apple" ? isAppleKey : isGoogleKey;
  return fs.readdirSync(dir)
    .filter((n) => n.endsWith(kind === "apple" ? ".p8" : ".json"))
    .map((n) => { const f = path.join(dir, n); try { const s = fs.statSync(f); return { f, t: Math.max(s.mtimeMs, s.ctimeMs) }; } catch { return null; } })
    .filter((x) => x && x.t >= since && ok(x.f))
    .sort((a, b) => b.t - a.t)[0]?.f || null;
}

// Moves the key into ~/.preflightpass, readable only by this user. Never replaces a different key.
export function storeKey(file, name) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  const data = fs.readFileSync(file);
  const ext = path.extname(name), base = name.slice(0, -ext.length);
  let to = path.join(CONFIG_DIR, name);
  for (let i = 2; fs.existsSync(to) && path.resolve(to) !== path.resolve(file) && !fs.readFileSync(to).equals(data); i++) to = path.join(CONFIG_DIR, `${base}-${i}${ext}`);
  if (path.resolve(to) !== path.resolve(file)) {
    if (!fs.existsSync(to)) fs.writeFileSync(to, data, { mode: 0o600, flag: "wx" });
    if (!fs.readFileSync(to).equals(data)) throw new Error(`could not save the key to ${to}; your file is still at ${file}`);
    fs.unlinkSync(file);
  }
  fs.chmodSync(to, 0o600);
  return to;
}

function openPage(url) {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  try { const c = spawn(cmd, args, { stdio: "ignore", detached: true }); c.on("error", () => {}); c.unref(); } catch {}
}

const expand = (p) => path.resolve(p.trim().replace(/^(["'])(.*)\1$/, "$2").replace(/\\ /g, " ").replace(/^~(?=$|\/|\\)/, os.homedir()));

// Waits for the download, or for the developer to give the file's path.
async function waitForKey(io, kind, since) {
  const ok = kind === "apple" ? isAppleKey : isGoogleKey;
  const what = kind === "apple" ? "an AuthKey_….p8 file" : "a service account JSON key";
  let readable = true;
  try { fs.readdirSync(io.downloads); } catch { readable = false; }
  io.say(readable ? `\nWaiting for the key to appear in ${io.downloads} ...` : `\nI can't look in ${io.downloads}, so I need the file's path.`);
  for (;;) {
    const stop = new AbortController();
    let found = null;
    const timer = readable && setInterval(() => { try { found = findKey(io.downloads, kind, since); } catch {} if (found) stop.abort(); }, io.poll || 1000);
    try {
      const typed = await io.ask("Saved it somewhere else? Type its path and press Enter: ", stop.signal);
      if (!typed.trim()) continue;
      const f = expand(typed);
      if (ok(f)) return f;
      io.say(fs.existsSync(f) ? `That isn't ${what}. Keep the name it was downloaded with.` : `No file at ${f}.`);
    } catch (e) {
      if (!found) throw e;
      io.say(`\nFound ${path.basename(found)}.`);
      return found;
    } finally { clearInterval(timer); }
  }
}

async function connectApple(io) {
  io.say(`\nApp Store Connect
  1. Sign in on the page that opens. The first time, the Account Holder has to click Request Access.
  2. Under Team Keys, click Generate API Key (or +). Any name, access: Developer.
  3. Click Download next to the new key. Apple allows this only once.
  4. Keep the page open: you need the Issuer ID shown above the list.

Apple has no read-only key. This one can also upload builds and covers every app in the account, so keep it private. PreflightPass only reads with it.`);
  await io.ask("\nPress Enter to open App Store Connect: ");
  const since = Date.now() - 2000;
  io.open(APPLE_PAGE);
  io.say(`If it didn't open: ${APPLE_PAGE}\nIf the page stays blank, reload it, or go to App Store Connect > Users and Access > Integrations.`);
  const file = await waitForKey(io, "apple", since);
  const key_id = path.basename(file).match(KEY_NAME)[1];
  const key_path = storeKey(file, `AuthKey_${key_id}.p8`);
  io.say(`Moved it to ${key_path}. Key ID: ${key_id}.`);
  for (let i = 0; i < 4; i++) {
    const id = (await io.ask("Paste the Issuer ID (or just press Enter for an individual key): ")).trim();
    if (id && !UUID.test(id)) { io.say("That doesn't look like an Issuer ID. It's the long code above the keys list, like 69a6de7e-1234-47e3-e053-5b8c7c11a4d1."); continue; }
    const cfg = id ? { key_id, issuer_id: id, key_path } : { key_id, key_path };
    try {
      await testApple(cfg, io.fetch);
      writeConfig({ ...readConfig(), apple: cfg });
      io.say("App Store Connect is connected.");
      return true;
    } catch (e) { io.say(`Not connected: ${e.message}\n${explainStoreError("apple", e.message)}`); }
  }
  io.say(`Your key is safe at ${key_path}. Run "npx preflight-dev-mcp connect apple" again and type that path when it asks for the file.`);
  return false;
}

async function connectGoogle(io) {
  io.say(`\nGoogle Play, part 1 of 2: make the key
Google's browser terminal (Cloud Shell) opens. Paste the command below, press Enter and follow it.
It turns on the Google Play Android Developer API in the project you pick, then makes a separate account called preflightpass-readonly with no access to the project, and downloads its key.
No project in the list? Create one at https://console.cloud.google.com/projectcreate first.

${CLOUD_SHELL}
`);
  await io.ask("Copy the command above, then press Enter to open Cloud Shell: ");
  const since = Date.now() - 2000;
  io.open(SHELL_PAGE);
  io.say(`If it didn't open: ${SHELL_PAGE}`);
  const file = await waitForKey(io, "google", since);
  const service_account_path = storeKey(file, "play-service-account.json");
  io.say(`Moved it to ${service_account_path}.`);
  let email;
  try { ({ email } = await googleToken({ service_account_path }, io.fetch)); } catch (e) {
    io.say(`Not connected: ${e.message}\n${explainStoreError("google", e.message)}`);
    return false;
  }
  const cfg = { service_account_path, email };
  writeConfig({ ...readConfig(), google: cfg });
  io.say(`
Google Play, part 2 of 2: let it see your app
  1. In Play Console, open Users and permissions, then Invite new users.
  2. Paste this email: ${email}
  3. Under App permissions, add your app and tick only View app information (read-only).
  4. Click Invite user.`);
  await io.ask("\nPress Enter to open Play Console: ");
  io.open(PLAY_PAGE);
  io.say(`If it didn't open: ${PLAY_PAGE}`);
  await io.ask("Press Enter once you've sent the invite: ");
  if (!io.pkg) { io.say("The key works. Run sync_stores in your app's folder to check it can see the app."); return true; }
  try {
    const r = await fetchGoogle(cfg, io.pkg, io.fetch);
    io.say(r.found ? `Google Play is connected and can see ${io.pkg}.` : `The key works, but Google Play has no app called ${io.pkg} that it can see yet.`);
  } catch (e) { io.say(`The key is saved and works, but it can't see ${io.pkg} yet.\n${explainStoreError("google", e.message)}`); }
  return true;
}

export async function connect(which, io) {
  const done = [];
  for (const store of which ? [which] : ["apple", "google"]) {
    const label = store === "apple" ? "App Store Connect" : "Google Play";
    const already = readConfig()[store];
    if (!which || already) {
      const a = (await io.ask(`\n${already ? `${label} is already connected. Replace it?` : `Connect ${label}?`} (y/n) `)).trim().toLowerCase();
      if (a !== "y" && a !== "yes") continue;
    }
    if (await (store === "apple" ? connectApple : connectGoogle)(io)) done.push(label);
  }
  io.say(done.length ? `\nConnected: ${done.join(" and ")}. Now tell your AI agent, in your app's folder: "Sync my stores".` : `\nNothing new was connected. Guide: ${GUIDE_URL}`);
  return done.length > 0;
}

// AbortSignal.any needs Node 20; this package supports 18.
function either(a, b) {
  const c = new AbortController(), stop = () => c.abort();
  for (const s of [a, b]) s.aborted ? stop() : s.addEventListener("abort", stop, { once: true });
  return c.signal;
}

// Terminal entry. Returns the exit code.
export async function runConnect(args) {
  const which = args[0];
  if (args.length > 1 || (which && which !== "apple" && which !== "google")) { console.error('Use "connect", "connect apple" or "connect google".'); return 2; }
  if (!process.stdin.isTTY || !process.stdout.isTTY) { console.error("connect asks questions, so run it yourself in a terminal: npx preflight-dev-mcp connect"); return 2; }
  let pkg = null;
  try { pkg = appIds(loadProject(appRoot(process.cwd()).root)).pkg; } catch {}
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const quit = new AbortController();
  rl.on("SIGINT", () => quit.abort());
  rl.on("close", () => quit.abort());
  const io = {
    say: (t) => console.log(t), open: openPage, fetch, pkg, downloads: path.join(os.homedir(), "Downloads"),
    ask: (q, signal) => rl.question(q, { signal: signal ? either(signal, quit.signal) : quit.signal }),
  };
  console.log("PreflightPass: connect your stores\nYour keys stay on this computer, in ~/.preflightpass. Press Ctrl+C to stop at any time.");
  try { return (await connect(which, io)) ? 0 : 1; }
  catch (e) { if (quit.signal.aborted) { console.log("\nStopped."); return 1; } console.error(`\nSetup stopped: ${e.message}`); return 2; }
  finally { rl.close(); }
}
