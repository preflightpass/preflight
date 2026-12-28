Most problems have a quick fix below. For anything else, use the [contact form](/#contact); we reply within two working days, and Pro customers come first.

## The scan says no app was found

Run it in the folder that has your app, or pass the path: `preflight-dev-mcp scan path/to/app`. That's the folder with `package.json` (Expo, React Native), `pubspec.yaml` (Flutter), or the Xcode or Gradle project (native iOS and Android).

## My agent can't see PreflightPass

Restart the agent after adding it. Check that `node --version` prints 18 or later. Then ask: "Run preflight on this project."

## It doesn't start offline

`npx` contacts npm each time it starts. Install PreflightPass once with `npm install -g preflight-dev-mcp`, then run `preflight-dev-mcp scan`.

## Activate a key

Open your app's folder in your agent and say: "Activate PreflightPass with key" followed by the key from your purchase email. A Ship Pass key belongs to the app in that folder. A Pro key covers every app on the machine.

## Move a key to another machine

Say "Remove my PreflightPass key" on the old machine, then activate it on the new one. One key works on up to 3 machines.

## A finding looks wrong

Each finding says when it's safe to ignore. If that applies to your app, tell your agent to ignore it and why, or add a comment `preflight-ignore: rule-id` in the code. If the check itself is wrong, [open an issue on GitHub](https://github.com/preflightpass/preflight/issues) with the rule ID. Please don't include private code.

## Connect your stores

Run `npx -y preflight-dev-mcp connect` in a terminal and follow the steps. The [setup guide](/guides/connect-app-store-connect-and-google-play) explains each one, with fixes for common errors.
