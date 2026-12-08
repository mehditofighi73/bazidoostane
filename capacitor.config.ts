import type { CapacitorConfig } from "@capacitor/cli";

const appUrl = process.env.APP_WEB_URL?.trim();
const config: CapacitorConfig = {
  appId: "com.mehdi.bazidoostane",
  appName: "لقب‌گذار",
  webDir: "dist/client",
  android: { allowMixedContent: false, backgroundColor: "#1c1410" },
  ...(appUrl ? { server: { url: appUrl, cleartext: false, allowNavigation: [new URL(appUrl).host] } } : {}),
};
export default config;
