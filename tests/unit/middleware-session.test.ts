import type { APIContext } from "astro";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { onRequest } from "@/middleware";

// removal-vote (context/changes/removal-vote/plan.md, Faza 2 #2; plan review, F1; decision 6 of
// context/changes/removal-vote/change.md): a guest's "Za" or "Cofnij" in a vote to remove a player carries no session to
// Supabase in any call of the request, the middleware's included, so a guest signed in to an account of their own
// leaves it in no gateway log next to the move. The oracle, written out by hand from the plan: with a cookie of the room
// in the token's form, a POST to /api/rooms/<id>/removal-vote or /removal-withdraw asks Auth nothing (auth.getUser never
// called, no session client made at all, as a client only made may refresh an expired session) and gets no user; the
// host (no such cookie), every other route and a GET are read as before, once. Implementation review, F1: a GET of the
// room's state with such a cookie asks Auth nothing too, as the screen fetches it at once after its own "Za", before the
// bell wakes the others; a POST to it, or a GET with no cookie of that room, is read as before. Implementation review,
// F4: the paths with a slash at the end, which Astro hands to the same routes, are the same requests.

// The middleware's own module from astro, and the Supabase clients, which read astro:env: neither loads in the tests.
vi.mock("astro:middleware", () => ({
  defineMiddleware: (handler: unknown) => handler,
}));
const getUser = vi.hoisted(() => vi.fn());
const createClient = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ createClient, getPublicSupabaseConfig: () => null }));

const ROOM_ID = "3f2b8c1e-7a4d-4e9b-9c2a-5d6e7f8a9b0c";
const OTHER_ROOM_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
// A guest's token as newPlayerToken makes it: 43 base64url characters.
const TOKEN = "AZaz09_-AZaz09_-AZaz09_-AZaz09_-AZaz09_-AZa";
const PLAYER_COOKIE = `mlt_player_${ROOM_ID}`;
// A Supabase session cookie, as a guest signed in to an account of their own has one.
const SESSION_COOKIE = "sb-project-auth-token";
const HOST = { id: "host-user" };

// A case's cookies; a case without one of them leaves it out (undefined), as the it.each rows mix their keys.
type Cookies = Record<string, string | undefined>;

function request(method: string, path: string, cookies: Cookies) {
  const url = new URL(`https://game.example${path}`);
  const locals: { user?: unknown; lang?: unknown } = {};
  const context = {
    request: new Request(url, { method }),
    url,
    cookies: { get: (name: string) => (Object.hasOwn(cookies, name) ? { value: cookies[name] } : undefined) },
    locals,
    redirect: (to: string) => new Response(null, { status: 302, headers: { Location: to } }),
  };
  return { context: context as unknown as APIContext, locals };
}

const next = () => Promise.resolve(new Response("ok"));

beforeEach(() => {
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: HOST }, error: null });
  createClient.mockReset();
  createClient.mockReturnValue({ auth: { getUser } });
});

describe("the middleware and a guest's move in a vote to remove a player, and a guest's fetch of the room's state", () => {
  it.each([
    { why: "Za", path: `/api/rooms/${ROOM_ID}/removal-vote`, cookies: { [PLAYER_COOKIE]: TOKEN } },
    { why: "Cofnij", path: `/api/rooms/${ROOM_ID}/removal-withdraw`, cookies: { [PLAYER_COOKIE]: TOKEN } },
    {
      why: "Za by a guest signed in to an account",
      path: `/api/rooms/${ROOM_ID}/removal-vote`,
      cookies: { [PLAYER_COOKIE]: TOKEN, [SESSION_COOKIE]: "base64-session" },
    },
    {
      why: "Cofnij by a guest signed in to an account",
      path: `/api/rooms/${ROOM_ID}/removal-withdraw`,
      cookies: { [PLAYER_COOKIE]: TOKEN, [SESSION_COOKIE]: "base64-session" },
    },
    {
      why: "Za at the path with a slash at the end",
      path: `/api/rooms/${ROOM_ID}/removal-vote/`,
      cookies: { [PLAYER_COOKIE]: TOKEN, [SESSION_COOKIE]: "base64-session" },
    },
    {
      why: "fetch of the room's state at the path with a slash at the end",
      method: "GET",
      path: `/api/rooms/${ROOM_ID}/lobby/`,
      cookies: { [PLAYER_COOKIE]: TOKEN, [SESSION_COOKIE]: "base64-session" },
    },
    {
      why: "fetch of the room's state",
      method: "GET",
      path: `/api/rooms/${ROOM_ID}/lobby`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
    {
      why: "fetch of the room's state, signed in to an account",
      method: "GET",
      path: `/api/rooms/${ROOM_ID}/lobby`,
      cookies: { [PLAYER_COOKIE]: TOKEN, [SESSION_COOKIE]: "base64-session" },
    },
  ])("asks Auth nothing for a guest's $why", async ({ method = "POST", path, cookies }) => {
    const { context, locals } = request(method, path, cookies);

    const answer = await onRequest(context, next);

    expect(getUser).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
    expect(locals.user).toBeNull();
    expect(answer instanceof Response && answer.status).toBe(200);
  });

  it.each([
    { why: "the host's Za, with no cookie of the room", method: "POST", path: `/api/rooms/${ROOM_ID}/removal-vote` },
    {
      why: "the host's Cofnij, with no cookie of the room",
      method: "POST",
      path: `/api/rooms/${ROOM_ID}/removal-withdraw`,
    },
    {
      why: "Za with a cookie of another room",
      method: "POST",
      path: `/api/rooms/${OTHER_ROOM_ID}/removal-vote`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
    {
      why: "Za with a cookie not in the token's form",
      method: "POST",
      path: `/api/rooms/${ROOM_ID}/removal-vote`,
      cookies: { [PLAYER_COOKIE]: `${TOKEN}x` },
    },
    {
      why: "Za on a room id not in the id's form",
      method: "POST",
      path: "/api/rooms/room/removal-vote",
      cookies: { mlt_player_room: TOKEN },
    },
    {
      why: "Za at a longer path",
      method: "POST",
      path: `/api/rooms/${ROOM_ID}/removal-vote/x`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
    {
      why: "a leader's Usun on another route",
      method: "POST",
      path: `/api/rooms/${ROOM_ID}/remove`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
    { why: "a round's vote", method: "POST", path: `/api/rooms/${ROOM_ID}/vote`, cookies: { [PLAYER_COOKIE]: TOKEN } },
    {
      why: "a GET of the Za route",
      method: "GET",
      path: `/api/rooms/${ROOM_ID}/removal-vote`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
    {
      why: "the host's fetch of the room's state, with no cookie of the room",
      method: "GET",
      path: `/api/rooms/${ROOM_ID}/lobby`,
    },
    {
      why: "the room's state with a cookie of another room",
      method: "GET",
      path: `/api/rooms/${OTHER_ROOM_ID}/lobby`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
    {
      why: "the room's state with a cookie not in the token's form",
      method: "GET",
      path: `/api/rooms/${ROOM_ID}/lobby`,
      cookies: { [PLAYER_COOKIE]: `${TOKEN}x` },
    },
    {
      why: "a POST to the room's state",
      method: "POST",
      path: `/api/rooms/${ROOM_ID}/lobby`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
    {
      why: "the room's page",
      method: "GET",
      path: `/r/${ROOM_ID}`,
      cookies: { [PLAYER_COOKIE]: TOKEN },
    },
  ])("reads the user once for $why", async ({ method, path, cookies = {} }) => {
    const { context, locals } = request(method, path, cookies);

    await onRequest(context, next);

    expect(createClient).toHaveBeenCalledOnce();
    expect(getUser).toHaveBeenCalledOnce();
    expect(locals.user).toBe(HOST);
  });
});
