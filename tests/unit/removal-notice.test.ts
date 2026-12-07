import { describe, expect, it } from "vitest";
import { removalEnd, removalOpened, type RemovalSnapshot } from "@/lib/rooms/removal-notice";
import type { LobbyPlayer, RemovalVote } from "@/lib/rooms/shared";

// How a room's vote to remove a player ended, and which one opened, between two states a screen showed
// (context/changes/removal-vote/plan.md, Faza 3 #3; decision 13 of change.md: the quiet line in the bar's place says
// whether the target is gone or stays, until a leader's next move that changes the view). Behaviour only, from the
// contract of src/lib/rooms/shared.ts (removal.vote, players): the end is worked out from the two states alone, the
// count of "Za" and the list changing under a running vote are no end, and an end over one player with an opening
// over another in one refresh is the end of the first. The words are announce.ts's (announce.test.ts).

const OLA: LobbyPlayer = { nick: "Ola", host: true, cohost: false, color: 0 };
const BARTEK: LobbyPlayer = { nick: "Bartek", host: false, cohost: false, color: 1 };
const KUBA: LobbyPlayer = { nick: "Kuba", host: false, cohost: false, color: 2 };
const ZOSIA: LobbyPlayer = { nick: "Zosia", host: false, cohost: true, color: 3 };
const PLAYERS = [OLA, BARTEK, KUBA, ZOSIA];

function over(nick: string, votesFor = 1, needed = 2, meFor = false): RemovalVote {
  return { nick, votes_for: votesFor, needed, me_for: meFor };
}

// A state with this vote (or none) and these players; a pause rides along where a vote ended without a removal, as
// the database keeps it (decision 11), and changes nothing here.
function state(vote: RemovalVote | null, players: LobbyPlayer[] = PLAYERS, paused: string[] = []): RemovalSnapshot {
  return { removal: { vote, paused: paused.map((nick) => ({ nick, free_from: 3 })) }, players };
}

describe("removalEnd", () => {
  it("says the target is gone when the room voted them out", () => {
    expect(removalEnd(state(over("Kuba", 1, 2)), state(null, [OLA, BARTEK, ZOSIA]))).toEqual({
      kind: "gone",
      nick: "Kuba",
    });
  });

  it("says the target stays when the last “Za” was taken back", () => {
    expect(removalEnd(state(over("Kuba", 1, 2)), state(null, PLAYERS, ["Kuba"]))).toEqual({
      kind: "stays",
      nick: "Kuba",
    });
  });

  it("says the target stays when the vote lapsed with a leader’s move to the next question", () => {
    // The move changes the view as well; the end is worked out from the vote and the list alone.
    expect(removalEnd(state(over("Zosia", 2, 3)), state(null, PLAYERS, ["Zosia"]))).toEqual({
      kind: "stays",
      nick: "Zosia",
    });
  });

  it("says the target is gone when a leader removed them while the vote ran", () => {
    expect(removalEnd(state(over("Bartek", 1, 2)), state(null, [OLA, KUBA, ZOSIA]))).toEqual({
      kind: "gone",
      nick: "Bartek",
    });
  });

  it("tells the end of the vote over one player when one over another opened in the same refresh", () => {
    const before = state(over("Kuba", 1, 2));
    const after = state(over("Bartek", 1, 2), PLAYERS, ["Kuba"]);

    expect(removalEnd(before, after)).toEqual({ kind: "stays", nick: "Kuba" });
    expect(removalOpened(before, after)).toBe("Bartek");
  });

  it("tells each refresh only of the vote that ended in it, so a newer end replaces the one before", () => {
    const first = state(over("Kuba"));
    const second = state(null, PLAYERS, ["Kuba"]);
    const third = state(over("Bartek"), PLAYERS, ["Kuba"]);
    const fourth = state(null, [OLA, KUBA, ZOSIA], ["Kuba"]);

    expect(removalEnd(first, second)).toEqual({ kind: "stays", nick: "Kuba" });
    expect(removalEnd(second, third)).toBeNull();
    expect(removalEnd(third, fourth)).toEqual({ kind: "gone", nick: "Bartek" });
  });

  it.each([
    { why: "no vote ran before or after", before: state(null), after: state(null) },
    { why: "only the list changed with no vote", before: state(null), after: state(null, [OLA, BARTEK, KUBA]) },
    { why: "a vote opened", before: state(null), after: state(over("Kuba")) },
    { why: "only the count of “Za” moved", before: state(over("Kuba", 1, 2)), after: state(over("Kuba", 2, 3)) },
    {
      why: "the list changed under a running vote",
      before: state(over("Kuba", 1, 3)),
      after: state(over("Kuba", 1, 2), [OLA, BARTEK, KUBA]),
    },
    { why: "the player’s own “Za” came in", before: state(over("Kuba", 1)), after: state(over("Kuba", 2, 2, true)) },
  ])("is null when $why", ({ before, after }) => {
    expect(removalEnd(before, after)).toBeNull();
  });
});

describe("removalOpened", () => {
  it("gives the target of a vote that opened", () => {
    expect(removalOpened(state(null), state(over("Kuba")))).toBe("Kuba");
  });

  it.each([
    { why: "no vote runs", before: state(null), after: state(null) },
    { why: "the same vote still runs", before: state(over("Kuba", 1)), after: state(over("Kuba", 2, 3)) },
    { why: "the vote ended", before: state(over("Kuba")), after: state(null, PLAYERS, ["Kuba"]) },
  ])("is null when $why", ({ before, after }) => {
    expect(removalOpened(before, after)).toBeNull();
  });
});
