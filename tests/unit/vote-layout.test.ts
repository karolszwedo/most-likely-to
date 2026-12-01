import { format } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import {
  browserLayoutStorage,
  readVoteLayout,
  rememberVoteLayout,
  type LayoutStorage,
  type VoteLayout,
} from "@/lib/vote-layout";

// voting-two-columns: every player picks the look of the voting's lists in their own browser, "Kafelki" (tiles in two
// columns) or "Lista" (one row per player), and the game starts on tiles (Karol's decisions of 2026-12-01,
// context/changes/voting-two-columns/change.md). The browser remembers the pick in localStorage as one value under one
// key, the look alone and never anything about the game (plan, Faza 1 #3; AGENTS.md, Hard Rules), so remembering is
// exactly one setItem under the planned key. Storage that refuses (blocked site data, a full quota) never throws to the
// screen and gives the start look, and its log line carries the step and the error's name, never the error's message.
// Every expected value is written out by hand; nothing here is read from the module's constants.

const KEY = "mlt-vote-layout";
const LAYOUTS = ["tiles", "list"] as const;
// Values that are not one of the two looks: another case, spaces at the edges, another word, an empty value, and names
// that sit in Object.prototype, which a lookup in an object would take.
const NOT_LAYOUTS = ["Tiles", "LIST", " list", "list ", "grid", "", "constructor", "toString", "__proto__"];

interface FakeStorage extends LayoutStorage {
  // Every setItem call in order, as [key, value].
  writes: [string, string][];
}

function fakeStorage(stored: Record<string, string> = {}): FakeStorage {
  const entries = new Map(Object.entries(stored));
  const writes: [string, string][] = [];
  return {
    writes,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      writes.push([key, value]);
      entries.set(key, value);
    },
  };
}

// Storage whose every call throws, as a browser's does. The message must never reach the log, only the error's name.
const REFUSAL = "storage refused the vote layout";

function refusingStorage(name: string): LayoutStorage {
  const refuse = (): never => {
    throw Object.assign(new Error(REFUSAL), { name });
  };
  return { getItem: refuse, setItem: refuse };
}

let consoleWarn: MockInstance<typeof console.warn>;

beforeEach(() => {
  consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  consoleWarn.mockRestore();
});

function logged(): string {
  return consoleWarn.mock.calls.map((call) => format(...(call as unknown[]))).join("\n");
}

describe("readVoteLayout", () => {
  it("gives tiles when nothing is remembered", () => {
    expect(readVoteLayout(fakeStorage())).toBe("tiles");
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it.each(LAYOUTS)("gives back the remembered layout %j", (layout) => {
    expect(readVoteLayout(fakeStorage({ [KEY]: layout }))).toBe(layout);
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it.each(NOT_LAYOUTS)("gives tiles for the remembered value %j, which is not a layout", (value) => {
    expect(readVoteLayout(fakeStorage({ [KEY]: value }))).toBe("tiles");
  });

  it("gives tiles when the value sits under another key", () => {
    expect(readVoteLayout(fakeStorage({ "mlt-nick": "list" }))).toBe("tiles");
  });

  it("gives tiles when the storage refuses, and logs the step without the message", () => {
    expect(readVoteLayout(refusingStorage("SecurityError"))).toBe("tiles");
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleWarn.mock.calls[0]).toContainEqual({ op: "vote_layout", step: "read", errName: "SecurityError" });
    expect(logged()).not.toContain(REFUSAL);
  });

  it("gives tiles without a storage", () => {
    expect(readVoteLayout(null)).toBe("tiles");
  });
});

describe("rememberVoteLayout", () => {
  it.each(LAYOUTS)("writes %j once under its key and nothing else", (layout) => {
    const storage = fakeStorage();

    rememberVoteLayout(storage, layout);

    expect(storage.writes).toEqual([[KEY, layout]]);
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it.each(NOT_LAYOUTS)("writes nothing for %j, which is not a layout", (value) => {
    const storage = fakeStorage();

    rememberVoteLayout(storage, value as VoteLayout);

    expect(storage.writes).toEqual([]);
  });

  it("does not throw when the storage refuses, and logs the step without the message", () => {
    expect(() => {
      rememberVoteLayout(refusingStorage("QuotaExceededError"), "list");
    }).not.toThrow();
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleWarn.mock.calls[0]).toContainEqual({
      op: "vote_layout",
      step: "write",
      errName: "QuotaExceededError",
    });
    expect(logged()).not.toContain(REFUSAL);
  });

  it("does not throw without a storage", () => {
    expect(() => {
      rememberVoteLayout(null, "list");
    }).not.toThrow();
  });
});

describe("vote layout round trip", () => {
  it.each(LAYOUTS)("reads back %j from the same storage after remembering it", (layout) => {
    const storage = fakeStorage();

    rememberVoteLayout(storage, layout);

    expect(readVoteLayout(storage)).toBe(layout);
  });

  it("reads back the last pick: list, then tiles again", () => {
    const storage = fakeStorage();

    rememberVoteLayout(storage, "list");
    rememberVoteLayout(storage, "tiles");

    expect(storage.writes).toEqual([
      [KEY, "list"],
      [KEY, "tiles"],
    ]);
    expect(readVoteLayout(storage)).toBe("tiles");
  });
});

describe("browserLayoutStorage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // The unit tests run in node (vitest.config.ts), with no window, as in a server render.
  it("gives no storage and logs nothing outside the browser", () => {
    expect(browserLayoutStorage()).toBeNull();
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  // A browser in private mode or with blocked site data throws on merely reaching its storage.
  it("gives no storage when reaching it throws, and logs the step without the message", () => {
    vi.stubGlobal("window", {
      get localStorage(): never {
        throw Object.assign(new Error(REFUSAL), { name: "SecurityError" });
      },
    });

    expect(browserLayoutStorage()).toBeNull();
    expect(consoleWarn).toHaveBeenCalledTimes(1);
    expect(consoleWarn.mock.calls[0]).toContainEqual({ op: "vote_layout", step: "open", errName: "SecurityError" });
    expect(logged()).not.toContain(REFUSAL);
  });
});
