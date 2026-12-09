import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.mehdi.bazidoostane",
  appName: "بازی دوستانه",
  webDir: ".vercel/output/static",
  android: {
    allowMixedContent: false,
    backgroundColor: "#1c1410",
  },
};
export default config;
