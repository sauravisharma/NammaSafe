import { execFile } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);
const [adb, port, apiPid] = process.argv.slice(2);
const endpoint = `tcp:${port}`;
const reported = new Map();

function apiIsRunning() {
  try {
    process.kill(Number(apiPid), 0);
    return true;
  } catch (error) {
    if (error.code === "ESRCH") return false;
    throw error;
  }
}

async function runAdb(args) {
  return (await exec(adb, args, { timeout: 4000, windowsHide: true })).stdout;
}

function report(key, message) {
  if (reported.get(key) === message) return;
  reported.set(key, message);
  console.log(message);
}

async function ensureForward(serial) {
  try {
    const mappings = (await runAdb(["-s", serial, "reverse", "--list"]))
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim().split(/\s+/));
    const current = mappings.find(([, device]) => device === endpoint);
    if (current && current[2] !== endpoint) {
      report(serial, `${serial}: ${endpoint} is already forwarded to ${current[2]}.`);
      return;
    }
    if (!current) {
      await runAdb(["-s", serial, "reverse", "--no-rebind", endpoint, endpoint]);
      reported.delete(serial);
    }
    report(serial, `${serial}: ${endpoint} forwards to the NammaSafe API on this host.`);
  } catch (error) {
    report(serial, `${serial}: ADB reverse failed. ${error.stderr?.trim() || error.message}`);
  }
}

while (apiIsRunning()) {
  try {
    const devices = await runAdb(["devices"]);
    reported.delete("adb");
    const emulators = [...devices.matchAll(/^(emulator-\d+)\s+device(?:[ \t]|\r?$)/gm)].map(
      ([, serial]) => serial,
    );
    await Promise.all(emulators.map(ensureForward));
  } catch (error) {
    report("adb", `Waiting for ADB. ${error.stderr?.trim() || error.message}`);
  }
  await delay(3000);
}
