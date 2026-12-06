import type { CapacitorConfig } from "@capacitor/cli";

const origin = process.env.BTM_ANDROID_ORIGIN;
if (origin && new URL(origin).origin !== origin)
  throw new Error("BTM_ANDROID_ORIGIN must be an exact HTTPS origin");
if (origin && !origin.startsWith("https://"))
  throw new Error("BTM_ANDROID_ORIGIN requires HTTPS");

const config: CapacitorConfig = {
  appId: "com.veyminore.brothatsme",
  appName: "BRO, THAT'S ME!",
  webDir: "dist",
  ...(origin ? { server: { url: origin, cleartext: false } } : {}),
};

export default config;
