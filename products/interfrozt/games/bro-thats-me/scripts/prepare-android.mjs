import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const manifest = "android/app/src/main/AndroidManifest.xml";
if (!existsSync(manifest)) {
  execFileSync("pnpm", ["exec", "cap", "add", "android"], { stdio: "inherit" });
}

const original = readFileSync(manifest, "utf8");
if (!original.includes("</manifest>"))
  throw new Error("Invalid Android manifest");
const permissions = ["RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS"];
const missing = permissions.filter(
  (permission) => !original.includes(`android.permission.${permission}"`),
);
if (missing.length) {
  const entries = missing.map(
    (permission) =>
      `    <uses-permission android:name="android.permission.${permission}" />`,
  );
  writeFileSync(
    manifest,
    original.replace("</manifest>", `${entries.join("\n")}\n</manifest>`),
  );
}
execFileSync("pnpm", ["exec", "cap", "sync", "android"], { stdio: "inherit" });
