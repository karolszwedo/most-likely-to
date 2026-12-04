import { beforeAll, describe, expect, it } from "vitest";
import { anonClient, newHost, newPlayerToken, type Host } from "./support/clients";
import { isRecord, seedGuest, seedRoom, type OwnRoom } from "./support/rooms";
import {
  EVENING_QUESTION_IDS,
  LOBBY_KEYS,
  admitLatecomer,
  endGame,
  joinRoom,
  keysOf,
  removePlayer,
  requestJoin,
  requestReturn,
  roomLink,
  roomLobby,
  roundOf,
  seedNextRound,
  seedSkipRound,
  seedStartGame,
  seedVote,
  setCohost,
  voteToRemove,
  withdrawRemovalVote,
  type Answer,
} from "./support/rounds";

// The room's vote to remove a player (S-31) through the roles' own doors: RPC with the publishable key, as the room's
// guests (anon with a player token: a co-host has no session either) and as the signed-in host, past the Worker.
// Oracle: PRD FR-032 and the NFR of the anonymous vote to remove a player, and Karol's decisions in
// context/changes/removal-vote/change.md: 1, a guest with no role or a co-host can be removed, never the host; 2, the
// "Za" of more than half of the other players remove, floor((players - 1) / 2) + 1, the host and the co-hosts voting
// like anyone; 3 and 9, every screen, the target's included, sees the vote's nick, the count of "Za" and how many are
// needed, never who gave them; 4, a vote opened at question N lapses when question N + 2 opens, one opened in the lobby
// at question 2, and the end of the game ends it; 5 and 10, a removal by vote is remove_player's (a new link code and
// channel key, the same removed screen); 7, a "Za" can be taken back, and the last one taken back ends the vote; 8, one
// vote at a time; 11, a vote that ends without a removal gives its target a pause of two questions. The refusals and
// their order, the threshold read anew when a leader removes someone and a leader removing a voter are written in
// context/changes/removal-vote/plan.md (Faza 1 #1 and #2). Every nick, count, threshold, question number and refusal
// expected here is written out by hand from the scenario, never computed. Where a refusal must change nothing, the test
// compares the vote and the players in the host's state right before and right after it, each refusal with arguments
// that would open a vote, add or take back a "Za" or remove someone if it got through. Which rows the private tables
// keep is the creator's view to check (supabase/tests/round_creator_view.test.sql), since no role can read them.
//
// vote_to_remove, withdraw_removal_vote and room_lobby's removal come from supabase/migrations/*_removal_vote.sql.
// Without it PostgREST answers both moves with PGRST202 (no such function), room_lobby gives no removal, and every test
// here is red on its own probe or on the state it reads.
//
// One sign-up per run, in beforeAll. One open room per host, so each room after the first opens with confirm_close,
// which closes the one before ("Nowa gra"); Vitest runs the suites in order, each suite's beforeAll right before its
// tests. Each room plays out once in its beforeAll, and each step's answer is kept and checked by its own test, so no
// test depends on another one having run. Nothing here reads who gave "Za": the one fact per player is me_for, on that
// player's own screen.

const anon = anonClient();
const [Q1] = EVENING_QUESTION_IDS;
// The whole pool, as the Worker would send it at any point of a game here; no room plays past question 3.
const POOL = [...EVENING_QUESTION_IDS];
// Not a player token: the Worker sends the cookie's 32-byte one or none.
const MALFORMED_TOKEN = "not-a-player-token";
// One past the 100 characters vote_to_remove reads as a nick, as remove_player does.
const LONG_NICK = "x".repeat(101);
// A link code and a channel key as the database makes them: 16 random bytes, base64url without padding.
const ROOM_CODE = /^[A-Za-z0-9_-]{22}$/;
const OK = { data: { ok: true }, error: null };
// The room's removal with no vote running and nobody on a pause.
const NO_VOTE = { vote: null, paused: [] };

let host: Host;
// Ola's token in the first room: in every later room, a token of another room.
let firstRoomToken: string;

beforeAll(async () => {
  host = await newHost();
});

// One answer as a word: ok, the refusal's reason or the error's code, never the call's arguments, which hold tokens.
// Never throws.
function outcomeOf(answer: Answer): string {
  if (answer.error) return `error ${answer.error.code}`;
  const data = answer.data;
  if (isRecord(data) && data.ok === true) return "ok";
  return isRecord(data) && typeof data.reason === "string" ? data.reason : "an unexpected shape";
}

// A step that is a precondition, not the thing under test. Throws on any failure: beforeAll only.
function mustAccept(step: string, answer: Answer): void {
  const outcome = outcomeOf(answer);
  if (outcome !== "ok") {
    throw new Error(`precondition failed: ${step} was refused: ${outcome}`);
  }
}

// A refusal exactly: data with ok false and the reason, and no error, whose details would carry a row's values.
function refusal(reason: string): { data: { ok: false; reason: string }; error: null } {
  return { data: { ok: false, reason }, error: null };
}

// A top-level field of a room_lobby answer; undefined when the answer has none. Never throws.
function fieldOf(answer: Answer, key: string): unknown {
  return isRecord(answer.data) ? answer.data[key] : undefined;
}

// The room's vote and pauses in a room_lobby answer. Never throws.
function removalOf(answer: Answer): unknown {
  return fieldOf(answer, "removal");
}

// The nicks of a room_lobby answer's players, in seat order; [] when it has none (a failed call included).
function nicksOf(answer: Answer): unknown[] {
  const players: unknown = fieldOf(answer, "players");
  return Array.isArray(players) ? (players as unknown[]).filter(isRecord).map((player) => player.nick) : [];
}

// The link code in a leader's room_lobby answer, to call with: "" when there is none, which the ways in take as
// unknown.
function codeText(answer: Answer): string {
  const code = fieldOf(answer, "link_token");
  return typeof code === "string" ? code : "";
}

// A try that must change nothing, with the host's state of the room right before and right after it.
interface Attempt {
  answer: Answer;
  before: Answer;
  after: Answer;
}

async function attempt(roomId: string, move: () => Promise<Answer>): Promise<Attempt> {
  const before = await roomLobby(host.client, roomId);
  const answer = await move();
  const after = await roomLobby(host.client, roomId);
  return { answer, before, after };
}

// Host, Ola and Bartek in the lobby: 3 players, so 2 of the 2 others remove (decision 2). First the refusals with no
// vote running, then Ola opens the vote over Bartek, then the refusals while it runs, then the host's "Za" removes him,
// the refusals after it, and Bartek comes back with the new code.
describe("the lobby: Ola opens a vote to remove Bartek, the host's Za removes him, and he comes back with the new link", () => {
  let room: OwnRoom;
  // Refused with no vote running: let through, each would open one.
  let olaVotesOla: Attempt;
  let olaVotesHost: Attempt;
  let olaVotesZenon: Attempt;
  let olaVotesLongNick: Attempt;
  let noTokenVotesBartek: Attempt;
  let malformedVotesBartek: Attempt;
  // The vote over Bartek.
  let olaOpens: Answer;
  let hostView: Answer;
  let olaView: Answer;
  let bartekView: Answer;
  // Refused while it runs: let through, each would add a "Za", which is the second of 2.
  let olaAgain: Attempt;
  let bartekVotesBartek: Attempt;
  let hostVotesOla: Attempt;
  // The host's "Za" removes Bartek.
  let hostVotes: Answer;
  let bartekAfter: Answer;
  let hostAfter: Answer;
  let olaAfter: Answer;
  let oldLink: Answer;
  // Refused after the removal: let through, each would open a vote, and with 2 players remove at once.
  let olaVotesBartekAgain: Attempt;
  let removedBartekVotesOla: Attempt;
  let bartekJoinsAgain: Answer;

  beforeAll(async () => {
    room = await seedRoom(host);
    const ola = await seedGuest(room.linkToken, "Ola");
    const bartek = await seedGuest(room.linkToken, "Bartek");
    firstRoomToken = ola.playerToken;

    olaVotesOla = await attempt(room.id, () => voteToRemove(anon, room.id, "Ola", ola.playerToken));
    olaVotesHost = await attempt(room.id, () => voteToRemove(anon, room.id, "Host", ola.playerToken));
    olaVotesZenon = await attempt(room.id, () => voteToRemove(anon, room.id, "Zenon", ola.playerToken));
    olaVotesLongNick = await attempt(room.id, () => voteToRemove(anon, room.id, LONG_NICK, ola.playerToken));
    noTokenVotesBartek = await attempt(room.id, () => voteToRemove(anon, room.id, "Bartek"));
    malformedVotesBartek = await attempt(room.id, () => voteToRemove(anon, room.id, "Bartek", MALFORMED_TOKEN));

    olaOpens = await voteToRemove(anon, room.id, "Bartek", ola.playerToken);
    hostView = await roomLobby(host.client, room.id);
    olaView = await roomLobby(anon, room.id, ola.playerToken);
    bartekView = await roomLobby(anon, room.id, bartek.playerToken);

    olaAgain = await attempt(room.id, () => voteToRemove(anon, room.id, "Bartek", ola.playerToken));
    bartekVotesBartek = await attempt(room.id, () => voteToRemove(anon, room.id, "Bartek", bartek.playerToken));
    hostVotesOla = await attempt(room.id, () => voteToRemove(host.client, room.id, "Ola"));

    hostVotes = await voteToRemove(host.client, room.id, "Bartek");
    bartekAfter = await roomLobby(anon, room.id, bartek.playerToken);
    hostAfter = await roomLobby(host.client, room.id);
    olaAfter = await roomLobby(anon, room.id, ola.playerToken);
    oldLink = await roomLink(room.linkToken);

    olaVotesBartekAgain = await attempt(room.id, () => voteToRemove(anon, room.id, "Bartek", ola.playerToken));
    removedBartekVotesOla = await attempt(room.id, () => voteToRemove(anon, room.id, "Ola", bartek.playerToken));
    // Decision 5: in the lobby he comes back by himself, with the new link, as a new phone does.
    bartekJoinsAgain = await joinRoom(codeText(hostAfter), "Bartek");
  });

  // Positive control: the vote must open, or a wrong address would look like a refusal everywhere.
  it("positive control: Ola, a guest, opens a vote to remove Bartek with exactly { ok: true }", () => {
    expect(olaOpens).toEqual(OK);
  });

  // Decisions 2, 3 and 9: the count and the threshold for everyone, the target too; who gave the Za for nobody.
  it("every screen sees the vote over Bartek with 1 Za of the 2 needed, and only Ola's screen says she gave it", () => {
    const vote = { nick: "Bartek", votes_for: 1, needed: 2 };

    expect(removalOf(hostView)).toEqual({ vote: { ...vote, me_for: false }, paused: [] });
    expect(removalOf(olaView)).toEqual({ vote: { ...vote, me_for: true }, paused: [] });
    expect(removalOf(bartekView)).toEqual({ vote: { ...vote, me_for: false }, paused: [] });
  });

  it("Bartek's state, the target's, has exactly the lobby's keys, removal among them", () => {
    expect(keysOf(bartekView.data)).toEqual(LOBBY_KEYS);
  });

  // Decision 2: the host votes like anyone, and its Za is the second of 2.
  it("the host's Za, the second of 2, removes Bartek: exactly { ok: true }, and his token opens the room no more", () => {
    expect(hostVotes).toEqual(OK);
    expect(bartekAfter).toEqual({ data: null, error: null });
    expect(nicksOf(hostAfter)).toEqual(["Host", "Ola"]);
  });

  // Decision 5, as FR-004: a new link code and a new channel key; and the vote ends with its target, with no pause.
  it("after the removal the room has a new link code and a new channel key, the old code is unknown, and no vote and no pause are left", () => {
    expect(fieldOf(hostAfter, "link_token")).toMatch(ROOM_CODE);
    expect(fieldOf(hostAfter, "link_token")).not.toBe(room.linkToken);
    expect(oldLink).toEqual({ data: { status: "unknown" }, error: null });
    expect(fieldOf(hostView, "channel_key")).toMatch(ROOM_CODE);
    expect(fieldOf(hostAfter, "channel_key")).toMatch(ROOM_CODE);
    expect(fieldOf(hostAfter, "channel_key")).not.toBe(fieldOf(hostView, "channel_key"));
    expect(fieldOf(olaAfter, "channel_key")).toBe(fieldOf(hostAfter, "channel_key"));
    expect(removalOf(hostAfter)).toEqual(NO_VOTE);
    expect(removalOf(olaAfter)).toEqual(NO_VOTE);
  });

  it("Bartek comes back with the new code through join_room: exactly { ok: true, room_id }", () => {
    expect(bartekJoinsAgain).toEqual({ data: { ok: true, room_id: room.id }, error: null });
  });

  // Decisions 1 and 2: nobody votes over themselves, and the host is no target.
  it.each([
    { who: "Ola voting to remove herself", reason: "removal_self", tried: () => olaVotesOla },
    { who: "Ola voting to remove the host", reason: "player_unknown", tried: () => olaVotesHost },
    { who: "Ola voting to remove a nick in no room", reason: "player_unknown", tried: () => olaVotesZenon },
    {
      who: "Ola voting to remove a nick of 101 characters",
      reason: "player_unknown",
      tried: () => olaVotesLongNick,
    },
    {
      who: "someone with no token voting to remove Bartek",
      reason: "room_unknown",
      tried: () => noTokenVotesBartek,
    },
  ])("$who gets $reason, and no vote opens and the players stay as they were", ({ reason, tried }) => {
    const { answer, before, after } = tried();

    expect(answer).toEqual(refusal(reason));
    expect(removalOf(before)).toEqual(NO_VOTE);
    expect(removalOf(after)).toEqual(NO_VOTE);
    expect(nicksOf(before)).toEqual(["Host", "Ola", "Bartek"]);
    expect(nicksOf(after)).toEqual(nicksOf(before));
  });

  // Not our client's input: an exception, as for a malformed token in a vote, with no row's values in details.
  it("voting to remove Bartek with a malformed player token is refused with 22023, and no vote opens", () => {
    const { answer, before, after } = malformedVotesBartek;

    expect(answer).toMatchObject({ data: null, error: { code: "22023", details: null } });
    expect(removalOf(before)).toEqual(NO_VOTE);
    expect(removalOf(after)).toEqual(NO_VOTE);
    expect(nicksOf(after)).toEqual(nicksOf(before));
  });

  // Decisions 2 and 8: one Za per player, none from the target, and one vote at a time.
  it.each([
    { who: "Ola, whose Za is in the vote, voting again", reason: "removal_already_for", tried: () => olaAgain },
    { who: "Bartek voting in the vote over himself", reason: "removal_self", tried: () => bartekVotesBartek },
    {
      who: "the host voting to remove Ola while the vote over Bartek runs",
      reason: "removal_busy",
      tried: () => hostVotesOla,
    },
  ])("$who gets $reason, and the vote and the players stay as they were", ({ reason, tried }) => {
    const { answer, before, after } = tried();

    expect(answer).toEqual(refusal(reason));
    expect(removalOf(before)).toEqual({
      vote: { nick: "Bartek", votes_for: 1, needed: 2, me_for: false },
      paused: [],
    });
    expect(removalOf(after)).toEqual(removalOf(before));
    expect(nicksOf(after)).toEqual(nicksOf(before));
  });

  it.each([
    {
      who: "Ola voting to remove Bartek, removed already",
      reason: "player_unknown",
      tried: () => olaVotesBartekAgain,
    },
    {
      who: "Bartek, removed, voting to remove Ola with his old token",
      reason: "room_unknown",
      tried: () => removedBartekVotesOla,
    },
  ])("$who gets $reason, and no vote opens and the players stay as they were", ({ reason, tried }) => {
    const { answer, before, after } = tried();

    expect(answer).toEqual(refusal(reason));
    expect(removalOf(before)).toEqual(NO_VOTE);
    expect(removalOf(after)).toEqual(NO_VOTE);
    expect(nicksOf(before)).toEqual(["Host", "Ola"]);
    expect(nicksOf(after)).toEqual(nicksOf(before));
  });
});

// Decision 2 with 5 players: 3 of the 4 others. Kuba and Ewa are co-hosts (decision 1): Ewa is the target, Kuba votes
// like anyone, and the host's Za is the third.
describe("5 players: two Za do not remove Ewa, a co-host, and the host's, the third, does", () => {
  let room: OwnRoom;
  let olaOpens: Answer;
  let afterOne: Answer;
  let kubaVotes: Answer;
  let kubaView: Answer;
  let ewaView: Answer;
  let hostVotes: Answer;
  let hostAfter: Answer;
  let ewaAfter: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    await seedGuest(room.linkToken, "Bartek");
    const kuba = await seedGuest(room.linkToken, "Kuba");
    const ewa = await seedGuest(room.linkToken, "Ewa");
    mustAccept("giving Kuba the role", await setCohost(host.client, room.id, "Kuba", true));
    mustAccept("giving Ewa the role", await setCohost(host.client, room.id, "Ewa", true));

    olaOpens = await voteToRemove(anon, room.id, "Ewa", ola.playerToken);
    afterOne = await roomLobby(host.client, room.id);
    kubaVotes = await voteToRemove(anon, room.id, "Ewa", kuba.playerToken);
    kubaView = await roomLobby(anon, room.id, kuba.playerToken);
    ewaView = await roomLobby(anon, room.id, ewa.playerToken);
    hostVotes = await voteToRemove(host.client, room.id, "Ewa");
    hostAfter = await roomLobby(host.client, room.id);
    ewaAfter = await roomLobby(anon, room.id, ewa.playerToken);
  });

  it("Ola opens a vote to remove Ewa, a co-host: exactly { ok: true }, 1 Za of the 3 needed", () => {
    expect(olaOpens).toEqual(OK);
    expect(removalOf(afterOne)).toEqual({
      vote: { nick: "Ewa", votes_for: 1, needed: 3, me_for: false },
      paused: [],
    });
  });

  it("Kuba, a co-host, gives the second Za: exactly { ok: true }, and with 2 of the 3 needed Ewa stays and sees the same count", () => {
    expect(kubaVotes).toEqual(OK);
    expect(nicksOf(kubaView)).toEqual(["Host", "Ola", "Bartek", "Kuba", "Ewa"]);
    expect(removalOf(kubaView)).toEqual({ vote: { nick: "Ewa", votes_for: 2, needed: 3, me_for: true }, paused: [] });
    expect(removalOf(ewaView)).toEqual({ vote: { nick: "Ewa", votes_for: 2, needed: 3, me_for: false }, paused: [] });
  });

  it("the host's Za, the third of 3, removes Ewa: exactly { ok: true }, her token opens the room no more, and no vote is left", () => {
    expect(hostVotes).toEqual(OK);
    expect(ewaAfter).toEqual({ data: null, error: null });
    expect(nicksOf(hostAfter)).toEqual(["Host", "Ola", "Bartek", "Kuba"]);
    expect(removalOf(hostAfter)).toEqual(NO_VOTE);
  });
});

// Decision 2 with 2 players: 1 of the 1 other, so opening the vote removes at once.
describe("2 players: the host's vote to remove Ola removes her at once", () => {
  let room: OwnRoom;
  let hostOpens: Answer;
  let hostAfter: Answer;
  let olaAfter: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");

    hostOpens = await voteToRemove(host.client, room.id, "Ola");
    hostAfter = await roomLobby(host.client, room.id);
    olaAfter = await roomLobby(anon, room.id, ola.playerToken);
  });

  it("the host opens a vote to remove Ola, the only other player: exactly { ok: true }, and its 1 Za of the 1 needed removes her", () => {
    expect(hostOpens).toEqual(OK);
    expect(olaAfter).toEqual({ data: null, error: null });
    expect(nicksOf(hostAfter)).toEqual(["Host"]);
    expect(removalOf(hostAfter)).toEqual(NO_VOTE);
  });
});

// Decisions 7 and 11 with 5 players (3 of 4 needed): Ola opens a vote over Bartek and Kuba gives the second Za; Ola
// takes hers back; Ewa, who gave none, and Kuba, over a nick with no vote, try to take one back; Kuba takes back the
// last one in the lobby, so Bartek is on a pause until question 2: a new vote over him is refused in the lobby and at
// question 1, and opens at question 2.
describe("Cofnij: the count falls, the last Za taken back ends the vote, and Bartek's pause lasts until question 2", () => {
  let room: OwnRoom;
  let olaOpens: Answer;
  let kubaVotes: Answer;
  let twoFor: Answer;
  let olaWithdraws: Answer;
  let olaAfterWithdrawing: Answer;
  let kubaAfterOla: Answer;
  // Refused: let through, each would take back Kuba's Za, the last one, and end the vote.
  let ewaWithdraws: Attempt;
  let kubaWithdrawsOla: Attempt;
  let noTokenWithdraws: Attempt;
  let kubaWithdraws: Answer;
  let afterLast: Answer;
  let bartekAfterLast: Answer;
  // Refused: let through, each would open a new vote over Bartek.
  let olaReopensInLobby: Attempt;
  let olaReopensAtOne: Attempt;
  let atTwo: Answer;
  let olaReopensAtTwo: Answer;
  let reopened: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    const bartek = await seedGuest(room.linkToken, "Bartek");
    const kuba = await seedGuest(room.linkToken, "Kuba");
    const ewa = await seedGuest(room.linkToken, "Ewa");

    olaOpens = await voteToRemove(anon, room.id, "Bartek", ola.playerToken);
    kubaVotes = await voteToRemove(anon, room.id, "Bartek", kuba.playerToken);
    twoFor = await roomLobby(host.client, room.id);

    olaWithdraws = await withdrawRemovalVote(anon, room.id, "Bartek", ola.playerToken);
    olaAfterWithdrawing = await roomLobby(anon, room.id, ola.playerToken);
    kubaAfterOla = await roomLobby(anon, room.id, kuba.playerToken);
    ewaWithdraws = await attempt(room.id, () => withdrawRemovalVote(anon, room.id, "Bartek", ewa.playerToken));
    kubaWithdrawsOla = await attempt(room.id, () => withdrawRemovalVote(anon, room.id, "Ola", kuba.playerToken));
    noTokenWithdraws = await attempt(room.id, () => withdrawRemovalVote(anon, room.id, "Bartek"));

    kubaWithdraws = await withdrawRemovalVote(anon, room.id, "Bartek", kuba.playerToken);
    afterLast = await roomLobby(host.client, room.id);
    bartekAfterLast = await roomLobby(anon, room.id, bartek.playerToken);

    olaReopensInLobby = await attempt(room.id, () => voteToRemove(anon, room.id, "Bartek", ola.playerToken));
    await seedStartGame(host, room.id, Q1);
    olaReopensAtOne = await attempt(room.id, () => voteToRemove(anon, room.id, "Bartek", ola.playerToken));
    await seedSkipRound(host, room.id, 1, POOL);
    atTwo = await roomLobby(host.client, room.id);
    olaReopensAtTwo = await voteToRemove(anon, room.id, "Bartek", ola.playerToken);
    reopened = await roomLobby(anon, room.id, ola.playerToken);
  });

  it("Ola opens a vote to remove Bartek and Kuba gives the second Za: both exactly { ok: true }, 2 of the 3 needed", () => {
    expect(olaOpens).toEqual(OK);
    expect(kubaVotes).toEqual(OK);
    expect(removalOf(twoFor)).toEqual({
      vote: { nick: "Bartek", votes_for: 2, needed: 3, me_for: false },
      paused: [],
    });
  });

  // Decision 7: Cofnij takes back the caller's own Za, and only it.
  it("Ola takes her Za back: exactly { ok: true }, the count falls from 2 to 1, and only Kuba's screen still says it gave one", () => {
    expect(olaWithdraws).toEqual(OK);
    expect(removalOf(olaAfterWithdrawing)).toEqual({
      vote: { nick: "Bartek", votes_for: 1, needed: 3, me_for: false },
      paused: [],
    });
    expect(removalOf(kubaAfterOla)).toEqual({
      vote: { nick: "Bartek", votes_for: 1, needed: 3, me_for: true },
      paused: [],
    });
  });

  it.each([
    { who: "Ewa, who gave no Za, taking one back", reason: "removal_not_for", tried: () => ewaWithdraws },
    {
      who: "Kuba taking back a Za over Ola, over whom no vote runs",
      reason: "removal_not_for",
      tried: () => kubaWithdrawsOla,
    },
    { who: "someone with no token taking a Za back", reason: "room_unknown", tried: () => noTokenWithdraws },
  ])("$who gets $reason, and the vote stays with Kuba's 1 Za", ({ reason, tried }) => {
    const { answer, before, after } = tried();

    expect(answer).toEqual(refusal(reason));
    expect(removalOf(before)).toEqual({
      vote: { nick: "Bartek", votes_for: 1, needed: 3, me_for: false },
      paused: [],
    });
    expect(removalOf(after)).toEqual(removalOf(before));
  });

  // Decisions 7 and 11: ended in the lobby, so a new vote over Bartek opens from question 2.
  it("Kuba takes back the last Za: exactly { ok: true }, the vote ends without a removal, and every screen, Bartek's too, sees his pause until question 2", () => {
    expect(kubaWithdraws).toEqual(OK);
    expect(nicksOf(afterLast)).toEqual(["Host", "Ola", "Bartek", "Kuba", "Ewa"]);
    expect(removalOf(afterLast)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 2 }] });
    expect(removalOf(bartekAfterLast)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 2 }] });
  });

  it.each([
    { when: "in the lobby", tried: () => olaReopensInLobby },
    { when: "at question 1", tried: () => olaReopensAtOne },
  ])("Ola opening a new vote over Bartek $when gets removal_paused, and nothing changes", ({ tried }) => {
    const { answer, before, after } = tried();

    expect(answer).toEqual(refusal("removal_paused"));
    expect(removalOf(before)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 2 }] });
    expect(removalOf(after)).toEqual(removalOf(before));
  });

  it("at question 2 the pause is over, and Ola opens a new vote over Bartek: exactly { ok: true }, 1 Za of the 3 needed", () => {
    expect(roundOf(atTwo)).toMatchObject({ number: 2, phase: "voting" });
    expect(removalOf(atTwo)).toEqual(NO_VOTE);
    expect(olaReopensAtTwo).toEqual(OK);
    expect(removalOf(reopened)).toEqual({
      vote: { nick: "Bartek", votes_for: 1, needed: 3, me_for: true },
      paused: [],
    });
  });
});

// Decision 4: a vote opened at question 1 lasts through question 2 and lapses when question 3 opens; a skip uses up a
// question too. Decision 11: then Bartek is on a pause until question 5. Host, Ola and Bartek: 2 of 2 needed.
describe("a vote opened at question 1 lasts through question 2 and lapses at question 3", () => {
  let room: OwnRoom;
  let olaOpens: Answer;
  let atOne: Answer;
  let atTwo: Answer;
  let atThree: Answer;
  let olaAtThree: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    await seedGuest(room.linkToken, "Bartek");
    await seedStartGame(host, room.id, Q1);

    olaOpens = await voteToRemove(anon, room.id, "Bartek", ola.playerToken);
    atOne = await roomLobby(host.client, room.id);
    await seedSkipRound(host, room.id, 1, POOL);
    atTwo = await roomLobby(host.client, room.id);
    await seedSkipRound(host, room.id, 2, POOL);
    atThree = await roomLobby(host.client, room.id);
    olaAtThree = await roomLobby(anon, room.id, ola.playerToken);
  });

  it("Ola opens a vote to remove Bartek at question 1: exactly { ok: true }, 1 Za of the 2 needed", () => {
    expect(olaOpens).toEqual(OK);
    expect(roundOf(atOne)).toMatchObject({ number: 1, phase: "voting" });
    expect(removalOf(atOne)).toEqual({ vote: { nick: "Bartek", votes_for: 1, needed: 2, me_for: false }, paused: [] });
  });

  it("at question 2 the vote opened at question 1 still runs with its 1 Za", () => {
    expect(roundOf(atTwo)).toMatchObject({ number: 2, phase: "voting" });
    expect(removalOf(atTwo)).toEqual({ vote: { nick: "Bartek", votes_for: 1, needed: 2, me_for: false }, paused: [] });
  });

  it("lapse at a question: when question 3 opens the vote is gone, Bartek stays, and his pause lasts until question 5", () => {
    expect(roundOf(atThree)).toMatchObject({ number: 3, phase: "voting" });
    expect(nicksOf(atThree)).toEqual(["Host", "Ola", "Bartek"]);
    expect(removalOf(atThree)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 5 }] });
    expect(removalOf(olaAtThree)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 5 }] });
  });
});

// Decision 4: a vote opened in the lobby lasts through question 1 and lapses when question 2 opens (the start counts as
// the first move); decision 11: then Bartek is on a pause until question 4. Host, Ola and Bartek: 2 of 2 needed.
describe("a vote opened in the lobby lasts through question 1 and lapses at question 2", () => {
  let room: OwnRoom;
  let olaOpens: Answer;
  let atOne: Answer;
  let atTwo: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    await seedGuest(room.linkToken, "Bartek");

    olaOpens = await voteToRemove(anon, room.id, "Bartek", ola.playerToken);
    await seedStartGame(host, room.id, Q1);
    atOne = await roomLobby(host.client, room.id);
    await seedSkipRound(host, room.id, 1, POOL);
    atTwo = await roomLobby(host.client, room.id);
  });

  it("Ola opens a vote to remove Bartek in the lobby, and at question 1 it still runs with its 1 Za", () => {
    expect(olaOpens).toEqual(OK);
    expect(roundOf(atOne)).toMatchObject({ number: 1, phase: "voting" });
    expect(removalOf(atOne)).toEqual({ vote: { nick: "Bartek", votes_for: 1, needed: 2, me_for: false }, paused: [] });
  });

  it("lapse in the lobby: when question 2 opens the vote opened in the lobby is gone, Bartek stays, and his pause lasts until question 4", () => {
    expect(roundOf(atTwo)).toMatchObject({ number: 2, phase: "voting" });
    expect(nicksOf(atTwo)).toEqual(["Host", "Ola", "Bartek"]);
    expect(removalOf(atTwo)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 4 }] });
  });
});

// Decision 4: the end of the game ends a vote, with no pause, and the pauses go with it. Host, Ola, Bartek and Kuba (2
// of 3 needed): in the lobby Ola opens a vote over Kuba and takes her Za back, so Kuba is on a pause until question 2;
// at question 1 she opens one over Bartek; then the host ends the game.
describe("Zakończ grę ends the vote over Bartek with no pause, and Kuba's pause goes too", () => {
  let room: OwnRoom;
  let beforeEnd: Answer;
  let ended: Answer;
  let afterEnd: Answer;
  let olaAfterEnd: Answer;
  // Refused: let through, each would open a vote in the closed room.
  let closedVote: Attempt;
  let closedWithdraw: Attempt;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    await seedGuest(room.linkToken, "Bartek");
    await seedGuest(room.linkToken, "Kuba");
    mustAccept("Ola's vote over Kuba", await voteToRemove(anon, room.id, "Kuba", ola.playerToken));
    mustAccept("Ola taking her Za back", await withdrawRemovalVote(anon, room.id, "Kuba", ola.playerToken));
    await seedStartGame(host, room.id, Q1);
    mustAccept("Ola's vote over Bartek", await voteToRemove(anon, room.id, "Bartek", ola.playerToken));

    beforeEnd = await roomLobby(host.client, room.id);
    ended = await endGame(host.client, room.id);
    afterEnd = await roomLobby(host.client, room.id);
    olaAfterEnd = await roomLobby(anon, room.id, ola.playerToken);
    closedVote = await attempt(room.id, () => voteToRemove(anon, room.id, "Kuba", ola.playerToken));
    closedWithdraw = await attempt(room.id, () => withdrawRemovalVote(anon, room.id, "Bartek", ola.playerToken));
  });

  it("before the end the vote over Bartek runs with 1 Za of the 2 needed, and Kuba is on a pause until question 2", () => {
    expect(removalOf(beforeEnd)).toEqual({
      vote: { nick: "Bartek", votes_for: 1, needed: 2, me_for: false },
      paused: [{ nick: "Kuba", free_from: 2 }],
    });
  });

  it("after Zakończ grę the closed room has no vote and no pause, for the host and for Ola, and nobody was removed", () => {
    expect(ended).toEqual(OK);
    expect(afterEnd).toMatchObject({ error: null, data: { status: "closed" } });
    expect(nicksOf(afterEnd)).toEqual(["Host", "Ola", "Bartek", "Kuba"]);
    expect(removalOf(afterEnd)).toEqual(NO_VOTE);
    expect(removalOf(olaAfterEnd)).toEqual(NO_VOTE);
  });

  it.each([
    { who: "Ola voting to remove Kuba once the game is ended", tried: () => closedVote },
    { who: "Ola taking back a Za over Bartek once the game is ended", tried: () => closedWithdraw },
  ])("$who gets room_closed, and no vote opens", ({ tried }) => {
    const { answer, before, after } = tried();

    expect(answer).toEqual(refusal("room_closed"));
    expect(removalOf(before)).toEqual(NO_VOTE);
    expect(removalOf(after)).toEqual(NO_VOTE);
    expect(nicksOf(after)).toEqual(nicksOf(before));
  });
});

// "Nowa gra" closes a lobby with a vote running and a pause: Host, Ola, Bartek and Kuba (2 of 3 needed), Kuba on a
// pause until question 2 and a vote over Bartek with Ola's Za. The new room stays open until the next suite's.
describe("Nowa gra closes a room with a vote running and a pause, and neither stays", () => {
  let room: OwnRoom;
  let next: OwnRoom;
  let beforeNew: Answer;
  let closedAfter: Answer;
  let nextView: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    await seedGuest(room.linkToken, "Bartek");
    await seedGuest(room.linkToken, "Kuba");
    mustAccept("Ola's vote over Kuba", await voteToRemove(anon, room.id, "Kuba", ola.playerToken));
    mustAccept("Ola taking her Za back", await withdrawRemovalVote(anon, room.id, "Kuba", ola.playerToken));
    mustAccept("Ola's vote over Bartek", await voteToRemove(anon, room.id, "Bartek", ola.playerToken));

    beforeNew = await roomLobby(host.client, room.id);
    // "Nowa gra" with the "guests are still in it" question answered.
    next = await seedRoom(host, { confirmClose: true });
    closedAfter = await roomLobby(host.client, room.id);
    nextView = await roomLobby(host.client, next.id);
  });

  it("before Nowa gra the lobby has the vote over Bartek with 1 Za of the 2 needed and Kuba on a pause until question 2", () => {
    expect(removalOf(beforeNew)).toEqual({
      vote: { nick: "Bartek", votes_for: 1, needed: 2, me_for: false },
      paused: [{ nick: "Kuba", free_from: 2 }],
    });
  });

  it("after Nowa gra the closed room has no vote and no pause, and the new room starts with none", () => {
    expect(closedAfter).toMatchObject({ error: null, data: { status: "closed" } });
    expect(removalOf(closedAfter)).toEqual(NO_VOTE);
    expect(nextView).toMatchObject({ error: null, data: { status: "lobby" } });
    expect(removalOf(nextView)).toEqual(NO_VOTE);
  });
});

// A leader's "Usuń" while a vote runs (plan, Faza 1 #1 and #2). Host, Ola, Bartek, Kuba, Ewa and Zosia: Ola opens a
// vote over Zosia, and the host removes Zosia herself; then, with 5 players (3 of 4 needed), Ola opens a vote over Ewa
// and the host gives the second Za, and the host removes Ola, a voter who is not the last: 4 players need 2, and only
// the host's Za is left.
describe("a leader removes the target of a vote, then a voter who is not the last", () => {
  let room: OwnRoom;
  let beforeZosia: Answer;
  let hostRemovesZosia: Answer;
  let afterZosia: Answer;
  let twoOfThree: Answer;
  let hostRemovesOla: Answer;
  let afterOla: Answer;
  let ewaAfterOla: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    await seedGuest(room.linkToken, "Bartek");
    await seedGuest(room.linkToken, "Kuba");
    const ewa = await seedGuest(room.linkToken, "Ewa");
    await seedGuest(room.linkToken, "Zosia");

    mustAccept("Ola's vote over Zosia", await voteToRemove(anon, room.id, "Zosia", ola.playerToken));
    beforeZosia = await roomLobby(host.client, room.id);
    hostRemovesZosia = await removePlayer(host.client, room.id, "Zosia");
    afterZosia = await roomLobby(host.client, room.id);

    mustAccept("Ola's vote over Ewa", await voteToRemove(anon, room.id, "Ewa", ola.playerToken));
    mustAccept("the host's Za", await voteToRemove(host.client, room.id, "Ewa"));
    twoOfThree = await roomLobby(host.client, room.id);
    hostRemovesOla = await removePlayer(host.client, room.id, "Ola");
    afterOla = await roomLobby(host.client, room.id);
    ewaAfterOla = await roomLobby(anon, room.id, ewa.playerToken);
  });

  it("the host removes Zosia, the target, while the vote over her runs: exactly { ok: true }, the vote goes with her, and nobody is on a pause", () => {
    expect(removalOf(beforeZosia)).toEqual({
      vote: { nick: "Zosia", votes_for: 1, needed: 3, me_for: false },
      paused: [],
    });
    expect(hostRemovesZosia).toEqual(OK);
    expect(nicksOf(afterZosia)).toEqual(["Host", "Ola", "Bartek", "Kuba", "Ewa"]);
    expect(removalOf(afterZosia)).toEqual(NO_VOTE);
  });

  // Without Ola's Za deleted with her, 2 Za would meet the new threshold of 2 and remove Ewa on one real Za.
  it("the host removes Ola, a voter who is not the last: exactly { ok: true }, 4 players need 2, her Za goes with her, and the host's 1 Za leaves Ewa in the room", () => {
    expect(removalOf(twoOfThree)).toEqual({
      vote: { nick: "Ewa", votes_for: 2, needed: 3, me_for: true },
      paused: [],
    });
    expect(hostRemovesOla).toEqual(OK);
    expect(nicksOf(afterOla)).toEqual(["Host", "Bartek", "Kuba", "Ewa"]);
    expect(removalOf(afterOla)).toEqual({ vote: { nick: "Ewa", votes_for: 1, needed: 2, me_for: true }, paused: [] });
    expect(removalOf(ewaAfterOla)).toEqual({
      vote: { nick: "Ewa", votes_for: 1, needed: 2, me_for: false },
      paused: [],
    });
  });
});

// A leader's "Usuń" while a vote runs, continued. Host, Ola, Bartek, Kuba and Ewa (3 of 4 needed): Ola opens a vote
// over Ewa and Bartek gives the second Za; the host removes Kuba, who gave none, so 4 players need 2 and the 2 Za
// remove Ewa in the same move. Then, with 3 players (2 of 2 needed), Ola opens a vote over Bartek and the host removes
// Ola, its last voter.
describe("a leader removes a player with no Za and the threshold falls to the Za gathered, then the vote's last voter", () => {
  let room: OwnRoom;
  let twoOfThree: Answer;
  let hostRemovesKuba: Answer;
  let afterKuba: Answer;
  let ewaAfter: Answer;
  let olaOpens: Answer;
  let hostRemovesOla: Answer;
  let afterOla: Answer;
  let bartekAfterOla: Answer;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    const bartek = await seedGuest(room.linkToken, "Bartek");
    await seedGuest(room.linkToken, "Kuba");
    const ewa = await seedGuest(room.linkToken, "Ewa");

    mustAccept("Ola's vote over Ewa", await voteToRemove(anon, room.id, "Ewa", ola.playerToken));
    mustAccept("Bartek's Za", await voteToRemove(anon, room.id, "Ewa", bartek.playerToken));
    twoOfThree = await roomLobby(host.client, room.id);
    hostRemovesKuba = await removePlayer(host.client, room.id, "Kuba");
    afterKuba = await roomLobby(host.client, room.id);
    ewaAfter = await roomLobby(anon, room.id, ewa.playerToken);

    olaOpens = await voteToRemove(anon, room.id, "Bartek", ola.playerToken);
    hostRemovesOla = await removePlayer(host.client, room.id, "Ola");
    afterOla = await roomLobby(host.client, room.id);
    bartekAfterOla = await roomLobby(anon, room.id, bartek.playerToken);
  });

  it("the host removes Kuba, who gave no Za: exactly { ok: true }, 4 players need 2, and the 2 Za remove Ewa in the same move", () => {
    expect(removalOf(twoOfThree)).toEqual({
      vote: { nick: "Ewa", votes_for: 2, needed: 3, me_for: false },
      paused: [],
    });
    expect(hostRemovesKuba).toEqual(OK);
    expect(ewaAfter).toEqual({ data: null, error: null });
    expect(nicksOf(afterKuba)).toEqual(["Host", "Ola", "Bartek"]);
    expect(removalOf(afterKuba)).toEqual(NO_VOTE);
  });

  // Without Ola's Za deleted with her, the vote would go on, and with 2 players its 1 Za would remove Bartek.
  it("the host removes Ola, the last voter of the vote over Bartek: exactly { ok: true }, the vote ends without a removal, and Bartek is on a pause until question 2", () => {
    expect(olaOpens).toEqual(OK);
    expect(hostRemovesOla).toEqual(OK);
    expect(nicksOf(afterOla)).toEqual(["Host", "Bartek"]);
    expect(removalOf(afterOla)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 2 }] });
    expect(removalOf(bartekAfterOla)).toEqual({ vote: null, paused: [{ nick: "Bartek", free_from: 2 }] });
  });
});

// A game: Host, Ola, Bartek, Kuba and Ewa (3 of 4 needed). Round 1 (Q1): the host and Ola, Bartek and Ewa vote, Kuba
// does not; then Ola, Bartek and Ewa vote to remove Kuba, and the removal reveals the round (step (a) of S-09). Round
// 2: Ola opens a vote over Ewa (4 players, 2 of 3 needed); Zosia, a latecomer, comes in through "Wpuść" (5 players, 3
// needed) and gives a Za; Ola comes back on another device (S-04) and her screen still says she gave one.
describe("a game: a vote removes Kuba, who has not voted, and reveals the round; a latecomer raises the threshold and votes; a voter back on another device keeps her Za", () => {
  let room: OwnRoom;
  let beforeRemoval: Answer;
  let ewaVotes: Answer;
  let afterRemoval: Answer;
  let kubaAfter: Answer;
  let withOla: Answer;
  let afterZosia: Answer;
  let zosiaVotes: Answer;
  let zosiaView: Answer;
  let olaBackView: Answer;
  let olaOldView: Answer;
  let strangerVotes: Attempt;

  beforeAll(async () => {
    room = await seedRoom(host, { confirmClose: true });
    const ola = await seedGuest(room.linkToken, "Ola");
    const bartek = await seedGuest(room.linkToken, "Bartek");
    const kuba = await seedGuest(room.linkToken, "Kuba");
    const ewa = await seedGuest(room.linkToken, "Ewa");
    await seedStartGame(host, room.id, Q1);

    // Round 1: the host and Bartek for Ola, Ola and Ewa for Bartek; Kuba does not vote.
    await seedVote(host.client, room.id, "Ola", undefined, 1);
    await seedVote(anon, room.id, "Bartek", ola.playerToken, 1);
    await seedVote(anon, room.id, "Ola", bartek.playerToken, 1);
    await seedVote(anon, room.id, "Bartek", ewa.playerToken, 1);
    beforeRemoval = await roomLobby(host.client, room.id);
    mustAccept("Ola's vote over Kuba", await voteToRemove(anon, room.id, "Kuba", ola.playerToken));
    mustAccept("Bartek's Za", await voteToRemove(anon, room.id, "Kuba", bartek.playerToken));
    ewaVotes = await voteToRemove(anon, room.id, "Kuba", ewa.playerToken);
    afterRemoval = await roomLobby(host.client, room.id);
    kubaAfter = await roomLobby(anon, room.id, kuba.playerToken);

    // Round 2: the new link code is the one from the host's state after the removal.
    await seedNextRound(host, room.id, 1, POOL);
    mustAccept("Ola's vote over Ewa", await voteToRemove(anon, room.id, "Ewa", ola.playerToken));
    withOla = await roomLobby(host.client, room.id);
    const zosiaToken = newPlayerToken();
    mustAccept("Zosia asking to join", await requestJoin(codeText(afterRemoval), "Zosia", zosiaToken));
    mustAccept("letting Zosia in", await admitLatecomer(host.client, room.id, "Zosia"));
    afterZosia = await roomLobby(host.client, room.id);
    zosiaVotes = await voteToRemove(anon, room.id, "Ewa", zosiaToken);
    zosiaView = await roomLobby(anon, room.id, zosiaToken);
    const olaBackToken = newPlayerToken();
    mustAccept("Ola asking to come back", await requestReturn(codeText(afterRemoval), "Ola", olaBackToken));
    mustAccept("letting Ola back", await admitLatecomer(host.client, room.id, "Ola"));
    olaBackView = await roomLobby(anon, room.id, olaBackToken);
    olaOldView = await roomLobby(anon, room.id, ola.playerToken);
    // Let through, a player of another room would add a Za.
    strangerVotes = await attempt(room.id, () => voteToRemove(anon, room.id, "Ewa", firstRoomToken));
  });

  it("round 1 waits for Kuba alone: the host, Ola, Bartek and Ewa have voted", () => {
    expect(roundOf(beforeRemoval)).toMatchObject({
      number: 1,
      phase: "voting",
      voted: ["Host", "Ola", "Bartek", "Ewa"],
    });
  });

  // Step (a) of S-09 on the vote's way: the round stops waiting for the removed player, and the reveal counts the 4
  // ballots cast: Ola 2 (the host and Bartek), Bartek 2 (Ola and Ewa).
  it("Ewa's Za, the third of 3, removes Kuba: exactly { ok: true }, and the removal reveals round 1 without him", () => {
    expect(ewaVotes).toEqual(OK);
    expect(kubaAfter).toEqual({ data: null, error: null });
    expect(nicksOf(afterRemoval)).toEqual(["Host", "Ola", "Bartek", "Ewa"]);
    expect(removalOf(afterRemoval)).toEqual(NO_VOTE);
    expect(roundOf(afterRemoval)).toMatchObject({
      number: 1,
      phase: "revealed",
      results: [
        { nick: "Host", votes: 0 },
        { nick: "Ola", votes: 2 },
        { nick: "Bartek", votes: 2 },
        { nick: "Ewa", votes: 0 },
      ],
      abstained: 0,
      ballots: 4,
    });
  });

  // Decision 2: everyone on the list counts, a latecomer let in too.
  it("Zosia, let in mid-game, raises the threshold of the vote over Ewa from 2 to 3, and her Za counts: exactly { ok: true }, 2 of the 3 needed", () => {
    expect(removalOf(withOla)).toEqual({ vote: { nick: "Ewa", votes_for: 1, needed: 2, me_for: false }, paused: [] });
    expect(nicksOf(afterZosia)).toEqual(["Host", "Ola", "Bartek", "Ewa", "Zosia"]);
    expect(removalOf(afterZosia)).toEqual({
      vote: { nick: "Ewa", votes_for: 1, needed: 3, me_for: false },
      paused: [],
    });
    expect(zosiaVotes).toEqual(OK);
    expect(removalOf(zosiaView)).toEqual({ vote: { nick: "Ewa", votes_for: 2, needed: 3, me_for: true }, paused: [] });
  });

  // S-04: the place moves to the new device with the same player, so the Za stays hers.
  it("Ola, back on another device through Wpuść, still sees her Za in the vote, and her old token opens the room no more", () => {
    expect(olaBackView).toMatchObject({ error: null, data: { me: "Ola" } });
    expect(removalOf(olaBackView)).toEqual({
      vote: { nick: "Ewa", votes_for: 2, needed: 3, me_for: true },
      paused: [],
    });
    expect(olaOldView).toEqual({ data: null, error: null });
  });

  it("Ola of the first room voting here with her token gets room_unknown, and the vote stays as it was", () => {
    const { answer, before, after } = strangerVotes;

    expect(answer).toEqual(refusal("room_unknown"));
    expect(removalOf(before)).toEqual({ vote: { nick: "Ewa", votes_for: 2, needed: 3, me_for: false }, paused: [] });
    expect(removalOf(after)).toEqual(removalOf(before));
    expect(nicksOf(after)).toEqual(nicksOf(before));
  });
});
