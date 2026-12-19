PreflightPass is built so that there is very little to say here. Your code is read on your own machine and we never receive it.

## Scans

A scan reads your project files locally and makes no network calls. Nothing is uploaded, and the package contains no analytics or tracking. Scan results are saved in a `.preflight` folder inside your project, which git ignores by default.

If you run PreflightPass inside an AI agent such as Claude Code, Cursor, Codex or Gemini CLI, the agent reads the report, including the lines of code quoted in it. What the agent's provider does with that is covered by its own privacy policy. A scan run from your terminal involves no AI provider.

## Store sync

Store sync is optional. When you run it, PreflightPass connects from your machine straight to Apple and Google with your own keys, and only reads. The key files stay where you put them; only their paths are saved, in `~/.preflightpass`. The listing and settings it reads are saved in your project's `.preflight` folder. None of it comes to us.

## Licence keys

Ship Pass and Pro keys are checked with Polar, which runs our checkout. Each check sends the key, a random install label and an activation ID, at most once a week. It never sends code, file names or your app's name.

To stop a saved key being copied to other machines, a one-way fingerprint of your machine is stored next to the key on your own disk. It is never sent to anyone.

## Payments

Polar handles checkout and payment. It shares your name, email address and order details with us so we can support your purchase. We never see your card number. See [Polar's privacy policy](https://polar.sh/legal/privacy).

## This website

The site sets no cookies and runs no analytics. It is hosted on Cloudflare, which processes standard request data such as IP addresses to serve and protect it.

The contact form is delivered by Web3Forms. It sends us the name, email address, topic and message you type, and we use them only to reply and to do any work you ask for.

## Your choices

To see, correct or delete what we hold about you, such as messages or order details, send a request through the [contact form](/#contact). To remove everything PreflightPass saved on your machine, delete the `.preflight` folder in your project and `~/.preflightpass` in your home folder.
