// A stable ID for this computer, so a saved licence file can't be copied to another one.
// It never leaves the machine: only a one-way fingerprint, mixed with the activation id, is saved next to the key.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", timeout: 3000, stdio: ["ignore", "pipe", "ignore"], windowsHide: true });

function read() {
  try {
    if (process.platform === "darwin") return /"IOPlatformUUID" = "([^"]+)"/.exec(run("/usr/sbin/ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"]))?.[1] || null;
    if (process.platform === "win32") return /MachineGuid\s+REG_SZ\s+(\S+)/.exec(run(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "reg.exe"), ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"]))?.[1] || null;
    for (const f of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) { try { const id = fs.readFileSync(f, "utf8").trim(); if (id) return id; } catch {} }
  } catch {}
  return null; // can't tell: never lock a paying customer out because of it
}

let cached;
export const machine = { id: () => (cached === undefined ? (cached = read()) : cached) };

export function fingerprint(activationId) {
  const id = machine.id();
  return id ? crypto.createHash("sha256").update(`preflightpass:${id}:${activationId || ""}`).digest("hex") : null;
}
