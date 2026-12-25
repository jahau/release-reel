import { chromium, type Browser } from "@playwright/test";

/** Installed Chrome on a developer machine, Playwright's own Chromium in CI. */
export const launch = (): Promise<Browser> =>
  chromium.launch(process.env.CI ? {} : { channel: "chrome" });
