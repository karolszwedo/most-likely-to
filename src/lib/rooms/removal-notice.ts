import type { RoomView } from "@/lib/rooms/shared";

// How a room's vote to remove a player ended between two states the screen showed (removal-vote, S-31, decision 13 of
// context/changes/removal-vote/change.md; plan, Faza 3 #3, F5): the screen makes the one quiet line in the bar's place
// from it (RemovalVoteBar, Karol's pick E2), and a screen reader hears the same words (announce.ts). Worked out from the
// two states alone, with no trace in the database: after a reload, or for a latecomer, there is none. No DOM and no
// words, so the unit tests check it; the screen keeps only its newest result, keyed by the view it noticed it in.

// The part of the room's state the comparison reads: the vote and the list "Gracze".
export type RemovalSnapshot = Pick<RoomView, "removal" | "players">;

// The vote over nick is over: gone, the target is no longer on the list (the room or a leader removed them); stays,
// the target is still on it (the last "Za" was taken back, the vote lapsed with a leader's move, or the target's own
// screen sees it end without a removal).
export interface RemovalEnd {
  kind: "gone" | "stays";
  nick: string;
}

// null while no vote ran before, and while the same vote still runs (only its count moved, or the list changed under
// it). A vote over X that ended in the same refresh that opened one over Y is the end of X's: the new bar says Y's.
export function removalEnd(before: RemovalSnapshot, after: RemovalSnapshot): RemovalEnd | null {
  const ended = before.removal.vote;
  if (ended === null || after.removal.vote?.nick === ended.nick) return null;
  const stays = after.players.some((player) => player.nick === ended.nick);
  return { kind: stays ? "stays" : "gone", nick: ended.nick };
}

// The vote the refreshed state opened: its target's nick, or null when none opened (no vote now, or the same one as
// before). The screen reader hears the opening once (announce.ts, removalAnnouncement).
export function removalOpened(before: RemovalSnapshot, after: RemovalSnapshot): string | null {
  const opened = after.removal.vote;
  if (opened === null || before.removal.vote?.nick === opened.nick) return null;
  return opened.nick;
}
