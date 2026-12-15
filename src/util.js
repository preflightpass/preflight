// Shared helpers.
import fs from "node:fs";
import path from "node:path";

// Make a .preflight folder and keep it out of git: it holds scan memory, answers and store snapshots for
// this machine. Delete .preflight/.gitignore if a team wants to share ignore.json or answers.json.
export function ensurePreflightDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (path.basename(dir) === ".preflight") {
    const gi = path.join(dir, ".gitignore");
    try { if (!fs.existsSync(gi)) fs.writeFileSync(gi, "# PreflightPass local data (scan memory, answers, store snapshot)\n*\n"); } catch {}
  }
}
