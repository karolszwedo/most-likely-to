import type { APIContext } from "astro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as GET_LOBBY } from "@/pages/api/rooms/[id]/lobby";
import { POST as POST_REMOVAL_VOTE } from "@/pages/api/rooms/[id]/removal-vote";
import { POST as POST_REMOVAL_WITHDRAW } from "@/pages/api/rooms/[id]/removal-withdraw";

// removal-vote (implementation review F1 of context/changes/removal-vote; decision 6 of change.md): a guest signed in to
// an account of their own leaves it in no Supabase gateway log next to their "Za" or "Cofnij". The screen fetches the
// room's state at once after its own move, before the bell wakes the others, so that fetch goes to the database without
// a session too. The oracle, written out by hand: a GET of /api/rooms/<id>/lobby with a cookie of the room in the
// token's form takes the client without a session; with no cookie of the room (the host) or with one in another form it
// takes the client with the session, as before. The same holds for a POST of "Za" and "Cofnij"
// (/api/rooms/<id>/removal-vote and /removal-withdraw; plan review F1, implementation review F4), where the host, with
// no such cookie, votes by the session. The middleware's half: tests/unit/middleware-session.test.ts.

// Both clients read astro:env, which the tests do not have: none here, so a request that gets past the route's own
// checks ends as service_unavailable, after it has picked its client.
const createClient = vi.hoisted(() => vi.fn(() => null));
const createSessionlessClient = vi.hoisted(() => vi.fn(() => null));
vi.mock("@/lib/supabase", () => ({ createClient, createSessionlessClient }));

const ROOM_ID = "3f2b8c1e-7a4d-4e9b-9c2a-5d6e7f8a9b0c";
// A guest's token as newPlayerToken makes it: 43 base64url characters.
const TOKEN = "AZaz09_-AZaz09_-AZaz09_-AZaz09_-AZaz09_-AZa";
const PLAYER_COOKIE = `mlt_player_${ROOM_ID}`;
// A Supabase session cookie, as a guest signed in to an account of their own has one.
const SESSION_COOKIE = "sb-project-auth-token";

// A case's cookies; a case without one of them leaves it out (undefined), as the it.each rows mix their keys.
type Cookies = Record<string, string | undefined>;

async function getLobby(cookies: Cookies): Promise<Response> {
  const url = new URL(`/api/rooms/${ROOM_ID}/lobby`, "https://most-likely-to.example");
  const context = {
    params: { id: ROOM_ID },
    request: new Request(url),
    url,
    cookies: { get: (name: string) => (Object.hasOwn(cookies, name) ? { value: cookies[name] } : undefined) },
    locals: { lang: "pl", user: null },
  };
  return GET_LOBBY(context as unknown as APIContext);
}

describe("GET /api/rooms/<id>/lobby and the session", () => {
  beforeEach(() => {
    createClient.mockClear();
    createSessionlessClient.mockClear();
  });

  it.each([
    { why: "a guest", cookies: { [PLAYER_COOKIE]: TOKEN } },
    { why: "a guest signed in to an account", cookies: { [PLAYER_COOKIE]: TOKEN, [SESSION_COOKIE]: "base64-session" } },
  ])("asks the database without a session for $why", async ({ cookies }) => {
    const response = await getLobby(cookies);

    expect(response.status).toBe(503);
    expect(createSessionlessClient).toHaveBeenCalledOnce();
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([
    { why: "the host, with no cookie of the room", cookies: { [SESSION_COOKIE]: "base64-session" } },
    { why: "a cookie of another room", cookies: { "mlt_player_9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d": TOKEN } },
    { why: "a cookie not in the token's form", cookies: { [PLAYER_COOKIE]: `${TOKEN}x` } },
  ])("asks the database with the session for $why", async ({ cookies }) => {
    const response = await getLobby(cookies);

    expect(response.status).toBe(503);
    expect(createClient).toHaveBeenCalledOnce();
    expect(createSessionlessClient).not.toHaveBeenCalled();
  });
});

// A POST of "Za" or "Cofnij" from the room's own page, with the target's nick; locals.user as the middleware leaves it
// (null for a guest's move with the room's cookie, the host's user without one).
async function postMove(
  route: typeof POST_REMOVAL_VOTE,
  cookies: Cookies,
  user: { id: string } | null,
): Promise<Response> {
  const url = new URL(`/api/rooms/${ROOM_ID}/removal-vote`, "https://most-likely-to.example");
  const context = {
    params: { id: ROOM_ID },
    request: new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: url.origin },
      body: JSON.stringify({ nick: "Bartek" }),
    }),
    url,
    cookies: { get: (name: string) => (Object.hasOwn(cookies, name) ? { value: cookies[name] } : undefined) },
    locals: { lang: "pl", user },
  };
  return route(context as unknown as APIContext);
}

describe("POST of Za and Cofnij in a vote to remove a player, and the session", () => {
  beforeEach(() => {
    createClient.mockClear();
    createSessionlessClient.mockClear();
    // actionAnswer's line for service_unavailable.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const routes = [
    { move: "Za", route: POST_REMOVAL_VOTE },
    { move: "Cofnij", route: POST_REMOVAL_WITHDRAW },
  ];

  it.each(routes)("asks the database without a session for a guest's $move", async ({ route }) => {
    const response = await postMove(route, { [PLAYER_COOKIE]: TOKEN, [SESSION_COOKIE]: "base64-session" }, null);

    expect(response.status).toBe(503);
    expect(createSessionlessClient).toHaveBeenCalledOnce();
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each(routes)("asks the database with the session for the host's $move", async ({ route }) => {
    const response = await postMove(route, { [SESSION_COOKIE]: "base64-session" }, { id: "host-user" });

    expect(response.status).toBe(503);
    expect(createClient).toHaveBeenCalledOnce();
    expect(createSessionlessClient).not.toHaveBeenCalled();
  });

  it.each(routes)(
    "asks the database with the session for $move with a cookie not in the token's form",
    async ({ route }) => {
      const response = await postMove(route, { [PLAYER_COOKIE]: `${TOKEN}x` }, { id: "host-user" });

      expect(response.status).toBe(503);
      expect(createClient).toHaveBeenCalledOnce();
      expect(createSessionlessClient).not.toHaveBeenCalled();
    },
  );
});
