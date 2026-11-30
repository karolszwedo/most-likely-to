// risk: the start screens' frame (start-screens-ui; the oracle is Karol's and the session's decisions of 2026-11-28 at
// the top of context/changes/start-screens-ui/plan.md, and the motion rule in AGENTS.md "## UI"). /, /auth/signin and
// the first visit of /j/<code> stand under the big logo (GameLogo) in front of a living backdrop (StartBackdrop), with,
// on a phone, a bubble under the content (StartBubble). The frame moves only when the system allows motion, and with
// reduced motion nothing in it moves; the backdrop and the bubble are hidden from a screen reader and take no click
// from the page's form; above the logo the bar has no game name, and the logo carries it, read as "Most Likely To".
// The waiting screen of /j/, which has no frame, stays latecomer.spec.ts's (nothing of the game on it). Opens no room,
// so the run's budget of games does not change. Plays in a laptop's window (project chromium, 1280×720, just xl: the
// backdrop's wide marks, emotes and cards) and in a phone's (project phone, 390×844: the phone's marks and the
// bubble); the page's window is checked first (test-plan §6.4, "Spec w oknie telefonu").
// seed: tests/e2e/seed.spec.ts
import { test, expect, type Locator, type Page } from "@playwright/test";

// Tailwind's lg (64rem): from this window width the start screens have their wide layout (AGENTS.md "## UI"), and
// below it the phone's, with the bubble under the content.
const LG_WIDTH = 1024;

// The game's name, written out by hand: the oracle is the name on the screen, not the dictionary.
const GAME_NAME = "Most Likely To";

// A made-up address for the sign-in form's field; the form is never sent.
const SAMPLE_EMAIL = "gracz@example.com";

// The big logo (GameLogo), found as a person reads it: one element of the page's content whose whole text is the game's
// name. Exact, so a logo whose words ran together (no space between them) is not found; in <main>, so the bar's name is
// never taken for it.
function gameLogo(page: Page): Locator {
  return page.getByRole("main").getByText(GAME_NAME, { exact: true });
}

// The backdrop's layer and the phone's bubble, by the hook both carry for e2e (data-start-frame): both are hidden from a
// screen reader, so no role reaches them.
function hiddenPart(page: Page, part: "backdrop" | "bubble"): Locator {
  return page.locator(`[data-start-frame="${part}"]`);
}

// How many CSS animations a part of the frame holds, counted as revealMotion counts the reveal's (support/round.ts):
// only CSSAnimation, so a transition (a hover) does not count. Every animation of the frame repeats without end, so the
// count does not depend on when the test asks. A part the window does not show (display: none) holds none: from lg the
// phone's marks and the bubble, below lg the wide marks, the emotes and the cards.
async function frameMotion(part: Locator): Promise<number> {
  return part.evaluate(
    (root) => root.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSAnimation).length,
  );
}

// Setup check: the page's window is the project's (390×844 in phone, 1280×720 in chromium), and only phone plays below
// lg; a phone project played at a laptop's width would be a false green. Returns the window's width.
async function projectWidth(page: Page): Promise<number> {
  const viewport = test.info().project.use.viewport;
  if (!viewport) throw new Error("the project sets no window size");
  expect(viewport.width < LG_WIDTH, "only the phone project plays below lg").toBe(test.info().project.name === "phone");
  expect(page.viewportSize(), "the page's window").toEqual(viewport);
  expect(await page.evaluate(() => window.innerWidth), "the page's width").toBe(viewport.width);
  return viewport.width;
}

test.describe("start-screens-ui — the frame of the start screens: the big logo and the living backdrop", () => {
  test.describe("signed out", () => {
    // No session: the sign-in screen sends a signed-in host on to / (src/middleware.ts), and the projects load the
    // host's session by default.
    test.use({ storageState: { cookies: [], origins: [] } });

    test("on /auth/signin the frame moves only when the system allows motion, is hidden from a screen reader and leaves the form its clicks", async ({
      page,
    }) => {
      // Setup: the system allows motion, said outright rather than left to the runner's default.
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/auth/signin");
      const phone = (await projectWidth(page)) < LG_WIDTH;
      const logo = gameLogo(page);
      const backdrop = hiddenPart(page, "backdrop");
      const bubble = hiddenPart(page, "bubble");
      await expect(logo, "the logo with the game's name").toBeVisible();

      // Assertion, the positive control of the count below: with motion allowed the logo and the backdrop move in both
      // windows, and on a phone the bubble too, so a 0 under reduced motion means nothing moves, not that the count
      // cannot see the part. Soft, so every part is checked in one run.
      expect.soft(await frameMotion(logo), "motion of the logo").toBeGreaterThan(0);
      expect.soft(await frameMotion(backdrop), "motion of the backdrop").toBeGreaterThan(0);
      if (phone) expect.soft(await frameMotion(bubble), "motion of the phone's bubble").toBeGreaterThan(0);

      // Assertion: the backdrop and the bubble are decoration, hidden from a screen reader at their roots.
      await expect.soft(backdrop, "the backdrop for a screen reader").toHaveAttribute("aria-hidden", "true");
      await expect.soft(bubble, "the bubble for a screen reader").toHaveAttribute("aria-hidden", "true");

      // Assertion: the form takes its clicks and its text, with the backdrop moving behind it. click() acts only when the
      // field itself gets the pointer at its point, so a backdrop that took the click would be named in the error;
      // fill() does not hit-test, hence the click first. The form is a React island, which may drop text typed before
      // it hydrates, so the whole step is retried, as in auth.setup.ts. Nothing is sent.
      const email = page.getByRole("textbox", { name: "E-mail" });
      await expect(async () => {
        await email.click({ timeout: 5_000 });
        await email.fill("");
        await email.fill(SAMPLE_EMAIL);
        await expect(email).toHaveValue(SAMPLE_EMAIL, { timeout: 1_000 });
      }).toPass({ timeout: 20_000 });

      // Action: the system asks for reduced motion, and the screen opens anew under it, as for someone with that setting.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await expect(logo).toBeVisible();

      // Assertion: nothing in the frame moves (AGENTS.md "## UI": decorative motion only under motion-safe:). The oracle
      // is that rule, "some motion" or "none", never the classes of src/components/room/start-backdrop.ts. The bubble
      // counts in both windows: from lg it holds none anyway. Soft, so every part is checked in one run.
      expect.soft(await frameMotion(logo), "no motion of the logo under reduced motion").toBe(0);
      expect.soft(await frameMotion(backdrop), "no motion of the backdrop under reduced motion").toBe(0);
      expect.soft(await frameMotion(bubble), "no motion of the phone's bubble under reduced motion").toBe(0);
    });
  });

  test("on / the host's bar leaves the game's name to the big logo, which reads as the name", async ({ page }) => {
    // Setup: the signed-in host's "Nowa gra".
    await page.goto("/");
    await projectWidth(page);
    await expect(page.getByRole("heading", { level: 1, name: "Nowa gra", exact: true })).toBeVisible();

    // Assertion: the bar is there and is the signed-in host's ("Wyloguj"), so the check after it looks at the real bar,
    // and it holds no game name, in sight or not (textContent; Karol's decision of 2026-11-28: not the name twice, small
    // and big, one right by the other).
    const bar = page.getByRole("banner");
    await expect(bar.getByRole("button", { name: "Wyloguj", exact: true })).toBeVisible();
    await expect.soft(bar, "the game's name in the bar above the logo").not.toContainText(GAME_NAME);

    // Assertion: the logo carries the name, the spaces between the words included (gameLogo is exact), and it is not
    // hidden from a screen reader, as with the name gone from the bar a reader learns it there.
    const logo = gameLogo(page);
    await expect(logo, "the logo with the game's name").toBeVisible();
    expect
      .soft(
        await logo.evaluate((element) => element.closest('[aria-hidden="true"]') === null),
        "the logo is read by a screen reader",
      )
      .toBe(true);

    // Assertion, the positive control of the bar's check: a screen without the logo (/gry, the host's games) keeps the
    // name in its bar, and the same check sees it there.
    await page.goto("/gry");
    await expect(page.getByRole("heading", { level: 1, name: "Twoje gry", exact: true })).toBeVisible();
    await expect.soft(page.getByRole("banner"), "the game's name in the bar of /gry").toContainText(GAME_NAME);
    await expect.soft(gameLogo(page), "the big logo on /gry").toHaveCount(0);
  });
});
