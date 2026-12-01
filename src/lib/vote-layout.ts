import { logEvent } from "@/lib/log";

// The look of the voting's two lists this browser's player picked with the toggle "Kafelki | Lista" (voting-two-columns,
// Karol's decisions of 2026-12-01): tiles in two columns, the default, or one row per player as before. One choice for
// both lists, for the next questions and the next games in this browser. In localStorage one value under one key, the
// look alone: never a vote, its target, a nick, a room or anything else about the game (AGENTS.md, Hard Rules), and
// never sent to the server, so no other player sees it. Pattern: src/lib/rooms/remembered-nick.ts. Storage that refuses
// (private mode, blocked site data, a full quota) only means the default: nothing here throws to the screen, and a
// failure leaves a log line with its step and the error's name, never the value.

export type VoteLayout = "tiles" | "list";

export const DEFAULT_VOTE_LAYOUT: VoteLayout = "tiles";
export const VOTE_LAYOUT_KEY = "mlt-vote-layout";

// The only two calls the module makes, so a unit test can pass a fake in place of the browser's storage.
export type LayoutStorage = Pick<Storage, "getItem" | "setItem">;

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}

// One of the two looks, compared one by one: a lookup in an object would also take "constructor" and the like.
function isVoteLayout(value: string): value is VoteLayout {
  return value === "tiles" || value === "list";
}

// The browser's localStorage, or null on the server and when even reaching it throws (blocked site data).
export function browserLayoutStorage(): LayoutStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch (error) {
    logEvent("warn", { op: "vote_layout", step: "open", errName: errorName(error) });
    return null;
  }
}

// The remembered look, or the default when there is none, when the stored value is not one of the two (edited by hand,
// left by another version) or when the storage refuses.
export function readVoteLayout(storage: LayoutStorage | null): VoteLayout {
  if (storage === null) return DEFAULT_VOTE_LAYOUT;
  let value: string | null;
  try {
    value = storage.getItem(VOTE_LAYOUT_KEY);
  } catch (error) {
    logEvent("warn", { op: "vote_layout", step: "read", errName: errorName(error) });
    return DEFAULT_VOTE_LAYOUT;
  }
  return value !== null && isVoteLayout(value) ? DEFAULT_VOTE_LAYOUT : DEFAULT_VOTE_LAYOUT;
}

// Remembers the picked look with one write under the module's key and nothing else; a value that is not one of the two
// looks is not written. A write the storage refuses leaves the old choice, never an error on the screen.
export function rememberVoteLayout(storage: LayoutStorage | null, layout: VoteLayout): void {
  if (storage === null || !isVoteLayout(layout)) return;
  try {
    storage.setItem(VOTE_LAYOUT_KEY, layout);
  } catch (error) {
    logEvent("warn", { op: "vote_layout", step: "write", errName: errorName(error) });
  }
}
