PreflightPass checks your code without any accounts, so connecting your stores is optional. Once connected, the readiness report reads what's in App Store Connect and Play Console (your listing text, review notes, age rating, privacy URL, in-app purchases and testing tracks) instead of asking you about them. You can connect one store, both, or neither.

## Safe by design

- PreflightPass only reads. It never changes or publishes anything in your stores.
- The Google Play key below is read-only, so it can't change anything even if someone else gets it.
- Apple has no read-only key. The **Developer** key we suggest can also do things like upload builds, and a team key covers every app in your account. Keep the file private, and revoke it in App Store Connect if you stop using it.
- Keys stay on your computer. PreflightPass saves only the path to each key file, in `~/.preflightpass/stores.json`. It talks straight to Apple and Google, and only when you ask it to sync.
- You never type your Apple ID or Google password into PreflightPass or a chat.
- Give Claude the key's file path. Never paste the file's contents into a chat.

## Quick setup (recommended)

Open a terminal in your app's folder and run:

```
npx -y preflight-dev-mcp connect
```

It asks which store you want to connect and takes you through it. To go straight to one store, add `apple` or `google` to the end.

### Google Play

1. The command opens Google's browser terminal and shows you one line to paste there. Paste it, press Enter and choose a project.
2. Click **Download** when Google offers the key file. PreflightPass finds it in your Downloads folder, moves it to `~/.preflightpass` and tests it.
3. In Play Console, go to **Users and permissions → Invite new users** and paste the email the command shows you. Add your app with **View app information (read-only)** only, then send the invite.

The line you paste turns on the Google Play Android Developer API and makes a separate account called `preflightpass-readonly`. It gives that account no access to your Google Cloud project.

### App Store Connect

1. The command opens the API keys page. Click **Generate API Key**, give it any name and choose **Developer** access.
2. Click **Download**. PreflightPass finds the file, moves it to `~/.preflightpass` and reads the Key ID from its name.
3. Copy the **Issuer ID** from above the list of keys and paste it into the terminal.

When it says you're connected, tell your AI agent "Sync my stores" in your app's folder. If you'd rather do each step yourself, use the manual steps below.

## Google Play by hand (about 10 minutes)

Google Play uses a **service account**: a robot user that you invite to Play Console with read-only access.

### 1. Pick a Google Cloud project

Open [Google Cloud Console](https://console.cloud.google.com) and choose a project from the picker at the top. **An existing project is fine.** You don't need a new one, and nothing else in the project is touched. If Google won't let you create a project, you've probably hit your project limit, so use an old one.

### 2. Turn on the Play API

In that project, go to **APIs & Services → Library**, search for **Google Play Android Developer API** and click **Enable**. If it says "Manage" instead, it's already on.

### 3. Create the service account

Go to **IAM & Admin → Service Accounts → Create service account**. Name it `preflightpass-readonly` and click **Done**. Skip the optional "grant access" steps. You'll give it Play access in Play Console later.

If you already have a service account that uploads builds (for example for EAS Submit or fastlane), don't reuse it, because that one can publish releases. With a separate read-only account, PreflightPass can never change your app.

### 4. Download its JSON key

Click the new service account, open the **Keys** tab, then **Add key → Create new key → JSON**. A `.json` file downloads.

[[NOTE]] If Google says "Service account key creation is disabled", an organization policy blocks keys. Google turns this on by default for Google Workspace organizations created since May 2024. Either use a project under your personal Google account, or ask your Workspace admin to allow keys for this one project (the policy is called "Disable service account key creation").

### 5. Invite it to Play Console

1. Copy the service account's email from the Service Accounts page. It ends in `iam.gserviceaccount.com`.
2. In [Play Console](https://play.google.com/console), go to **Users and permissions → Invite new users** and paste the email.
3. Open **App permissions → Add app**, pick your app and tick only **View app information (read-only)**. Leave Account permissions off.
4. Click **Invite user**. There's nothing to accept: service accounts join straight away.

### 6. Move the key somewhere safe

Keep it outside your app's project so it can never be committed:

```
mkdir -p ~/.preflightpass
mv ~/Downloads/your-key-file.json ~/.preflightpass/play-service-account.json
chmod 600 ~/.preflightpass/play-service-account.json
```

### 7. Connect and sync

In Claude Code (or any MCP client), open your app's folder and say:

```
Connect my Google Play: service account at ~/.preflightpass/play-service-account.json
Sync my stores
Is my app ready for Google Play?
```

## App Store Connect by hand (about 5 minutes)

Apple uses an **API key**: a `.p8` file with a Key ID.

1. In App Store Connect, go to **Users and Access → Integrations → App Store Connect API**. The first time, the Account Holder has to click **Request Access**.
2. Under **Team Keys**, click **Generate API Key**. Give it any name and choose the **Developer** access. An individual key, generated from your own user profile, works too.
3. Click **Download** next to the new key. Apple lets you download the `.p8` file **only once**, so don't lose it.
4. Copy the **Key ID** from the list and the **Issuer ID** shown above the list. Individual keys don't have an Issuer ID.
5. Move the file and connect:

```
mkdir -p ~/.preflightpass
mv ~/Downloads/AuthKey_*.p8 ~/.preflightpass/
chmod 600 ~/.preflightpass/AuthKey_*.p8
```

Then in Claude Code:

```
Connect App Store Connect: key ID ABC123DEFG, issuer ID 69a6de7e-..., key at ~/.preflightpass/AuthKey_ABC123DEFG.p8
Sync my stores
```

## What syncing gives you

| Store | What PreflightPass reads |
| --- | --- |
| App Store Connect | Name, subtitle, keywords and description; support and privacy policy URLs; whether the age rating and category are set; App Review Information (whether a demo account and notes are filled in, never the password); in-app purchase and subscription states |
| Google Play | Title, short and full description; contact details; which testing tracks exist (for the closed testing requirement on new personal accounts) |

The listing is checked against the store rules and against your code, and readiness questions the consoles can answer are filled in for you.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| Google: "The caller does not have permission" | Check the service account was invited with access to this app. New service accounts can take up to 24 hours to start working. If it still fails after a day, also tick **View app information and download bulk reports (read-only)** under Account permissions. |
| Google: "Google Cloud Project already in use by another Developer account" | That project is used by a different Play developer account. Create the service account in a project only this Play account uses. |
| Google: "API has not been used in project" | Enable the Google Play Android Developer API (step 2 of the manual steps) and wait a few minutes. |
| Google: key creation is disabled | See the note under step 4 of the manual steps. |
| Apple: 401 | Check the Key ID and Issuer ID. Leave the Issuer ID out only for an individual key. Revoked keys also fail. |
| Apple: 403 | The key's role can't read this. Use Developer or higher. |
| The command keeps waiting after the download | If your Mac asks whether the terminal can use your Downloads folder, click Allow. If the file was saved somewhere else, type its path and press Enter. |
| "No file at …" | The path is wrong. Check it with `ls ~/.preflightpass`. |

To disconnect, delete `~/.preflightpass/stores.json`, then revoke the key in App Store Connect or remove the service account in Play Console. Nothing in your stores changes either way.
