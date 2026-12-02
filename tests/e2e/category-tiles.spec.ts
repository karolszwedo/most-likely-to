// risk: the categories of "Nowa gra" as tiles (category-tiles; the oracle is Karol's picks of 2026-12-02 in
// context/changes/category-tiles/change.md and the decisions of planning at the top of its plan.md, never the classes of
// src/components/room/category-tiles.ts). A tap anywhere on a tile picks its category, a tap on the grey 18+ of a
// category not yet picked included: that tap picks the category alone, and only the next tap on the live 18+ turns its
// questions on (decision 1). A tap on the 18+ of a picked category turns its 18+ alone and never unpicks the category,
// and the form posts exactly what the host sees picked. The tiles stand seven in a row on a laptop (L4) and two on a
// phone (A), and the page never scrolls sideways. The form's post is caught and stopped (page.route with abort), so no
// game is created and the run's budget of games does not change. Plays in a laptop's window (project chromium,
// 1280×720: the 1024 px column of "Nowa gra") and in a phone's (project phone, 390×844); the page's window is checked
// first (test-plan §6.4, "Spec w oknie telefonu"). No guests: the host's page alone.
// seed: tests/e2e/seed.spec.ts
import { test, expect, type Locator, type Page, type Request } from "@playwright/test";

// Tailwind's lg (64rem): from this window width the host's "Nowa gra" stands in its 1024 px column, with the laptop's
// tiles; below it, in the phone's one column (AGENTS.md "## UI").
const LG_WIDTH = 1024;

// The tiles in a row, written out by hand from Karol's picks: seven columns on a laptop (L4), two on a phone (A).
const LAPTOP_ROW = 7;
const PHONE_ROW = 2;

// Where the host taps a tile away from its checkbox, its name and its 18+: the icon's circle, in the tile's top left
// corner in both layouts (A: the icon beside the name, L4: the icon over it), while the checkbox stands at the tile's
// right end and the 18+ at its bottom. Relative to the tile's top left corner.
const ICON_POINT = { x: 20, y: 20 };

// The endpoint behind "Załóż grę".
const NEW_GAME_PATH = "/api/rooms";

// A nick for the form; nothing is created under it.
const NICK = "Host";

// Setup check: the page's window is the project's (390×844 in phone, 1280×720 in chromium), and only phone plays below
// lg; a phone project played at a laptop's width would be a false green. Returns the window's width. As in
// start-screens.spec.ts.
async function projectWidth(page: Page): Promise<number> {
  const viewport = test.info().project.use.viewport;
  if (!viewport) throw new Error("the project sets no window size");
  expect(viewport.width < LG_WIDTH, "only the phone project plays below lg").toBe(test.info().project.name === "phone");
  expect(page.viewportSize(), "the page's window").toEqual(viewport);
  expect(await page.evaluate(() => window.innerWidth), "the page's width").toBe(viewport.width);
  return viewport.width;
}

// The signed-in host's "Nowa gra", in the project's window. Returns whether the window is a phone's.
async function openNewGame(page: Page): Promise<boolean> {
  await page.goto("/");
  const phone = (await projectWidth(page)) < LG_WIDTH;
  await expect(page.getByRole("heading", { level: 1, name: "Nowa gra", exact: true })).toBeVisible();
  return phone;
}

// The tiles of "Kategorie pytań", in the screen's order: the rows of its list.
function tiles(page: Page): Locator {
  return page.getByRole("group", { name: "Kategorie pytań", exact: true }).getByRole("listitem");
}

// A category's checkbox, found by its name, which is the category's name alone (AGENTS.md "## UI").
function categoryBox(page: Page, name: string): Locator {
  return page.getByRole("checkbox", { name, exact: true });
}

// A category's 18+ pill: a checkbox named by its words for a screen reader, "18+ w kategorii <category>".
function adultPill(page: Page, name: string): Locator {
  return page.getByRole("checkbox", { name: `18+ w kategorii ${name}`, exact: true });
}

// A category's tile: the row of the list that holds its checkbox.
function tile(page: Page, name: string): Locator {
  return tiles(page).filter({ has: categoryBox(page, name) });
}

// How many tiles stand in the first row: those before the first tile whose top edge is lower than the first one's.
function firstRow(tops: readonly number[]): number {
  const next = tops.findIndex((top) => top > tops[0] + 1);
  return next === -1 ? tops.length : next;
}

// The host presses "Załóż grę" and the form's post is caught and stopped (abort), so no game is created. A room an
// earlier spec left open with guests makes the form ask first (as in english.spec.ts); the host confirms, and the form
// posts the same choices. Returns the caught post.
async function pressCreate(page: Page): Promise<Request> {
  await page.route(
    (url) => url.pathname === NEW_GAME_PATH,
    (route) => (route.request().method() === "POST" ? route.abort() : route.fallback()),
  );
  const posted = page.waitForRequest(
    (request) => request.method() === "POST" && new URL(request.url()).pathname === NEW_GAME_PATH,
  );
  await page.getByRole("button", { name: "Załóż grę", exact: true }).click();
  const closeOld = page.getByRole("button", { name: "Zamknij stary pokój i załóż grę", exact: true });
  const asked = await Promise.race([posted.then(() => false), closeOld.waitFor().then(() => true)]);
  if (asked) await closeOld.click();
  return posted;
}

test.describe("category-tiles — the host picks the categories of Nowa gra with a tap anywhere on their tiles", () => {
  test("the tiles stand seven in a row on a laptop and two on a phone, and the page does not scroll sideways", async ({
    page,
  }) => {
    // Setup: the signed-in host's "Nowa gra".
    const phone = await openNewGame(page);

    // Assertion: the first row holds the row of Karol's layout, and a tile after it stands lower (more tiles than a
    // laptop's row, so the eighth exists). The oracle is the number of tiles in a row, never the grid's classes.
    const tops = await tiles(page).evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
    expect(tops.length, "the tiles on the screen").toBeGreaterThan(LAPTOP_ROW);
    expect(firstRow(tops), "the tiles in the first row").toBe(phone ? PHONE_ROW : LAPTOP_ROW);

    // Assertion: the page is no wider than its window.
    const overflow = await page.evaluate(() => {
      const root = document.scrollingElement ?? document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    expect.soft(overflow, "the page scrolls sideways").toBe(0);
  });

  test("a tap on a tile or on its grey 18+ picks the category, a tap on the live 18+ turns 18+ alone, and the form posts that", async ({
    page,
  }) => {
    // Setup: the signed-in host's "Nowa gra", with "Imprezy" and "Przyszłość" not picked (the form starts with none,
    // categories-unticked).
    await openNewGame(page);
    const party = categoryBox(page, "Imprezy");
    const partyAdult = adultPill(page, "Imprezy");
    const partyTile = tile(page, "Imprezy");
    const future = categoryBox(page, "Przyszłość");
    const futureAdult = adultPill(page, "Przyszłość");
    await expect(party).not.toBeChecked();
    await expect(future).not.toBeChecked();

    // Setup check: the icon's point lies off the category's checkbox, so a pick from there comes through the tile, not
    // from a tap on the box itself.
    const tileBox = await partyTile.boundingBox();
    const checkbox = await party.boundingBox();
    if (!tileBox || !checkbox) throw new Error("the tile of Imprezy or its checkbox is not laid out");
    const x = tileBox.x + ICON_POINT.x;
    const y = tileBox.y + ICON_POINT.y;
    const onCheckbox =
      x >= checkbox.x && x <= checkbox.x + checkbox.width && y >= checkbox.y && y <= checkbox.y + checkbox.height;
    expect(onCheckbox, "the icon's point is on the checkbox of Imprezy").toBe(false);

    // Action and assertion: the host taps the icon of "Imprezy", and the category is picked. click() with a position
    // acts only when the tile itself (or something in it) gets the pointer there. The form is a React island, whose
    // tiles do nothing until it runs, so the tap is retried until it takes (as in english.spec.ts), and only while the
    // category is not picked, so a late tap never unpicks it.
    await expect(async () => {
      if (!(await party.isChecked())) await partyTile.click({ position: ICON_POINT, timeout: 2_000 });
      await expect(party).toBeChecked({ timeout: 1_000 });
    }).toPass();

    // Setup check: the 18+ of "Przyszłość", a category not picked, is grey: off and disabled.
    await expect(futureAdult, "the 18+ of Przyszłość before the tap").toBeDisabled();
    await expect(futureAdult, "the 18+ of Przyszłość before the tap").not.toBeChecked();

    // Action: the host taps that grey 18+. force skips only Playwright's own checks, which would wait for the disabled
    // pill to turn enabled and want the pill itself to get the pointer; the tap is still a real pointer at the pill's
    // centre, and the browser decides what gets it. The grey 18+ lets it through to its tile, which picks the category
    // (decision 1); a pill that kept it would take no click, being disabled, and nothing would be picked.
    await futureAdult.click({ force: true });

    // Assertion: the tap picked the category alone (decision 1): "Przyszłość" picked, its 18+ still off and now live.
    await expect(future, "Przyszłość is picked after a tap on its grey 18+").toBeChecked();
    await expect(futureAdult, "the 18+ of Przyszłość after a tap on it while grey").not.toBeChecked();
    await expect(futureAdult, "the 18+ of Przyszłość once the category is picked").toBeEnabled();

    // Action and assertion: a tap on the live 18+ of "Imprezy" turns its 18+ on, and the category stays picked.
    await partyAdult.click();
    await expect(partyAdult, "the 18+ of Imprezy after a tap on it").toBeChecked();
    await expect(party, "Imprezy after a tap on its 18+").toBeChecked();

    // Action: the host types a nick and presses "Załóż grę"; the post is caught and stopped.
    await page.getByRole("textbox", { name: "Twój nick" }).fill(NICK);
    const posted = await pressCreate(page);
    const form = new URLSearchParams(posted.postData() ?? "");

    // Assertion: the form posts what the host sees: the categories "Imprezy" and "Przyszłość", and 18+ in "Imprezy"
    // alone. The ids written out by hand from src/data/questions.ts; sorted, as the order of the fields is not the risk.
    expect(form.getAll("category").sort(), "the categories the form posts").toEqual(["imprezy", "przyszlosc"]);
    expect(form.getAll("adult").sort(), "the categories whose 18+ the form posts").toEqual(["imprezy"]);
  });
});
