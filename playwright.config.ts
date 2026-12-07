import { defineConfig, devices } from "@playwright/test";
import { assertLocalBackend } from "./tests/e2e/support/env";

// Before the build: the suite runs only against a local Supabase (tests/e2e/support/env.ts). Listing the tests
// starts no server and writes nothing, so `--list` works anywhere.
if (!process.argv.includes("--list")) assertLocalBackend();

// 4321 is Astro's default preview port (astro.config.mjs and the preview script set none).
// E2E_PORT overrides it when that port is taken on this machine.
const PORT = Number(process.env.E2E_PORT ?? 4321);
const baseURL = `http://localhost:${PORT}`;

// E2E_USERNAME and E2E_PASSWORD come from the job's environment. No env file is loaded here: the only local one,
// .dev.vars, holds production values.
export default defineConfig({
  testDir: "./tests/e2e",
  // One host account, and a host has at most one open room: opening a room closes the previous one. Tests running
  // side by side would close each other's rooms, so they run one after another. The account opens at most 60 games
  // within an hour (create_room's too_many_games, supabase/migrations/*_security_hardening.sql); a run opens 43 today,
  // plus one for each spec retried. At about 45 a run, give the suite a second account.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "html",
  use: {
    baseURL,
    // The specs read the Polish screens, and a screen opens in its browser's language (S-27, src/lib/i18n/screen-lang.ts):
    // without this CI's browser would be an English one. english.spec.ts sets its own.
    locale: "pl-PL",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/user.json" },
      dependencies: ["setup"],
    },
    // The evening, the host's question list, the emotes, the proposals, the game's length (game-length), the host's
    // list of own games with its deletion (game-history), the room's chat (room-chat), the game in English with the
    // switch of the screen's language (english-version), the frame of the start screens (start-screens-ui) and the
    // category tiles of "Nowa gra" (category-tiles) once more in a phone's window: below lg (1024 px) the room and the
    // start screens have their phone layout, which chromium's 1280 px window never shows. Same browser and host
    // session; guests' contexts (newGuestContext) inherit this window. Layout only: no touch emulation (no isMobile, no
    // hasTouch).
    {
      name: "phone",
      testMatch:
        /(game|question-list|emotes|proposals|game-length|game-history|chat|english|start-screens|category-tiles)\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        storageState: "playwright/.auth/user.json",
      },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    // Production-like build + preview, on the port above.
    command: `npm run build && npm run preview -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Astro 7 moves `astro preview` into a background daemon when it detects an agent; this keeps it in the foreground,
    // so Playwright owns the server and stops it.
    env: { ASTRO_PREVIEW_BACKGROUND: "1" },
  },
});
