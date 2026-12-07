// risk: the room votes a player out (S-31, PRD FR-032; context/changes/removal-vote/plan.md, Faza 3 #6): a guest with no
// role opens a vote to remove another player from the reveal, which has no list "Gracze" (Karol's pick A2: the card of
// players at the view's end), and every screen, the target's too, shows the same bar with the count of "Za" and how
// many are needed, never who gave them; the opener takes their "Za" back, the vote ends, and the target may not be
// voted on again for a while; a second vote, with the host's "Za" on the bar, removes its target, who lands on the
// same page as after a leader's removal while the others read that the player is gone and the host sees a new link.
// Oracle: context/changes/removal-vote/change.md, decisions 2 (more than half of the others: with four players the
// target needs 2 "Za"), 3 (the target sees the vote, cannot give "Za" or take it back), 7 ("Cofnij", and the vote ends
// with its last "Za"), 9 ("Za: N z M potrzebnych" on every screen), 10 (the removed player's page is S-09's), 11 (no new
// vote over the same player right after one ended without a removal), 13 (the line in the bar's place: gone or stays)
// and 14 (only a guest with no role opens one; the host gives "Za" on the bar). Expected counts are written out by hand.
// Laptop window only (project chromium).
// seed: tests/e2e/seed.spec.ts
import { test, expect, type Locator, type Page } from "@playwright/test";
import { watchLiveRegions } from "./support/live";
import { joinRoom, newGuestContext, openRoom, playerRow, removedTitle, uniqueNick } from "./support/room";
import { resultTable, revealResult, ROUND_UPDATE_MS, roundQuestion, startGame } from "./support/round";

// The bar of a running vote, a region named by its title: "Trwa głosowanie nad usunięciem: <nick>" on every screen
// but the target's, "Trwa głosowanie nad twoim usunięciem" on the target's own (RemovalVoteBar).
function removalBar(page: Page, nick: string | null): Locator {
  const title = nick === null ? "Trwa głosowanie nad twoim usunięciem" : `Trwa głosowanie nad usunięciem: ${nick}`;
  return page.getByRole("region", { name: title, exact: true });
}

// The quiet line in the bar's place once a vote ended (RemovalVoteBar), a note.
function removalNote(page: Page, text: string): Locator {
  return page.getByRole("note").filter({ hasText: text });
}

// The card of players at the reveal's end, where a guest with no role opens a vote (RemovalVotePicker).
function removalPicker(page: Page): Locator {
  return page.getByRole("region", { name: "Nad kim otworzyć głosowanie?", exact: true });
}

// One player's row in that card.
function pickerRow(page: Page, nick: string): Locator {
  return removalPicker(page).getByRole("listitem").filter({ hasText: nick });
}

// The entry by a nick in the card: the first press turns the same button into the question, which keeps the focus;
// the second sends.
async function openRemovalVote(page: Page, nick: string): Promise<void> {
  const picker = removalPicker(page);
  await picker.getByRole("button", { name: `Głosowanie nad usunięciem: ${nick}`, exact: true }).click();
  const confirm = picker.getByRole("button", { name: `Otworzyć głosowanie nad usunięciem: ${nick}?`, exact: true });
  await expect(confirm).toBeFocused();
  await confirm.click();
}

test.describe("S-31 — the room votes a player out", () => {
  test("głosowanie nad usunięciem: cofnięte „Za”, przerwa, potem usunięcie z „Za” hosta", async ({
    page,
    browser,
    baseURL,
  }) => {
    test.slow();

    // Setup: the host opens a room, A, B and C join, the host starts the game and reveals question 1 before anyone
    // votes, so every screen stands on the reveal, which has no list "Gracze".
    const room = await openRoom(page, baseURL);
    const nickA = uniqueNick("Ania");
    const nickB = uniqueNick("Bartek");
    const nickC = uniqueNick("Celina");
    const guests = await Promise.all([newGuestContext(browser), newGuestContext(browser), newGuestContext(browser)]);
    const [pageA, pageB, pageC] = await Promise.all(guests.map((guest) => guest.newPage()));
    await joinRoom(pageA, room.link, nickA);
    await joinRoom(pageB, room.link, nickB);
    await joinRoom(pageC, room.link, nickC);
    await expect(playerRow(page, nickC)).toBeVisible();
    await startGame(page);
    for (const screen of [pageA, pageB, pageC])
      await expect(roundQuestion(screen)).toBeVisible({ timeout: ROUND_UPDATE_MS });
    await revealResult(page);
    const everyone = [page, pageA, pageB, pageC];
    for (const screen of everyone) await expect(resultTable(screen)).toBeVisible({ timeout: ROUND_UPDATE_MS });

    // Assertion: only a guest with no role has the entry (decision 14): A does, the host does not.
    const unfold = (screen: Page) =>
      screen.getByRole("button", { name: "Głosowanie nad usunięciem gracza…", exact: true });
    await expect(unfold(page)).toHaveCount(0);
    await expect(unfold(pageA)).toBeVisible();

    // Setup: the screens of the host, B and C listen to their live regions from now on.
    const hostHeard = await watchLiveRegions(page);
    const bHeard = await watchLiveRegions(pageB);
    const cHeard = await watchLiveRegions(pageC);

    // Action: A unfolds the card of players and opens a vote over B; the card offers neither the host nor A.
    await unfold(pageA).click();
    await expect(removalPicker(pageA)).toBeVisible();
    await expect(pickerRow(pageA, room.hostNick)).toHaveCount(0);
    await expect(pickerRow(pageA, nickA)).toHaveCount(0);
    await openRemovalVote(pageA, nickB);

    // Assertion: every screen shows the bar over B with one "Za" of the two needed (decisions 2 and 9), the target's
    // in the second person (decision 3); A's focus went from the entry that went away to the bar's title.
    for (const screen of [page, pageA, pageC]) {
      await expect(removalBar(screen, nickB)).toContainText("Za: 1 z 2 potrzebnych", { timeout: ROUND_UPDATE_MS });
    }
    await expect(removalBar(pageB, null)).toContainText("Za: 1 z 2 potrzebnych", { timeout: ROUND_UPDATE_MS });
    await expect(pageA.getByText(`Trwa głosowanie nad usunięciem: ${nickB}`, { exact: true })).toBeFocused();

    // Assertion: the opening was A's own "Za": A's bar has "Cofnij", the host's and C's have "Za", B's has no button at
    // all (decisions 3 and 7). The screen readers heard the opening, B's in the second person.
    await expect(removalBar(pageA, nickB).getByRole("button", { name: "Cofnij", exact: true })).toBeVisible();
    for (const screen of [page, pageC]) {
      await expect(
        removalBar(screen, nickB).getByRole("button", { name: `Za usunięciem: ${nickB}`, exact: true }),
      ).toBeVisible();
    }
    await expect(removalBar(pageB, null).getByRole("button")).toHaveCount(0);
    expect(await cHeard()).toContain(`Otwarto głosowanie nad usunięciem: ${nickB}.`);
    expect(await bHeard()).toContain("Otwarto głosowanie nad twoim usunięciem.");
    expect((await hostHeard()).join(" ")).not.toContain(nickA);

    // Action: A takes the "Za" back: it was the last one, so the vote ends with B staying (decision 7).
    await removalBar(pageA, nickB).getByRole("button", { name: "Cofnij", exact: true }).click();

    // Assertion: the bar is gone from every screen and the line in its place says B stays, B's in the second person
    // (decision 13); A's focus went from "Cofnij" to that line.
    const stays = `Głosowanie nad usunięciem się skończyło: ${nickB} zostaje.`;
    for (const screen of [page, pageA, pageC]) {
      await expect(removalNote(screen, stays)).toBeVisible({ timeout: ROUND_UPDATE_MS });
    }
    await expect(removalNote(pageB, "Głosowanie nad twoim usunięciem się skończyło: zostajesz.")).toBeVisible({
      timeout: ROUND_UPDATE_MS,
    });
    await expect(removalNote(pageA, stays)).toBeFocused();
    for (const screen of [page, pageA, pageC]) await expect(removalBar(screen, nickB)).toHaveCount(0);
    await expect(removalBar(pageB, null)).toHaveCount(0);

    // Action: A tries to open a vote over B again at once: B's entry looks as any other (Karol's pick F3).
    await openRemovalVote(pageA, nickB);

    // Assertion: the room refuses it, under B's row, for the pause after the vote over B (decision 11), and no bar
    // opens on any screen.
    await expect(pickerRow(pageA, nickB).getByRole("alert")).toContainText(
      "Nad usunięciem tego gracza niedawno głosowano.",
    );
    for (const screen of [page, pageA, pageC]) await expect(removalBar(screen, nickB)).toHaveCount(0);
    await expect(removalBar(pageB, null)).toHaveCount(0);

    // Action: A opens a vote over C, and once every screen shows its bar, the host gives "Za" on it (decision 14: a
    // leader votes there too). Every screen first: a screen learns that a vote ended only from a state that still had
    // it (removal-notice.ts, decision 13), and A's, just refused, may look again only after its limiter's gap
    // (src/lib/live-sync/limiter.ts), so a "Za" pressed as soon as the host's bar showed could end the vote before A's
    // screen ever saw it (CI, first run of this test).
    await openRemovalVote(pageA, nickC);
    for (const screen of [page, pageA, pageB]) {
      await expect(removalBar(screen, nickC)).toContainText("Za: 1 z 2 potrzebnych", { timeout: ROUND_UPDATE_MS });
    }
    await expect(removalBar(pageC, null)).toContainText("Za: 1 z 2 potrzebnych", { timeout: ROUND_UPDATE_MS });
    await removalBar(page, nickC)
      .getByRole("button", { name: `Za usunięciem: ${nickC}`, exact: true })
      .click();

    // Assertion: two "Za" of the two needed remove C: C's screen lands on the page of a removed player (decision 10).
    await expect(removedTitle(pageC)).toBeVisible({ timeout: ROUND_UPDATE_MS });

    // Assertion: the others read that C is no longer in the room, with no bar left (decision 13); C is gone from the
    // card of players; the host's players' link changed (decision 5, as after a leader's removal).
    const gone = `${nickC} nie jest już w pokoju.`;
    for (const screen of [page, pageA, pageB]) {
      await expect(removalNote(screen, gone)).toBeVisible({ timeout: ROUND_UPDATE_MS });
      await expect(removalBar(screen, nickC)).toHaveCount(0);
    }
    await expect(pickerRow(pageA, nickC)).toHaveCount(0);
    await expect(page.getByText(/^Link dla graczy się zmienił/).first()).toBeVisible();

    // Cleanup: the guests' browsers close; the room and its players stay in the database: no test deletes its rooms
    // afterwards, and CI runs on a throwaway local Supabase.
    for (const guest of guests) await guest.close();
  });
});
