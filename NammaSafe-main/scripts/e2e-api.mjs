import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";

const folder = mkdtempSync(join(tmpdir(), "nammasafe-e2e-"));
const executable =
  process.env["NAMMASAFE_TEST_PYTHON"] ??
  resolve(process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python");
const random = () => randomBytes(32).toString("base64url");
const env = {
  ...process.env,
  APP_ENV: "development",
  DEMO_MODE: "true",
  DATABASE_URL: "sqlite:///" + join(folder, "test.sqlite").replaceAll("\\", "/"),
  EVIDENCE_STORAGE_PATH: join(folder, "evidence"),
  JWT_SECRET: random(),
  EVIDENCE_ENCRYPTION_KEY: random() + "=",
  CORS_ORIGINS: JSON.stringify(["http://127.0.0.1:4317"]),
  AI_PROVIDER: process.env["NAMMASAFE_E2E_AI"] === "true" ? "local" : "disabled",
  WHISPER_MODEL: process.env["NAMMASAFE_E2E_WHISPER"] || "",
  OLLAMA_MODEL: process.env["NAMMASAFE_E2E_OLLAMA"] || "",
  OLLAMA_BASE_URL: "http://127.0.0.1:11434",
  NOTIFICATION_PROVIDER: "development",
  SMS_PROVIDER: "disabled",
  APPROVED_EMERGENCY_CONTACTS: JSON.stringify([
    { id: "test-hostel", name: "Synthetic Hostel Desk", kind: "hostel", phone: "+12025550136" },
  ]),
};
const options = { cwd: resolve("backend"), env, stdio: "inherit" };
for (const cmd of [
  ["-m", "alembic", "upgrade", "head"],
  ["-m", "app.manage", "seed"],
]) {
  const result = spawnSync(executable, cmd, options);
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const server = spawn(
  executable,
  [
    "-m",
    "uvicorn",
    "app.main:create_app",
    "--factory",
    "--host",
    "127.0.0.1",
    "--port",
    "8013",
    "--no-access-log",
  ],
  options,
);
server.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => server.kill("SIGTERM"));
