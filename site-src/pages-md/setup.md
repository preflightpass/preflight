## Claude Code

Run this in your terminal:

```
claude mcp add preflight -- npx -y preflight-dev-mcp
```

Open Claude Code in your app's folder and say: "Run preflight on this project."

## Cursor

Add this to `.cursor/mcp.json` in your project:

```
{
  "mcpServers": {
    "preflight": {
      "command": "npx",
      "args": ["-y", "preflight-dev-mcp"]
    }
  }
}
```

Restart Cursor, then ask the agent: "Run preflight on this project."

## Codex

Add this to `~/.codex/config.toml`:

```
[mcp_servers.preflight]
command = "npx"
args = ["-y", "preflight-dev-mcp"]
```

Restart Codex in your app's folder and say: "Run preflight on this project."

## Gemini CLI

Add this to `~/.gemini/settings.json`:

```
{
  "mcpServers": {
    "preflight": {
      "command": "npx",
      "args": ["-y", "preflight-dev-mcp"]
    }
  }
}
```

Restart Gemini CLI in your app's folder and say: "Run preflight on this project."

[[NOTE]] If your Cursor or Gemini file already lists other servers, add only the `"preflight"` part inside the existing `"mcpServers"`.

## Terminal, no AI agent

In your app's folder, run:

```
npx -y preflight-dev-mcp scan
```

It prints the full report with all 39 checks. Add `--ios` or `--android` to check one store.

## Offline

Install it once while you're online:

```
npm install -g preflight-dev-mcp
```

After that, this works in your app's folder with no internet:

```
preflight-dev-mcp scan
```

## App Store Connect

Optional. Connect it and the readiness report reads your listing, review notes and age rating instead of asking you. In a terminal, run:

```
npx -y preflight-dev-mcp connect apple
```

It opens the right page, finds the key you download and tests it. PreflightPass only reads from your account, but Apple has no read-only key, so keep that file private. [See every App Store Connect step](/guides/connect-app-store-connect-and-google-play#app-store-connect).

## Google Play

Optional. This reads your Play listing, contact details and testing tracks with a read-only key. In a terminal, run:

```
npx -y preflight-dev-mcp connect google
```

[See every Google Play step](/guides/connect-app-store-connect-and-google-play#google-play), including how to do it by hand and what common errors mean.

## Ship Pass or Pro key

Your key is in the purchase email. Open your app's folder in your AI agent and say:

```
Activate PreflightPass with key YOUR-KEY
```

A Ship Pass belongs to the app in that folder. Pro covers every app. One key works on up to 3 machines. [Compare the plans](/#pricing).

## If something doesn't work

- **The agent can't see PreflightPass:** restart it, and check that `node --version` prints 18 or later.
- **No app was found:** open the folder that has your app's `package.json`.
- **Anything else:** see [Support](/support).
