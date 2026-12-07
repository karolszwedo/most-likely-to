// Smoke test: proves the built app, the Cloudflare adapter and the Supabase auth flow still work together.
// Zero dependencies on purpose. Run against a live server: BASE_URL=http://localhost:4321 npm run smoke
// Signs in with the fixed test account SMOKE_EMAIL / SMOKE_PASSWORD (npm run smoke reads them from .dev.vars,
// environment variables win) and creates no accounts: the project has "Confirm email" on. The room steps open rooms on
// that account and join them as guests; the end of the run deletes every ended game of that account with its guests
// (S-13, deleteSteps), so at most the room "Nowa gra" opens at the end stays, in the lobby, and the next run closes it.
// SMOKE_OAUTH=1 also follows Supabase one hop on to discord.com and accounts.google.com. That needs both providers
// enabled in the Supabase project, so CI (local Supabase, no providers) runs without it.
// SMOKE_GAME=0 skips the evening's steps (S-03: the next question, a late vote, a skip, the end; S-10: a proposal;
// game-length: the refusals of "Jeszcze 5 pytań") and prints them as skipped: for production while it still runs a
// Worker without them, between `npx supabase db push` and the merge
// (context/archive/2026-10-15-full-game-evening/plan.md, Faza 6). SMOKE_ROUND=0 skips the round's steps and the
// evening's after them, as S-02 needed it (context/archive/2026-10-13-first-live-round/plan.md, Faza 6).
// SMOKE_LIST=0 skips the host's review of the game's question list (S-06: "Przejrzyj pytania" and the moves on the list,
// with the number of the game's questions they change, game-length, in the room "Nowa gra" opens at the end) and prints
// them as skipped: for production while it still runs a Worker without the list's routes, between
// `npx supabase db push` and the merge (context/archive/2026-10-24-question-list-review/plan.md, Faza 2 #8). The game
// itself always plays with no list, so "Zacznij grę" with no review is checked on every run. The removal of a player
// (S-09) and the vote to remove a player (S-31) stand on that room and its guests, so SMOKE_LIST=0 skips them too.

import { randomUUID } from "node:crypto";

const missing = ["SMOKE_EMAIL", "SMOKE_PASSWORD"].filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Missing ${missing.join(", ")}: add the test account to .dev.vars (AGENTS.md, Testing)`);
  process.exit(1);
}

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const email = process.env.SMOKE_EMAIL;
const password = process.env.SMOKE_PASSWORD;
const OAUTH = process.env.SMOKE_OAUTH === "1";
const ROUND = process.env.SMOKE_ROUND !== "0";
// The evening goes on from the round's reveal, so it needs the round's steps.
const GAME = ROUND && process.env.SMOKE_GAME !== "0";
// The list's steps need no round: they run in a room of their own, still in the lobby.
const LIST = process.env.SMOKE_LIST !== "0";
// The session's cookies are Secure on every server but the dev one (src/lib/supabase.ts), so only a run on https
// (production) checks it: `npm run dev` on http sets them without.
const HTTPS = BASE_URL.startsWith("https://");
const jar = new Map();

function cookieHeader(cookies = jar) {
  return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

// Returns the names this response set (not the ones it cleared), so a step checks its own cookies and not what an
// earlier step left in the jar, and which of them are HttpOnly and which Secure.
function storeCookies(response, cookies = jar) {
  const set = [];
  const httpOnly = [];
  const secure = [];
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const [name, ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
    if (expired) cookies.delete(name.trim());
    else {
      cookies.set(name.trim(), rest.join("="));
      set.push(name.trim());
      if (attrs.some((a) => a.trim().toLowerCase() === "httponly")) httpOnly.push(name.trim());
      if (attrs.some((a) => a.trim().toLowerCase() === "secure")) secure.push(name.trim());
    }
  }
  return { set, httpOnly, secure };
}

// `cookies`: a jar of its own (one per player in the room steps). `form`: an object, or [name, value] pairs for repeated
// fields. `json`: a value sent as a JSON body, as the room screen sends the round's actions (their routes want this
// Content-Type and the app's Origin, src/lib/rooms/json-route.ts). `acceptLanguage`: a browser's languages; without it
// Node's fetch asks for "*", any language, as a bot does. `readBody`: also return the response text. The response's
// headers come back too, for the steps that check them (securityHeaders).
async function request(path, { method = "GET", form, json, cookies = jar, acceptLanguage, readBody = false } = {}) {
  let contentType;
  let body;
  if (form) {
    contentType = "application/x-www-form-urlencoded";
    body = new URLSearchParams(form).toString();
  } else if (json !== undefined) {
    contentType = "application/json";
    body = JSON.stringify(json);
  }
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(cookies),
      Origin: BASE_URL,
      ...(acceptLanguage ? { "Accept-Language": acceptLanguage } : {}),
      ...(contentType ? { "Content-Type": contentType } : {}),
    },
    body,
  });
  const { set, httpOnly, secure } = storeCookies(response, cookies);
  const result = {
    status: response.status,
    location: response.headers.get("location") ?? "",
    headers: response.headers,
    cookies: set,
    httpOnly,
    secure,
  };
  return readBody ? { ...result, body: await response.text() } : result;
}

// Supabase authorize URL from each OAuth start step, for the SMOKE_OAUTH steps that follow it.
const authorizeUrls = new Map();

async function startOAuth(provider) {
  const result = await request("/api/auth/oauth", { method: "POST", form: { provider } });
  authorizeUrls.set(provider, result.location);
  return result;
}

// One hop on from Supabase, without the app's cookies or Origin. Supabase answers 302 to the provider only when the
// provider is enabled with a client id; a disabled one gives 400. A wrong id, secret or redirect at the provider
// still passes here: only a real sign-in catches those.
async function followToProvider(provider) {
  const url = authorizeUrls.get(provider) ?? "";
  if (!url.startsWith("http")) {
    return { status: 0, location: "(no Supabase URL from the start step)", cookies: [], httpOnly: [] };
  }
  const response = await fetch(url, { redirect: "manual" });
  return { status: response.status, location: response.headers.get("location") ?? "", cookies: [], httpOnly: [] };
}

// The screen's language (S-27): each step's own jar, or the one the switch put its cookie in, so no other step's page
// turns English. The sign-in page stands for every page, as it needs neither a session nor a room; its language is the
// <html lang> the page declares.
const langJar = new Map();
const POLISH_PAGE = /<html\b[^>]* lang="pl"/;
const ENGLISH_PAGE = /<html\b[^>]* lang="en"/;

function signInPage(cookies, acceptLanguage) {
  return request("/auth/signin", { cookies, acceptLanguage, readBody: true });
}

function pickLanguage(lang, next, cookies) {
  return request("/api/lang", { method: "POST", form: { lang, next }, cookies });
}

// Addresses of another site as the switch's way back; a browser reads a backslash as a slash. The answer is the first one
// that leads anywhere but home, else the first.
const FOREIGN_NEXT = ["https://evil.com", "//evil.com", "/\\evil.com"];

async function foreignNext() {
  const results = [];
  for (const next of FOREIGN_NEXT) results.push(await pickLanguage("en", next, new Map()));
  return results.find((result) => result.status !== 303 || result.location !== "/") ?? results[0];
}

// A game no room has, new on every run (S-26): the history page's 302 without a session and its 404 for the host. The
// page answers only a lowercase UUID (UUID_PATTERN in src/lib/rooms/tokens.ts), which randomUUID gives.
const UNKNOWN_GAME = randomUUID();

const steps = [
  ["home renders", () => request("/"), { status: 200 }],
  // The screen's language (S-27, src/lib/i18n/screen-lang.ts): Polish when nothing asks for one, the browser's when it
  // does, and the switch's pick (POST /api/lang, a cookie only the server reads, Secure on https) before the browser's.
  // A language the game has not changes nothing, and the way back never leads off the game.
  ["a page with no language asked for is Polish", () => signInPage(new Map()), { status: 200, body: POLISH_PAGE }],
  [
    "a page follows an English browser",
    () => signInPage(new Map(), "en-US,en;q=0.9"),
    { status: 200, body: ENGLISH_PAGE },
  ],
  [
    "the language switch keeps English in a cookie",
    () => pickLanguage("en", "/auth/signin", langJar),
    { status: 303, exact: "/auth/signin", cookie: "mlt-lang", httpOnly: "mlt-lang", secure: "mlt-lang" },
  ],
  [
    "the kept language comes before the browser's",
    () => signInPage(langJar, "pl"),
    { status: 200, body: ENGLISH_PAGE },
  ],
  [
    "the language switch refuses a language the game has not",
    () => pickLanguage("de", "/", new Map()),
    { status: 400, noCookie: "mlt-lang" },
  ],
  ["the language switch never leads off the game", foreignNext, { status: 303, exact: "/" }],
  // "Twoje gry", the host's list of own games, is for a signed-in host only (PROTECTED_ROUTES in src/middleware.ts).
  ["gry redirects anonymous user", () => request("/gry"), { status: 302, location: "/auth/signin" }],
  // So is the history of one game (S-26, /gry/<id>), before anything asks the database.
  [
    "game history redirects anonymous user",
    () => request(`/gry/${UNKNOWN_GAME}`),
    { status: 302, location: "/auth/signin" },
  ],
  // Sign-up is gone; old links to it must land on the sign-in page, not on a 404.
  ["signup redirects to signin", () => request("/auth/signup"), { status: 302, exact: "/auth/signin" }],
  [
    "signin rejects wrong password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password: "wrong" } }),
    { status: 302, location: "/auth/signin?error=" },
  ],
  [
    "signin accepts correct password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password } }),
    // Only the server reads the session cookie, so scripts must not see it, and on https it is Secure, so it never
    // travels over http (src/lib/supabase.ts).
    { status: 302, exact: "/", httpOnly: "-auth-token", secure: "-auth-token" },
  ],
  ["gry renders for signed-in user", () => request("/gry"), { status: 200 }],
  ["signout clears session", () => request("/api/auth/signout", { method: "POST" }), { status: 302, exact: "/" }],
  ["gry redirects after signout", () => request("/gry"), { status: 302, location: "/auth/signin" }],
  // OAuth steps run signed out, after the password steps, so they cannot disturb them. auth-js also writes per-flow
  // verifier cookies, but the callback (exchangeCodeForSession without a flow id) reads only the fixed
  // <storageKey>-code-verifier, so that is the one to check: if a library update stops writing it, sign-in breaks.
  [
    "oauth start sends discord to Supabase",
    () => startOAuth("discord"),
    {
      status: 302,
      contains: ["/auth/v1/authorize?provider=discord"],
      cookie: "-auth-token-code-verifier",
      httpOnly: "-auth-token",
      secure: "-auth-token",
    },
  ],
  [
    "oauth start sends google to Supabase",
    () => startOAuth("google"),
    {
      status: 302,
      contains: ["/auth/v1/authorize?provider=google", "prompt=select_account"],
      cookie: "-auth-token-code-verifier",
      httpOnly: "-auth-token",
      secure: "-auth-token",
    },
  ],
  [
    "oauth start rejects unknown provider",
    () => request("/api/auth/oauth", { method: "POST", form: { provider: "github" } }),
    { status: 302, location: "/auth/signin?error=unsupported_provider" },
  ],
  [
    "callback without code",
    () => request("/api/auth/callback"),
    { status: 302, location: "/auth/signin?error=bad_oauth_callback" },
  ],
  [
    "callback passes on cancelled consent",
    () => request("/api/auth/callback?error=access_denied"),
    { status: 302, location: "/auth/signin?error=access_denied" },
  ],
  [
    "callback turns free text into unknown",
    () => request(`/api/auth/callback?error=${encodeURIComponent("<b>not a code</b>")}`),
    { status: 302, exact: "/auth/signin?error=unknown" },
  ],
  ...(OAUTH
    ? [
        [
          "Supabase sends discord on to discord.com",
          () => followToProvider("discord"),
          { status: 302, location: "https://discord.com/" },
        ],
        [
          "Supabase sends google on to accounts.google.com",
          () => followToProvider("google"),
          { status: 302, location: "https://accounts.google.com/" },
        ],
      ]
    : []),
];

// S-01 rooms (context/archive/2026-10-07-room-lobby/plan.md), on a jar of their own: the host signs in again and opens a room.
// confirm_close=1, so guests left in the open room by an interrupted earlier run cannot block "Nowa gra".
const hostJar = new Map();
// Same ids as CATEGORIES in src/data/questions.ts.
const CATEGORY_IDS = [
  "na-co-dzien",
  "imprezy",
  "przyszlosc",
  "wpadki-i-obciach",
  "gry-i-internet",
  "podroze-i-przygody",
  "sport-i-wyzwania",
  "praca-i-szkola",
];
const HOME = /^\/$/;
const ROOM_PATH = /^\/r\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const LINK_IN_PAGE = /\/j\/([A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/;
// The players' link in a leader's view of the room's state (S-09, linkUrl): the server's own origin, /j/ and the code.
const LINK_IN_VIEW = /"linkUrl":"https?:\/\/[^"]+\/j\/([A-Za-z0-9_-]{22})"/;
// The room's channel key in every player's view of the room's state (players-only-live-channel, channel_key): 22
// base64url characters, of which the topic of the room's emotes is made.
const CHANNEL_KEY_IN_VIEW = /"channel_key":"([A-Za-z0-9_-]{22})"/;
// The public key of the Worker's signature on the players' topic (room-chat, Faza 1) among the room screen's props, as
// Astro serializes an island's props ([0, value] for a plain value) once its entities are decoded: a raw P-256 key in
// base64url, 65 bytes (0x04, then x and y), so 87 characters starting with "B". A Worker without LIVE_SIGNING_KEY gives
// null here, which does not match. The public key only: the step prints nothing of it.
const SIGNING_KEY_IN_PAGE = /"signingKey":\[0,"B[A-Za-z0-9_-]{86}"\]/;
// The key of KLIPY's gif search among the room screen's props (room-chat-gifs, Faza 2 #3), serialized the same way, in
// the shape getGifSearchKey (src/lib/rooms/gif-key.ts) hands on: 8 to 128 characters that need no encoding in the
// search's path. A Worker without KLIPY_API_KEY, or with one of another shape, gives null here, which does not match.
// The step prints nothing of it: in production it is the game's own key.
const GIF_SEARCH_KEY_IN_PAGE = /"gifSearchKey":\[0,"[A-Za-z0-9_-]{8,128}"\]/;
// A link code in a location (/j/<code>?error=…) is printed masked.
const LINK_IN_LOCATION = /\/j\/[A-Za-z0-9_-]{22}/g;
const mask = (location) => location.replace(LINK_IN_LOCATION, "/j/<code>");
const NICK_TAKEN = /^\/j\/[A-Za-z0-9_-]{22}\?error=nick_taken$/;
// Filled in as the steps run. Never printed: the link code opens the room, and the channel key is the room's players'
// only. listRoom: the room "Nowa gra" opens at the end, where the host reviews the game's question list (S-06) and then
// removes a guest (S-09), which gives the room a new link code (newLink) and a new channel key
// (players-only-live-channel; channelKey: the key from before the removal).
const room = { id: "", link: "" };
const listRoom = { id: "", link: "", newLink: "", channelKey: "" };
// Ola's jar: she votes, makes a leader's move as a co-host (S-07) and checks the lobby again after the game is over.
// The second guest ("ola") keeps a jar too, to vote, and to send the vote that comes late. So do the two latecomers of
// the round (S-08), whose requests the steps follow: Kuba, let in, and Ula, turned away, and Ela, the guest of the
// list's room, whose view of it the steps check, and Zosia, the guest the host removes from that room (S-09), whose
// cookie must open nothing afterwards. Every other guest gets a fresh jar.
const olaJar = new Map();
const secondGuestJar = new Map();
const kubaJar = new Map();
// Kuba's other browser (S-04): no room's cookie, so he asks to come back to his place, and the host lets him back.
const kubaBackJar = new Map();
const ulaJar = new Map();
const elaJar = new Map();
const zosiaJar = new Map();

function newRoom({ confirmClose }) {
  const form = [["nick", "Smoke host"], ...CATEGORY_IDS.map((id) => ["category", id])];
  if (confirmClose) form.push(["confirm_close", "1"]);
  return request("/api/rooms", { method: "POST", form, cookies: hostJar });
}

// link: the room's link code, the main room's unless given.
function join(nick, cookies, link = room.link) {
  return request("/api/rooms/join", { method: "POST", form: { link, nick }, cookies });
}

function lobby(roomId, cookies) {
  return request(`/api/rooms/${roomId}/lobby`, { cookies, readBody: true });
}

// A latecomer's own request, by the room's cookie in their jar (GET /api/rooms/<id>/request, the waiting screen's look).
function requestState(cookies) {
  return request(`/api/rooms/${room.id}/request`, { cookies, readBody: true });
}

// That answer, its whole text: the state, the nick while the request waits, after "Odrzuć" and once the place moved to
// another browser (S-04), and returning: true for a request to come back; never the question, the players or anyone
// else's request. Any order of the keys, and exactly these keys: as many commas as pairs between them (the nicks here
// hold no commas or braces).
function requestAnswer(state, nick, returning = false) {
  const parts = [`"state":"${state}"`];
  if (nick !== undefined) parts.push(`"nick":"${nick}"`);
  if (returning) parts.push('"returning":true');
  const each = parts.map((part) => `(?=[^{}]*${part})`).join("");
  return new RegExp(`^\\{${each}[^{},]*(?:,[^{},]*){${parts.length - 1}}\\}$`);
}

// Discord's preview, or a guest opening the link again. One fresh jar for all three, so a later open sends back
// whatever an earlier one set; the cookies of every response count. Status and Location of the first response that is
// not 200, if any.
async function openLinkThreeTimes() {
  const cookies = new Map();
  const results = [];
  for (let i = 0; i < 3; i++) results.push(await request(`/j/${room.link}`, { cookies }));
  const shown = results.find((result) => result.status !== 200) ?? results[0];
  return { ...shown, cookies: results.flatMap((r) => r.cookies), httpOnly: results.flatMap((r) => r.httpOnly) };
}

// The link's preview card (join-page-ui, P1): what Discord, Messenger or WhatsApp read from the <head> of the link's
// page. The game's own text, the same for every room and state, in the language of the one who copied the link (S-27,
// decision 10): link.preview in src/lib/i18n/pl/link.ts, and in src/lib/i18n/en/link.ts for a link that ends in
// ?lang=en (LINK_CARD_EN). A .mjs script imports no TS, so the texts are written out here too; change the two together,
// each with its dictionary. theme-color is the game's
// background, the --background of .dark, with the other places the comment at theme-color in src/layouts/Layout.astro
// lists.
const LINK_CARD = {
  "og:site_name": "Most Likely To",
  "og:title": "Dołącz do gry",
  "og:description":
    "Kto z nas najprawdopodobniej…? …zasnąłby na własnej imprezie? …nadałby imię swojemu odkurzaczowi? Wskażcie, kto z ekipy pasuje najbardziej. Głos jest anonimowy, wynik widzą wszyscy.",
  "theme-color": "#18191d",
};
const LINK_CARD_EN = {
  ...LINK_CARD,
  "og:title": "Join the game",
  "og:description":
    "Who’s most likely to…? …fall asleep at their own party? …give their vacuum cleaner a name? Pick the one in your crew who fits best. Votes are anonymous, and everyone sees the result.",
};

// The entities an attribute's value may carry in the page's HTML, decoded.
const HTML_ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'" };
const decodeEntities = (text) => text.replace(/&(?:amp|lt|gt|quot|#39|#x27);/g, (entity) => HTML_ENTITIES[entity]);

// The <head>'s meta tags by property (Open Graph) or name, each with its content.
function metaTags(head) {
  const tags = new Map();
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
    const key = attrs.property ?? attrs.name;
    if (key !== undefined && attrs.content !== undefined) tags.set(key, decodeEntities(attrs.content));
  }
  return tags;
}

// The card's picture (home-screen-icon, Karol's pick A): the game's icon, LINK_PREVIEW_IMAGE in
// src/components/room/game-intro.ts. Discord reads only a full address, so the page gives one on whatever host it was
// asked on (src/layouts/Layout.astro).
const LINK_CARD_IMAGE = /^https?:\/\/[^/\s]+\/icons\/icon-512\.png$/;

// The link's page as Discord fetches it (no cookies), its <head> told in words, as linkInView tells a view of the
// state, so nothing the script prints holds the link code: "room data in the preview" (the room's id or link code
// anywhere in the <head>, the picture's address included: GET /j/<code> must not carry them), "no <tag>" or
// "another <tag>" for the first tag of the card that is missing or differs (og:image last), else "the game's card".
// The words also come back as `told`, which the runner prints on a failure. card: the one the address has to give;
// search: the query the link was copied with.
async function linkPreview(card, search = "") {
  const actual = await request(`/j/${room.link}${search}`, { cookies: new Map(), readBody: true });
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(actual.body)?.[1] ?? "";
  const tags = metaTags(head);
  let told = "the game's card";
  if ((room.id !== "" && head.includes(room.id)) || (room.link !== "" && head.includes(room.link))) {
    told = "room data in the preview";
  } else {
    const wrong = Object.entries(card).find(([key, content]) => tags.get(key) !== content);
    if (wrong !== undefined) told = `${tags.has(wrong[0]) ? "another" : "no"} ${wrong[0]}`;
    else if (!LINK_CARD_IMAGE.test(tags.get("og:image") ?? "")) {
      told = `${tags.has("og:image") ? "another" : "no"} og:image`;
    }
  }
  return { ...actual, body: told, told };
}

// One static file of the game as the phone fetches it: no cookies, no Origin. Its status and media type, without the
// parameters (charset).
async function staticFile(path) {
  const response = await fetch(new URL(path, BASE_URL), { redirect: "manual" });
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  return { response, type };
}

// What a phone needs to add the game to its home screen (home-screen-icon): the manifest, every icon it names and the
// iPhone's apple-touch-icon, served as files (Workers Assets, before the Worker). Told in words like linkPreview: "no
// manifest" (not 200), "the manifest is not JSON" (its type or its text), "no icons in the manifest", "icon missing:
// <path>" (not 200) or "icon not a PNG: <path>", else "the game's icons". The manifest's status is the step's.
async function gameIcons() {
  const manifest = await staticFile("/manifest.webmanifest");
  const status = manifest.response.status;
  const result = (told) => ({ status, location: "", cookies: [], httpOnly: [], body: told, told });
  if (status !== 200) return result("no manifest");
  if (!manifest.type.includes("json")) return result("the manifest is not JSON");
  let icons;
  try {
    icons = JSON.parse(await manifest.response.text())?.icons;
  } catch (error) {
    // Only a text that is not JSON is the step's failure; anything else (the connection) stops the run.
    if (!(error instanceof SyntaxError)) throw error;
    return result("the manifest is not JSON");
  }
  if (!Array.isArray(icons) || icons.length === 0) return result("no icons in the manifest");
  const named = icons.map((icon) => new URL(String(icon?.src), BASE_URL).pathname);
  for (const path of new Set([...named, "/apple-touch-icon.png"])) {
    const icon = await staticFile(path);
    await icon.response.body?.cancel();
    if (icon.response.status !== 200) return result(`icon missing: ${path}`);
    if (icon.type !== "image/png") return result(`icon not a PNG: ${path}`);
  }
  return result("the game's icons");
}

// The headers every answer of the Worker gets in the middleware (security-hardening, W-4: src/lib/security-headers.ts,
// applied in src/middleware.ts), on real answers, so a middleware that stopped applying them fails here and not only the
// function's unit test. The home page and the room's page, with the room's link and channel key, as the host gets them:
// X-Frame-Options DENY and Cache-Control no-store. The redirect of "Twoje gry" without a session (302) and a JSON route
// (GET /api/rooms without a session, 404): X-Frame-Options DENY. Every one of them also the Content-Security-Policy
// (room-chat-gifs, Faza 1) whose img-src lets in KLIPY's media and whose connect-src lets in the Realtime socket of the
// server's own SUPABASE_URL, as the room's page hands it to the screen (supabaseUrl among its props, as the step of the
// channel's public key reads them): https gives wss, http (CI's local Supabase) ws, with the port. Told in words like
// linkPreview, never with the room's id or the project's address: "<answer>: status <n>", "<answer>: no X-Frame-Options
// DENY", "<answer>: no Cache-Control no-store", "<answer>: CSP without KLIPY's media", "<answer>: CSP without the
// Realtime socket" for the first answer that fails, "the room's page: no supabaseUrl" when the page names none, else
// "the game's headers". The home page's status is the step's.
// path: a function, as the room's id is known only once the room exists.
const HEADER_CHECKS = [
  { answer: "the home page", path: () => "/", signedIn: true, status: 200, noStore: true },
  { answer: "the room's page", path: () => `/r/${room.id}`, signedIn: true, status: 200, noStore: true },
  { answer: "Twoje gry without a session", path: () => "/gry", signedIn: false, status: 302, noStore: false },
  { answer: "a JSON route", path: () => "/api/rooms", signedIn: false, status: 404, noStore: false },
];

// The room screen's Supabase URL among the page's props, as Astro serializes them ([0, value] for a plain value).
const SUPABASE_URL_IN_PAGE = /"supabaseUrl":\[0,"(https?:\/\/[^"]+)"\]/;

// The sources of each directive of a Content-Security-Policy, by the directive's name.
function cspDirectives(policy) {
  const directives = new Map();
  for (const part of (policy ?? "").split(";")) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) directives.set(name.toLowerCase(), sources);
  }
  return directives;
}

async function securityHeaders() {
  const page = await request(`/r/${room.id}`, { cookies: hostJar, readBody: true });
  const supabaseUrl = SUPABASE_URL_IN_PAGE.exec(decodeEntities(page.body))?.[1];
  if (supabaseUrl === undefined) {
    return { status: page.status, location: "", cookies: [], httpOnly: [], body: "the room's page: no supabaseUrl" };
  }
  const { protocol, host } = new URL(supabaseUrl);
  const realtime = `${protocol === "https:" ? "wss" : "ws"}://${host}`;
  let status = 0;
  let told = "the game's headers";
  for (const check of HEADER_CHECKS) {
    const actual = await request(check.path(), { cookies: check.signedIn ? hostJar : new Map() });
    const csp = cspDirectives(actual.headers.get("content-security-policy"));
    if (status === 0) status = actual.status;
    if (actual.status !== check.status) told = `${check.answer}: status ${actual.status}`;
    else if (actual.headers.get("x-frame-options") !== "DENY") told = `${check.answer}: no X-Frame-Options DENY`;
    else if (check.noStore && actual.headers.get("cache-control") !== "no-store") {
      told = `${check.answer}: no Cache-Control no-store`;
    } else if (!(csp.get("img-src") ?? []).includes("https://static.klipy.com")) {
      told = `${check.answer}: CSP without KLIPY's media`;
    } else if (!(csp.get("connect-src") ?? []).includes(realtime)) {
      told = `${check.answer}: CSP without the Realtime socket`;
    } else continue;
    break;
  }
  return { status, location: "", cookies: [], httpOnly: [], body: told, told };
}

// Exactly one player object in the lobby's list, whatever the key order inside it. Nicks hold no braces here.
const ONLY_ONE_PLAYER = /"players":\[\{[^{}]*\}\]/;

// The room's own page; a function, because the id is known only once the room exists.
const thisRoom = () => ({ status: 302, location: new RegExp(`^/r/${room.id}$`) });

// A game's action (src/pages/api/rooms/[id]/start.ts, vote.ts, reveal.ts, next.ts, more.ts, skip.ts, end.ts, admit.ts,
// reject.ts, cohost.ts, question-*.ts, emote.ts, chat.ts, color.ts, remove.ts, removal-vote.ts, removal-withdraw.ts,
// propose.ts, proposal-*.ts, delete.ts), as JSON, the way the room screen sends it; in the main room unless roomId is
// given.
function act(action, body, cookies, roomId = room.id) {
  return request(`/api/rooms/${roomId}/${action}`, { method: "POST", json: body, cookies, readBody: true });
}

// An accepted action answers exactly this: a vote's answer carries no target and no count.
const ACCEPTED = /^\{"ok":true\}$/;
// Back to the link's own page, with no error: after a latecomer's request it shows the waiting screen.
const LINK_PAGE = /^\/j\/[A-Za-z0-9_-]{22}$/;
// The reveal the votes below make, every player in seat order: Smoke host 0, Ola 1, ola 1; one abstention, three
// ballots. Each part is checked on its own, so the order of the round's keys does not matter.
const REVEALED = new RegExp(
  [
    '"phase":"revealed"',
    '"results":\\[\\{"nick":"Smoke host","votes":0\\},\\{"nick":"Ola","votes":1\\},\\{"nick":"ola","votes":1\\}\\]',
    '"abstained":1[,}]',
    '"ballots":3[,}]',
  ]
    .map((part) => `(?=.*${part})`)
    .join(""),
);

// A skipped step keeps only its name and says which switch skipped it.
function skippedBy(steps, reason) {
  return steps.map(([name]) => [name, null, reason]);
}

// A chat message of exactly 200 characters as the room counts them (room-chat, Karol's decision 1: a Polish letter and
// an emoji are one character each): 100 Polish letters and 100 emoji, 2 and 4 bytes each in UTF-8 and 1 and 2 UTF-16
// units, so a Worker that counted bytes or units instead would refuse it. One more character is 201.
const CHAT_200 = "ż".repeat(100) + "😀".repeat(100);

// A gif's address shaped as KLIPY's media addresses are (room-chat-gifs, Faza 2 #4): https on one of its media hosts,
// in the form new URL gives back unchanged. The Worker only checks and signs it and never fetches it, so it need not
// exist. And the same path on a look-alike host that is not KLIPY's, over https too.
const SMOKE_GIF = "https://static.klipy.com/ii/4e7bea9f7a3371424e6c16ebc93252fe/9a/5c/smoke.webp";
const FOREIGN_GIF = "https://static.klipy.com.evil.example/ii/4e7bea9f7a3371424e6c16ebc93252fe/9a/5c/smoke.webp";

// Ola's row in the room's state with the colour she picked (S-18), 7: one player object, whatever the key order inside
// it. Nicks hold no braces here.
const OLA_PICKED_COLOR = /\{(?=[^{}]*"nick":"Ola")(?=[^{}]*"color":7[,}])[^{}]*\}/;

// Question 1 as the room's state shows it to Kuba, let in while it was voting: he is a player ("me"), the round is still
// voting, and those who may vote in it are the three who were in the room when it opened, in seat order, without him.
// Each part is checked on its own, as in REVEALED.
const LATECOMER_ROUND = new RegExp(
  ['"me":"Kuba"', '"phase":"voting"', '"eligible":\\["Smoke host","Ola","ola"\\]']
    .map((part) => `(?=.*${part})`)
    .join(""),
);

// S-02's round (context/archive/2026-10-13-first-live-round/plan.md, Faza 5) in the room of the steps around it: the
// host, Ola and the second guest. The votes: Ola for herself, the second guest abstains, and the host, last, for "ola"
// (not Ola: case counts); the last vote reveals the round by itself. Every vote carries question 1's number, as the
// room screen sends it; a vote or a reveal without one is refused before the database (F2 of
// context/archive/2026-10-20-deferred-review-fixes/plan.md). The targets live only in the request bodies: no step's
// name and nothing the script prints says who voted for whom. Two latecomers come during question 1 (S-08,
// context/archive/2026-10-22-latecomer-admission/plan.md, Faza 2 #10 and Faza 3 #5): the form answers 303 back to
// the link, whose page shows the waiting screen, and sets the room's cookie with the request's token. The host lets
// Kuba in: he is a player from then on, but may not vote in question 1, so the three votes still reveal it and its
// results leave him out. The host turns Ula away; her request stays rejected until the room closes (closingSteps).
// Then the emotes (S-16, context/archive/2026-10-26-room-emotes/plan.md, Faza 1 #6), which need no screen: Ola, a
// player, sends one; an id off the list is refused before the database is asked; and Ula, turned away, is no player, so
// the route answers her as for no room at all. Nothing of an emote comes back in the answer. Then the chat the same way
// (S-23, context/archive/2026-11-17-room-chat/plan.md, Faza 2 #4): Ola writes a message of exactly 200 characters
// (CHAT_200), one more is refused before the database is asked; Ola sends a gif on KLIPY's media host (room-chat-gifs,
// Faza 2 #4: the Worker signs its address and never fetches it), while a gif from another host and a message with both
// a text and a gif are refused before the database is asked; and Ula, turned away, gets the 404 of no room. Then the
// players' colours (S-18, context/archive/2026-10-31-player-color-choice/plan.md, Faza 2 #5) while question 1 is
// voting: the host has 0, Ola 1, the second guest 2 and Kuba, let in, 3. Ola picks the free 7 with her cookie and the
// host's room state shows it on her row; Kuba asks for the same one and gets color_taken; the host picks a free one by
// the session; and a colour off the palette is refused before the database is asked. Then Kuba comes back from another
// browser (S-04, context/archive/2026-11-03-rejoin-after-refresh/plan.md, Faza 4 #1): with no room's cookie his nick is
// taken, so the link's form gets the nick back in its short cookie and asks "To ty?"; he asks to come back, the host
// sees the request among those that come back and lets him back, his new browser is Kuba in the room, and the old one
// learns that his place moved, also on the room's page. The host's nick is never asked back: the host signs in. Skipped
// with SMOKE_ROUND=0.
function roundSteps() {
  const round = [
    ["host starts the game", () => act("start", {}, hostJar), { status: 200, body: ACCEPTED }],
    [
      "a vote without a question number is refused",
      () => act("vote", { target: null }, olaJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    [
      "a reveal without a question number is refused",
      () => act("reveal", {}, hostJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    [
      "a new guest asks to join a game in play and gets the room's cookie",
      () => join("Kuba", kubaJar),
      () => ({ status: 303, location: LINK_PAGE, cookie: `mlt_player_${room.id}` }),
    ],
    ["Kuba's request is pending", () => requestState(kubaJar), { status: 200, body: requestAnswer("pending", "Kuba") }],
    [
      "host sees Kuba among the requests",
      () => lobby(room.id, hostJar),
      { status: 200, body: /"requests":\["Kuba"\]/ },
    ],
    ["host lets Kuba in", () => act("admit", { nick: "Kuba" }, hostJar), { status: 200, body: ACCEPTED }],
    ["Kuba's request is admitted", () => requestState(kubaJar), { status: 200, body: requestAnswer("admitted") }],
    [
      "room state shows Kuba question 1, which he may not vote in",
      () => lobby(room.id, kubaJar),
      { status: 200, body: LATECOMER_ROUND },
    ],
    [
      "a second latecomer asks to join",
      () => join("Ula", ulaJar),
      () => ({ status: 303, location: LINK_PAGE, cookie: `mlt_player_${room.id}` }),
    ],
    ["host turns Ula away", () => act("reject", { nick: "Ula" }, hostJar), { status: 200, body: ACCEPTED }],
    ["Ula's request is rejected", () => requestState(ulaJar), { status: 200, body: requestAnswer("rejected", "Ula") }],
    ["Ola sends an emote", () => act("emote", { emote: "heart" }, olaJar), { status: 200, body: ACCEPTED }],
    [
      "an emote not on the list is refused",
      () => act("emote", { emote: "eggplant" }, olaJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    [
      "Ula, rejected, cannot send an emote",
      () => act("emote", { emote: "heart" }, ulaJar),
      { status: 404, body: /^\{"error":"not_found"\}$/ },
    ],
    ["Ola writes on the chat", () => act("chat", { text: CHAT_200 }, olaJar), { status: 200, body: ACCEPTED }],
    [
      "a 201-character chat message is refused",
      () => act("chat", { text: `${CHAT_200}a` }, olaJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    ["Ola sends a gif", () => act("chat", { gif: SMOKE_GIF, title: "Smoke" }, olaJar), { status: 200, body: ACCEPTED }],
    [
      "a gif from another host is refused",
      () => act("chat", { gif: FOREIGN_GIF, title: "Smoke" }, olaJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    [
      "a chat message with text and a gif is refused",
      () => act("chat", { text: "Hej", gif: SMOKE_GIF }, olaJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    [
      "Ula, rejected, cannot write on the chat",
      () => act("chat", { text: "Hej" }, ulaJar),
      { status: 404, body: /^\{"error":"not_found"\}$/ },
    ],
    ["Ola picks a free colour", () => act("color", { color: 7 }, olaJar), { status: 200, body: ACCEPTED }],
    [
      "host's room state shows Ola's new colour",
      () => lobby(room.id, hostJar),
      { status: 200, body: OLA_PICKED_COLOR },
    ],
    [
      "Kuba cannot pick Ola's colour",
      () => act("color", { color: 7 }, kubaJar),
      { status: 409, body: /^\{"error":"color_taken"\}$/ },
    ],
    [
      "Kuba in another browser finds his nick taken",
      () => join("Kuba", kubaBackJar),
      { status: 302, location: NICK_TAKEN, cookie: "mlt_taken_nick" },
    ],
    [
      "the link's page asks Kuba whether the place is his",
      () => request(`/j/${room.link}?error=nick_taken`, { cookies: kubaBackJar, readBody: true }),
      { status: 200, body: /Kuba<\/span> już gra w tym pokoju[\s\S]*Tak, to ja\. Poproś o powrót/ },
    ],
    [
      "Kuba asks to come back to his place",
      () =>
        request("/api/rooms/join", {
          method: "POST",
          form: { link: room.link, nick: "Kuba", intent: "return" },
          cookies: kubaBackJar,
        }),
      () => ({ status: 303, location: LINK_PAGE, cookie: `mlt_player_${room.id}` }),
    ],
    [
      "Kuba's return is pending",
      () => requestState(kubaBackJar),
      { status: 200, body: requestAnswer("pending", "Kuba", true) },
    ],
    [
      "host sees Kuba's return among the requests",
      () => lobby(room.id, hostJar),
      { status: 200, body: /"returning":\["Kuba"\]/ },
    ],
    ["host lets Kuba back", () => act("admit", { nick: "Kuba" }, hostJar), { status: 200, body: ACCEPTED }],
    [
      "Kuba's other browser is in the room as Kuba",
      () => lobby(room.id, kubaBackJar),
      { status: 200, body: /"me":"Kuba"/ },
    ],
    [
      "Kuba's old browser learns that his place moved",
      () => requestState(kubaJar),
      { status: 200, body: requestAnswer("moved", "Kuba") },
    ],
    [
      "Kuba's old browser gets the room page's text about the move",
      () => request(`/r/${room.id}`, { cookies: kubaJar, readBody: true }),
      { status: 404, body: /Grasz teraz na innym urządzeniu\./ },
    ],
    [
      "the host's nick is never asked back",
      () =>
        request("/api/rooms/join", {
          method: "POST",
          form: { link: room.link, nick: "Smoke host", intent: "return" },
          cookies: new Map(),
        }),
      { status: 302, location: /\?error=host_returns_by_login$/ },
    ],
    ["host picks a free colour", () => act("color", { color: 12 }, hostJar), { status: 200, body: ACCEPTED }],
    [
      "a colour off the palette is refused",
      () => act("color", { color: 20 }, olaJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    ["Ola votes", () => act("vote", { target: "Ola", round: 1 }, olaJar), { status: 200, body: ACCEPTED }],
    [
      "the second guest votes",
      () => act("vote", { target: null, round: 1 }, secondGuestJar),
      { status: 200, body: ACCEPTED },
    ],
    ["host votes last", () => act("vote", { target: "ola", round: 1 }, hostJar), { status: 200, body: ACCEPTED }],
    [
      "room state shows the reveal with the votes' counts",
      () => lobby(room.id, olaJar),
      { status: 200, body: REVEALED },
    ],
    [
      "a vote after the reveal is refused",
      () => act("vote", { target: null, round: 1 }, olaJar),
      { status: 409, body: /^\{"error":"round_revealed"\}$/ },
    ],
    ["link with Ola's cookie goes back to the room", () => request(`/j/${room.link}`, { cookies: olaJar }), thisRoom],
  ];
  return ROUND ? round : skippedBy(round, "SMOKE_ROUND=0");
}

// Question 3 as the lobby shows it to Ola after question 2 was skipped: voting, after a skip, and no vote in it yet
// (Ola's vote went with question 2). Each part is checked on its own, as in REVEALED.
const THIRD_AFTER_SKIP = new RegExp(
  ['"number":3[,}]', '"phase":"voting"', '"voted":\\[\\]', '"me_voted":false', '"after_skip":true']
    .map((part) => `(?=.*${part})`)
    .join(""),
);
const GAME_OVER = new RegExp(['"status":"closed"', '"round":null'].map((part) => `(?=.*${part})`).join(""));
// S-10's proposal: the ending after "Kto z nas najprawdopodobniej", as on the room screen.
const SMOKE_PROPOSAL = "zaproponowałby pytanie w teście dymnym";
// The second guest's view while the proposal waits: a state of theirs, no proposal on the list, and the text nowhere.
const PROPOSAL_UNSEEN = new RegExp(`^(?!.*${SMOKE_PROPOSAL})(?=.*"me":"ola")(?=.*"proposals":\\[\\])`);
// The host's view while it waits: one proposal on the list, number 1, with its text and its author's nick, whatever the
// key order inside it. Nicks and this text hold no braces.
const PROPOSAL_WAITING = new RegExp(
  `"proposals":\\[\\{(?=[^{}]*"number":1[,}])(?=[^{}]*"nick":"Ola")(?=[^{}]*"text":"${SMOKE_PROPOSAL}")[^{}]*\\}\\]`,
);
// Question 2 as the second guest's view shows it: voting, with no question id, and the proposal's text as its question.
// Each part is checked on its own, as in REVEALED.
const SECOND_FROM_PROPOSAL = new RegExp(
  ['"number":2[,}]', '"phase":"voting"', '"question_id":null', `"question":"${SMOKE_PROPOSAL}"`]
    .map((part) => `(?=.*${part})`)
    .join(""),
);

// S-03's evening (context/archive/2026-10-15-full-game-evening/plan.md, Faza 5), on from the round's reveal in the same
// room: the next question, a vote that comes late, a skip and the end. Ola votes at question 2 with its number, as the
// room screen sends it. The second guest's screen is still on question 1, so its vote carries 1 and must not land in
// question 2, which it has not shown (round_over); nor may "Odsłoń wynik" from a host's screen still on question 1
// (F2 of context/archive/2026-10-20-deferred-review-fixes/plan.md), and Ola's vote right after it shows question 2
// still voting. The host reveals question 3 with its number before the end: a route that refused every reveal would
// pass the refusals too. Then the co-host role (S-07, context/changes/co-host-role/plan.md, Faza 2 #5): the host gives
// it to Ola, who opens question 4 with her cookie alone, through the Worker's draw from the leader's data of the
// room's state; the host takes it back, and her reveal of question 4 is refused as no leader's. Had it passed, it would
// only have revealed question 4, so the host's end below holds either way. The evening opens with a proposal (S-10,
// context/archive/2026-11-04-guest-question-proposals/plan.md, Faza 2 #4), still at question 1's reveal: Ola sends it;
// its text is nowhere in the second guest's room state, and the host's has it with her nick; the second guest's
// "Zatwierdź" is not_leader, and a number no proposal can have is refused before the database is asked; the host
// approves it, after which "Odrzuć" finds nothing waiting; and the next question is that text. An approved proposal
// takes the next round instead of adding one, so the numbers of the questions below stay as they were. While question 2
// is voting, "Jeszcze 5 pytań" (more, context/archive/2026-11-07-game-length/plan.md, Faza 2 #5) is refused before
// anything is added: the host's as round_in_progress, the second guest's, with no role, as not_leader from the Worker's
// own gate. No game here reaches its last question, so the move itself is the database tests' and e2e's to check.
// Skipped with SMOKE_GAME=0 and with SMOKE_ROUND=0.
function gameSteps() {
  const game = [
    [
      "Ola proposes a question",
      () => act("propose", { text: SMOKE_PROPOSAL }, olaJar),
      { status: 200, body: ACCEPTED },
    ],
    [
      "the second guest's room state does not hold the proposal",
      () => lobby(room.id, secondGuestJar),
      { status: 200, body: PROPOSAL_UNSEEN },
    ],
    [
      "host sees the proposal with its author's nick",
      () => lobby(room.id, hostJar),
      { status: 200, body: PROPOSAL_WAITING },
    ],
    [
      "the second guest, with no role, cannot approve it",
      () => act("proposal-approve", { number: 1 }, secondGuestJar),
      { status: 409, body: /^\{"error":"not_leader"\}$/ },
    ],
    [
      "a number no proposal can have is refused",
      () => act("proposal-approve", { number: 0 }, hostJar),
      { status: 400, body: /^\{"error":"invalid_body"\}$/ },
    ],
    [
      "host approves the proposal",
      () => act("proposal-approve", { number: 1 }, hostJar),
      { status: 200, body: ACCEPTED },
    ],
    [
      "the approved proposal cannot be rejected",
      () => act("proposal-reject", { number: 1 }, hostJar),
      { status: 409, body: /^\{"error":"proposal_unknown"\}$/ },
    ],
    ["host opens the next question", () => act("next", { round: 1 }, hostJar), { status: 200, body: ACCEPTED }],
    [
      "question 2 is the approved proposal",
      () => lobby(room.id, secondGuestJar),
      { status: 200, body: SECOND_FROM_PROPOSAL },
    ],
    [
      "a reveal sent from question 1 is refused at question 2",
      () => act("reveal", { round: 1 }, hostJar),
      { status: 409, body: /^\{"error":"round_over"\}$/ },
    ],
    [
      "Ola votes at question 2",
      () => act("vote", { target: "Smoke host", round: 2 }, olaJar),
      { status: 200, body: ACCEPTED },
    ],
    [
      "a vote sent from question 1 is refused at question 2",
      () => act("vote", { target: null, round: 1 }, secondGuestJar),
      { status: 409, body: /^\{"error":"round_over"\}$/ },
    ],
    [
      "host cannot add more questions while question 2 is voting",
      () => act("more", { round: 2 }, hostJar),
      { status: 409, body: /^\{"error":"round_in_progress"\}$/ },
    ],
    [
      "the second guest, with no role, cannot add more questions",
      () => act("more", { round: 2 }, secondGuestJar),
      { status: 409, body: /^\{"error":"not_leader"\}$/ },
    ],
    ["host skips question 2", () => act("skip", { round: 2 }, hostJar), { status: 200, body: ACCEPTED }],
    [
      "question 3 is open after the skip, with no vote in it",
      () => lobby(room.id, olaJar),
      { status: 200, body: THIRD_AFTER_SKIP },
    ],
    [
      "host reveals question 3 with its number",
      () => act("reveal", { round: 3 }, hostJar),
      { status: 200, body: ACCEPTED },
    ],
    [
      "host gives Ola the co-host role",
      () => act("cohost", { nick: "Ola", cohost: true }, hostJar),
      { status: 200, body: ACCEPTED },
    ],
    [
      "Ola, a co-host, opens the next question",
      () => act("next", { round: 3 }, olaJar),
      { status: 200, body: ACCEPTED },
    ],
    [
      "host takes Ola's co-host role",
      () => act("cohost", { nick: "Ola", cohost: false }, hostJar),
      { status: 200, body: ACCEPTED },
    ],
    [
      "Ola, no longer a co-host, cannot reveal question 4",
      () => act("reveal", { round: 4 }, olaJar),
      { status: 409, body: /^\{"error":"not_leader"\}$/ },
    ],
    ["host ends the game", () => act("end", {}, hostJar), { status: 200, body: ACCEPTED }],
    ["room state tells the host the game is over", () => lobby(room.id, hostJar), { status: 200, body: GAME_OVER }],
    ["room state tells Ola the game is over", () => lobby(room.id, olaJar), { status: 200, body: GAME_OVER }],
    ["old link says the game is over", () => request(`/j/${room.link}`, { cookies: olaJar }), { status: 410 }],
  ];
  if (GAME) return game;
  return skippedBy(game, ROUND ? "SMOKE_GAME=0" : "SMOKE_ROUND=0");
}

// The room "Nowa gra" opens at the end, kept for the list's steps.
async function newListRoom({ confirmClose }) {
  const actual = await newRoom({ confirmClose });
  listRoom.id = ROOM_PATH.exec(actual.location)?.[1] ?? "";
  return actual;
}

// The view of the room's state as the Worker sends it: the host's game's question list as 15 questions, each
// {position, text, own}; question texts hold no braces. Never question_list itself, nor for a guest anything of the list.
const FIFTEEN_QUESTIONS = /^(?!.*"question_list")(?=.*"questions":\[(?:\{[^{}]*\},){14}\{[^{}]*\}\])/;
const NO_QUESTIONS = /^(?!.*"question_list")(?=.*"questions":null)/;
// The host's own texts: the ending after "Kto z nas najprawdopodobniej", as on the room screen.
const SMOKE_REWORDED = "przeszedłby test dymny za pierwszym razem";
const SMOKE_OWN_QUESTION = "napisałby test, zanim napisze kod";
// The number of the game's questions in a view of the room's state (game-length): every player's, never the list.
const questionCount = (count) => new RegExp(`"question_count":${count}[,}]`);

// S-06's review of the game's question list (context/archive/2026-10-24-question-list-review/plan.md, Faza 2 #8)
// through the real routes, in the room "Nowa gra" opened at the end, which stays in the lobby: no game starts with a
// list here, so the game's steps above keep "Zacznij grę" with no review checked after every deploy (an own question in
// a round is the database tests' and e2e's to check). A guest joins first, to check that only the host gets the list.
// The list is the first 15 of the pool in random order, so the steps name its entries by position only. The number of
// the game's questions (context/archive/2026-11-07-game-length/plan.md, Faza 2 #5) is in every player's room state: 15
// for the host and Ela before the list, and in Ela's 14 after "Usuń", 15 after "Dodaj własne" and 16 after "Dolosuj
// pytanie", so a guest gets the number, never the list. Skipped with SMOKE_LIST=0.
function listSteps() {
  const inListRoom = (action, body) => act(action, body, hostJar, listRoom.id);
  const list = [
    [
      "the new room's page shows host its link",
      async () => {
        const actual = await request(`/r/${listRoom.id}`, { cookies: hostJar, readBody: true });
        listRoom.link = LINK_IN_PAGE.exec(actual.body)?.[1] ?? "";
        return actual;
      },
      { status: 200, body: LINK_IN_PAGE },
    ],
    [
      "a guest joins the new room as Ela",
      () => join("Ela", elaJar, listRoom.link),
      () => ({ status: 302, location: new RegExp(`^/r/${listRoom.id}$`), cookie: `mlt_player_${listRoom.id}` }),
    ],
    [
      "host's room state counts 15 questions in the game",
      () => lobby(listRoom.id, hostJar),
      { status: 200, body: questionCount(15) },
    ],
    [
      "Ela's room state counts 15 questions in the game",
      () => lobby(listRoom.id, elaJar),
      { status: 200, body: questionCount(15) },
    ],
    ["host opens the question list", () => inListRoom("question-list", {}), { status: 200, body: ACCEPTED }],
    ["host sees 15 questions on the list", () => lobby(listRoom.id, hostJar), { status: 200, body: FIFTEEN_QUESTIONS }],
    ["Ela sees no question list", () => lobby(listRoom.id, elaJar), { status: 200, body: NO_QUESTIONS }],
    [
      "host rewords question 1",
      () => inListRoom("question-edit", { position: 1, text: SMOKE_REWORDED }),
      { status: 200, body: ACCEPTED },
    ],
    ["host removes question 2", () => inListRoom("question-remove", { position: 2 }), { status: 200, body: ACCEPTED }],
    [
      "Ela's count falls to 14 after the removal",
      () => lobby(listRoom.id, elaJar),
      { status: 200, body: questionCount(14) },
    ],
    [
      "removing question 2 again is refused",
      () => inListRoom("question-remove", { position: 2 }),
      { status: 409, body: /^\{"error":"question_unknown"\}$/ },
    ],
    [
      "an own question of 91 characters is refused",
      () => inListRoom("question-add", { text: "x".repeat(91) }),
      { status: 409, body: /^\{"error":"invalid_question_text"\}$/ },
    ],
    [
      "host adds an own question",
      () => inListRoom("question-add", { text: SMOKE_OWN_QUESTION }),
      { status: 200, body: ACCEPTED },
    ],
    [
      "Ela's count is 15 again after the own question",
      () => lobby(listRoom.id, elaJar),
      { status: 200, body: questionCount(15) },
    ],
    ["host draws one more question", () => inListRoom("question-draw", {}), { status: 200, body: ACCEPTED }],
    [
      "Ela's count grows to 16 after the draw",
      () => lobby(listRoom.id, elaJar),
      { status: 200, body: questionCount(16) },
    ],
  ];
  return LIST ? list : skippedBy(list, "SMOKE_LIST=0");
}

// What a view of the room's state says of the players' link (S-09), in words, so nothing the script prints holds a
// link code (on a failure it prints what it expected): "the room's link" (linkUrl with the code given), "a new link"
// (linkUrl with another code), "no link" (linkUrl null) or "not a link"; "a raw code" when link_token came along, which
// the browser must never get.
function linkInView(body, code) {
  if (/"link_token"/.test(body)) return "a raw code";
  if (/"linkUrl":null[,}]/.test(body)) return "no link";
  const found = LINK_IN_VIEW.exec(body)?.[1];
  if (found === undefined) return "not a link";
  return found === code ? "the room's link" : "a new link";
}

// A view of the list's room's state, with its body told as linkInView tells it, measured against the room's code.
async function listRoomLink(cookies) {
  const actual = await lobby(listRoom.id, cookies);
  return { ...actual, body: linkInView(actual.body, listRoom.link) };
}

// Ela's view once Zosia is removed: Ela is still a player of the room, and Zosia is off the list of players, and off
// the room's pauses too (removal-vote: her pause goes with her).
const ELA_WITHOUT_ZOSIA = /^(?!.*"nick":"Zosia")(?=.*"me":"Ela")/;

// The vote to remove Zosia in a view of the list's room's state (removal-vote, context/changes/removal-vote/plan.md,
// Faza 2 #7): its target, one "Za" of the 2 needed (more than half of the other two players, the host and Ela), and
// whether that view's player gave it (me_for). Any order of the keys, and exactly these four: as many commas as pairs
// between them, as in requestAnswer.
function removalVoteOverZosia(meFor) {
  const parts = ['"nick":"Zosia"', '"votes_for":1', '"needed":2', `"me_for":${meFor}`];
  const each = parts.map((part) => `(?=[^{}]*${part}[,}])`).join("");
  return new RegExp(`"vote":\\{${each}[^{},]*(?:,[^{},]*){${parts.length - 1}}\\}`);
}

// What the host's and Ela's views of the list's room's state say of its channel key (players-only-live-channel), in
// words, as linkInView says the link's, so nothing the script prints holds a key (on a failure it prints what it
// expected): "no key" (a view without a key of that form), "two keys" (the host's and Ela's differ), else, measured
// against `before` (the key from before the removal; "" while there is none), "the same key", "the old key" or "a new
// key". The status is the first of the two views' that is not 200, else 200. The host's key comes back as channelKey,
// which the runner never prints, for the step after the removal.
async function listRoomChannelKeys(before = "") {
  const host = await lobby(listRoom.id, hostJar);
  const ela = await lobby(listRoom.id, elaJar);
  const hostKey = CHANNEL_KEY_IN_VIEW.exec(host.body)?.[1];
  const elaKey = CHANNEL_KEY_IN_VIEW.exec(ela.body)?.[1];
  let body;
  if (hostKey === undefined || elaKey === undefined) body = "no key";
  else if (hostKey !== elaKey) body = "two keys";
  else if (before === "") body = "the same key";
  else body = hostKey === before ? "the old key" : "a new key";
  const status = host.status !== 200 ? host.status : ela.status;
  return { ...ela, status, body, channelKey: hostKey ?? "" };
}

// S-09's removal of a player (context/changes/remove-player-new-link/plan.md, Faza 2 #5) through the real routes, in
// the list's room, still in the lobby, whose old link nothing needs any more. A second guest, Zosia, joins by the link;
// the host's room state carries the players' link with the room's code, Ela's none. Both carry the room's channel key,
// the same one (players-only-live-channel, context/archive/2026-11-14-players-only-live-channel/plan.md, Faza 2 #5).
// The host removes Zosia: her own cookie opens the room's state no more, Ela's still does, with a new channel key, the
// same as the host's; the old link is unknown, and the new link from the host's refreshed state opens the join form;
// removing Zosia again is player_unknown. Before the host's removal, the vote to remove a player (S-31,
// context/changes/removal-vote/plan.md, Faza 2 #7), by the guests' cookies alone: Ela opens a vote over Zosia, which
// is her "Za", and her view says so; Zosia's view shows the same vote without a "Za" of hers; a second "Za" of Ela's
// is removal_already_for, Zosia's "Za" over herself removal_self; Ela takes hers back, which ends the vote without a
// removal and gives Zosia a pause, so a new vote over her is removal_paused. Then the host removes Zosia as before, and
// her pause goes with her. Like the round's, the targets live only in the request bodies and the expected views: no
// step's name says who gave "Za". Skipped with SMOKE_LIST=0, together with the list's steps, whose room and guest it
// stands on.
function removeSteps() {
  const remove = [
    [
      "a second guest joins the new room as Zosia",
      () => join("Zosia", zosiaJar, listRoom.link),
      () => ({ status: 302, location: new RegExp(`^/r/${listRoom.id}$`), cookie: `mlt_player_${listRoom.id}` }),
    ],
    [
      "host's room state carries the players' link",
      () => listRoomLink(hostJar),
      { status: 200, body: /^the room's link$/ },
    ],
    ["Ela's room state carries no link", () => listRoomLink(elaJar), { status: 200, body: /^no link$/ }],
    [
      "host's and Ela's room states carry the same channel key",
      async () => {
        const actual = await listRoomChannelKeys();
        listRoom.channelKey = actual.channelKey;
        return actual;
      },
      { status: 200, body: /^the same key$/ },
    ],
    [
      "a guest opens a vote to remove Zosia",
      () => act("removal-vote", { nick: "Zosia" }, elaJar, listRoom.id),
      { status: 200, body: ACCEPTED },
    ],
    [
      'the opener\'s room state shows the vote with its own "Za"',
      () => lobby(listRoom.id, elaJar),
      { status: 200, body: removalVoteOverZosia(true) },
    ],
    [
      'Zosia\'s room state shows the vote over her, without a "Za" of hers',
      () => lobby(listRoom.id, zosiaJar),
      { status: 200, body: removalVoteOverZosia(false) },
    ],
    [
      'a second "Za" of the same player is refused',
      () => act("removal-vote", { nick: "Zosia" }, elaJar, listRoom.id),
      { status: 409, body: /^\{"error":"removal_already_for"\}$/ },
    ],
    [
      'a "Za" over oneself is refused',
      () => act("removal-vote", { nick: "Zosia" }, zosiaJar, listRoom.id),
      { status: 409, body: /^\{"error":"removal_self"\}$/ },
    ],
    [
      'the opener takes the "Za" back',
      () => act("removal-withdraw", { nick: "Zosia" }, elaJar, listRoom.id),
      { status: 200, body: ACCEPTED },
    ],
    [
      "a new vote over Zosia is refused during her pause",
      () => act("removal-vote", { nick: "Zosia" }, elaJar, listRoom.id),
      { status: 409, body: /^\{"error":"removal_paused"\}$/ },
    ],
    [
      "host removes Zosia",
      () => act("remove", { nick: "Zosia" }, hostJar, listRoom.id),
      { status: 200, body: ACCEPTED },
    ],
    ["Zosia's room state is not found once she is removed", () => lobby(listRoom.id, zosiaJar), { status: 404 }],
    [
      "Ela's room state still opens, without Zosia",
      () => lobby(listRoom.id, elaJar),
      { status: 200, body: ELA_WITHOUT_ZOSIA },
    ],
    [
      "Ela's room state carries a new channel key",
      () => listRoomChannelKeys(listRoom.channelKey),
      { status: 200, body: /^a new key$/ },
    ],
    [
      "the old link is not found after the removal",
      () => request(`/j/${listRoom.link}`, { cookies: new Map() }),
      { status: 404 },
    ],
    [
      "host's room state carries a new link",
      async () => {
        const actual = await lobby(listRoom.id, hostJar);
        listRoom.newLink = LINK_IN_VIEW.exec(actual.body)?.[1] ?? "";
        return { ...actual, body: linkInView(actual.body, listRoom.link) };
      },
      { status: 200, body: /^a new link$/ },
    ],
    [
      "the new link opens the join form",
      () => request(`/j/${listRoom.newLink}`, { cookies: new Map() }),
      { status: 200 },
    ],
    [
      "removing Zosia again is refused",
      () => act("remove", { nick: "Zosia" }, hostJar, listRoom.id),
      { status: 409, body: /^\{"error":"player_unknown"\}$/ },
    ],
  ];
  return LIST ? remove : skippedBy(remove, "SMOKE_LIST=0");
}

// "Nowa gra" at the end. After the evening's steps the room is closed already, so a new one opens without asking.
// Without them (SMOKE_GAME=0, SMOKE_ROUND=0) the room is still open with its guests, so "Nowa gra" with the
// confirmation closes it, and its old link and lobby say so. Either way the room's requests went with it (S-08): Ula's,
// turned away during question 1, now says the game is over (the rows themselves are pgTAP's to check,
// supabase/tests/round_creator_view.test.sql). That step is a round step: skipped with SMOKE_ROUND=0, which has no
// latecomers. Then the list's steps in the new room, in every mode (listSteps), and the removal of a player in the same
// room (removeSteps).
function closingSteps() {
  const requestGone = [
    ["Ula's request says the game is over", () => requestState(ulaJar), { status: 200, body: requestAnswer("closed") }],
  ];
  const latecomer = ROUND ? requestGone : skippedBy(requestGone, "SMOKE_ROUND=0");
  if (GAME) {
    return [
      [
        "new game after the end opens a room without asking",
        () => newListRoom({ confirmClose: false }),
        { status: 302, location: ROOM_PATH },
      ],
      ...latecomer,
      ...listSteps(),
      ...removeSteps(),
    ];
  }
  return [
    [
      "new game with confirmation opens a new room",
      () => newListRoom({ confirmClose: true }),
      { status: 302, location: ROOM_PATH },
    ],
    ["old link says the game is closed", () => request(`/j/${room.link}`, { cookies: olaJar }), { status: 410 }],
    [
      "old lobby tells Ola the game is closed",
      () => lobby(room.id, olaJar),
      { status: 200, body: /"status":"closed"/ },
    ],
    ...latecomer,
    ...listSteps(),
    ...removeSteps(),
  ];
}

// The host's list of own games (GET /api/rooms, S-13): {"games":[…]}, each game with its id. GAME_ID finds the ids in
// it; a nick that held the same text would come escaped (\"id\"), so it never matches.
const GAMES_LIST = /^\{"games":\[/;
const GAME_ID = /"id":"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/g;

function hostGamesList(cookies) {
  return request("/api/rooms", { cookies, readBody: true });
}

// The host's "Usuń" of every game on its list, one after another: the answer of the first deletion that is not 200
// {"ok":true}, else the last one's. A list that is not one, or an empty one, comes back as the list's own answer,
// which a deletion's expectation never matches: this run ended the main room, so its list has at least that game. The
// first run on a database with older games of the account deletes them all, one request each.
async function deleteEveryGame() {
  const list = await hostGamesList(hostJar);
  if (list.status !== 200 || !GAMES_LIST.test(list.body)) return list;
  const ids = [...list.body.matchAll(GAME_ID)].map((match) => match[1]);
  let last = list;
  for (const id of ids) {
    last = await act("delete", {}, hostJar, id);
    if (last.status !== 200 || !ACCEPTED.test(last.body)) return last;
  }
  return last;
}

// S-13's list of own games and deletion of a game (context/archive/2026-11-10-host-game-history/plan.md, Faza 2 #4)
// through the real routes, at the end of every run, in every mode, while the host is still signed in. The main room is
// ended by now in every mode ("Zakończ grę", or "Nowa gra" with the confirmation), and the room "Nowa gra" opened at
// the end waits in the lobby. The host's list has the main room; a guest's cookie gets the host routes' 404. Deleting
// the open room is game_not_ended, and a guest's "Usuń" of the main room the 404 of someone outside, both before
// anything changes. Then the host deletes every ended game of the account, the list is empty, the main room's guest
// sees on its page that the game is gone, the old link is unknown (410 earlier in the run), and a second deletion finds
// no room. The open room stays, and the next run's "Nowa gra" closes it.
function deleteSteps() {
  return [
    [
      "host lists finished games",
      () => hostGamesList(hostJar),
      () => ({ status: 200, body: new RegExp(`^\\{"games":\\[.*"id":"${room.id}"`) }),
    ],
    ["guest cannot list games", () => hostGamesList(olaJar), { status: 404, body: /^\{"error":"not_found"\}$/ }],
    [
      "deleting an open game is refused",
      () => act("delete", {}, hostJar, listRoom.id),
      { status: 409, body: /^\{"error":"game_not_ended"\}$/ },
    ],
    ["guest cannot delete a game", () => act("delete", {}, olaJar), { status: 404, body: /^\{"error":"not_found"\}$/ }],
    ["host deletes every finished game", deleteEveryGame, { status: 200, body: ACCEPTED }],
    ["no finished games left", () => hostGamesList(hostJar), { status: 200, body: /^\{"games":\[\]\}$/ }],
    [
      "deleted game's guest sees it is gone",
      () => request(`/r/${room.id}`, { cookies: olaJar, readBody: true }),
      { status: 404, body: /Tej gry już nie ma\./ },
    ],
    ["deleted game's old link is not found", () => request(`/j/${room.link}`, { cookies: olaJar }), { status: 404 }],
    [
      "deleting a deleted game is not found",
      () => act("delete", {}, hostJar),
      { status: 404, body: /^\{"error":"not_found"\}$/ },
    ],
  ];
}

// The main room's history page as its host reads it (S-26, context/changes/game-history-details/plan.md, Faza 3 #7),
// its body told in words like linkPreview, so nothing the script prints holds a nick or a count of votes. After the
// full evening (GAME: question 1 revealed in the round's steps, question 2 the approved proposal and skipped, question 3
// revealed, question 4 cut short by "Zakończ grę") the page has exactly two result tables, one mark of a skipped
// question, one of a question cut short, one badge of a guest's proposal and the summary's heading ("Podsumowanie
// wieczoru", Karol's pick N2): "the game's history", else the first that is off ("<n> result tables", "<n> marks of a
// skipped question", ...). In the shorter modes (SMOKE_GAME=0, SMOKE_ROUND=0) the game ends otherwise, so only the
// status counts; a page that is not there is "no history page". Each pattern is part of the page's HTML as React
// writes it: a tag, or a text between tags.
const HISTORY_PAGE = [
  { told: "result tables", pattern: /<table\b/g, count: 2 },
  { told: "marks of a skipped question", pattern: /Pytanie pominięte\./g, count: 1 },
  { told: "marks of a question cut short", pattern: /Gra skończyła się przed odsłoną\./g, count: 1 },
  { told: "badges of a guest's proposal", pattern: />propozycja gościa</g, count: 1 },
  { told: "summary headings", pattern: />Podsumowanie wieczoru</g, count: 1 },
];
const HISTORY_TOLD = "the game's history";

async function historyPage() {
  const actual = await request(`/gry/${room.id}`, { cookies: hostJar, readBody: true });
  let told = actual.status === 200 ? HISTORY_TOLD : "no history page";
  if (GAME && actual.status === 200) {
    for (const check of HISTORY_PAGE) {
      const count = (actual.body.match(check.pattern) ?? []).length;
      if (count !== check.count) {
        told = `${count} ${check.told}`;
        break;
      }
    }
  }
  return { ...actual, body: told, told };
}

// S-26's history of one ended game (context/changes/game-history-details/plan.md, Faza 2 #5 and Faza 3 #7) through the
// real page /gry/<id>, at the end of every run, in every mode, while the host is still signed in and before
// deleteSteps() deletes the main room. The main room is ended by now in every mode ("Zakończ grę", or "Nowa gra" with
// the confirmation; with SMOKE_ROUND=0 a game that never started, whose page still opens), and the room "Nowa gra"
// opened at the end waits in the lobby. A game no room has and the open room get the page's 404, the main room its
// history, after the full evening with its content (historyPage). No step's name says anything of the votes.
function historySteps() {
  return [
    [
      "host's history of an unknown game is not found",
      () => request(`/gry/${UNKNOWN_GAME}`, { cookies: hostJar }),
      { status: 404 },
    ],
    [
      "host's history of the open game is not found",
      () => request(`/gry/${listRoom.id}`, { cookies: hostJar }),
      { status: 404 },
    ],
    ["host opens the ended game's history", historyPage, { status: 200, body: /^the game's history$/ }],
  ];
}

const roomSteps = [
  [
    "host signs in",
    () => request("/api/auth/signin", { method: "POST", form: { email, password }, cookies: hostJar }),
    { status: 302, location: HOME },
  ],
  [
    "signin page sends signed-in host home",
    () => request("/auth/signin", { cookies: hostJar }),
    { status: 302, location: HOME },
  ],
  [
    "signin page still shows an error to signed-in host",
    () => request("/auth/signin?error=access_denied", { cookies: hostJar }),
    { status: 200 },
  ],
  [
    "host creates a room",
    async () => {
      const actual = await newRoom({ confirmClose: true });
      room.id = ROOM_PATH.exec(actual.location)?.[1] ?? "";
      return actual;
    },
    { status: 302, location: ROOM_PATH },
  ],
  [
    "room page shows host the link",
    async () => {
      const actual = await request(`/r/${room.id}`, { cookies: hostJar, readBody: true });
      room.link = LINK_IN_PAGE.exec(actual.body)?.[1] ?? "";
      return actual;
    },
    { status: 200, body: LINK_IN_PAGE },
  ],
  ["home renders for signed-in host", () => request("/", { cookies: hostJar }), { status: 200 }],
  // The security headers of the middleware (security-hardening, W-4) on pages, a redirect and a JSON route.
  ["the game's answers carry the security headers", securityHeaders, { status: 200, body: /^the game's headers$/ }],
  // Guests. Opening the link only reads (Discord fetches it for its preview): however often, it sets no player cookie
  // and adds nobody to the room. Joining sets the cookie, and with it the lobby knows Ola again after a refresh. The
  // nick stays taken, also by "Ola " (a trailing space), "O\u200Bla" (a zero-width space) and "Ola\u{FE0F}" (a
  // variation selector, decision D5 in context/archive/2026-10-13-first-live-round/research.md), which look like it; "ola" is
  // another nick, because case counts.
  ["guest sees the join form", () => request(`/j/${room.link}`, { cookies: olaJar }), { status: 200 }],
  // The card Discord makes of the link (join-page-ui): the game's text, never the room's data.
  [
    "the link's preview is the game's card, without the room's data",
    () => linkPreview(LINK_CARD),
    { status: 200, body: /^the game's card$/ },
  ],
  // The same card in English, for a link copied from an English screen (S-27, decision 10): the address alone decides,
  // as Discord sends no cookie and no language of its own.
  [
    "the preview of a link copied from an English screen is the English card",
    () => linkPreview(LINK_CARD_EN, "?lang=en"),
    { status: 200, body: /^the game's card$/ },
  ],
  // What a phone needs to add the game to its home screen (home-screen-icon): the manifest and the icons it names.
  ["the manifest and the game's icons are served", gameIcons, { status: 200, body: /^the game's icons$/ }],
  ["opening the link three times sets no player cookie", openLinkThreeTimes, { status: 200, noCookie: "mlt_player_" }],
  ["opening the link adds no player", () => lobby(room.id, hostJar), { status: 200, body: ONLY_ONE_PLAYER }],
  [
    "guest joins as Ola and gets the room's cookie",
    () => join("Ola", olaJar),
    () => ({ ...thisRoom(), cookie: `mlt_player_${room.id}` }),
  ],
  [
    "lobby lists the host and Ola",
    () => lobby(room.id, olaJar),
    { status: 200, body: /"nick":"Smoke host".*"nick":"Ola"/ },
  ],
  ["lobby with Ola's cookie still shows Ola as me", () => lobby(room.id, olaJar), { status: 200, body: /"me":"Ola"/ }],
  // The room's page gives a guest's screen what it needs to check the Worker's signature (room-chat, Faza 1): without
  // the public key that screen would show no emote.
  [
    "the room's page carries the channel's public key",
    async () => {
      const actual = await request(`/r/${room.id}`, { cookies: olaJar, readBody: true });
      return { ...actual, body: decodeEntities(actual.body) };
    },
    { status: 200, body: SIGNING_KEY_IN_PAGE },
  ],
  // And the key of KLIPY's gif search (room-chat-gifs, Faza 2 #3): without it that screen's chat has no gifs.
  [
    "the room page carries the gif search key",
    async () => {
      const actual = await request(`/r/${room.id}`, { cookies: olaJar, readBody: true });
      return { ...actual, body: decodeEntities(actual.body) };
    },
    { status: 200, body: GIF_SEARCH_KEY_IN_PAGE },
  ],
  ["same plain nick Ola again is taken", () => join("Ola", new Map()), { status: 302, location: NICK_TAKEN }],
  ["nick with a trailing space is taken", () => join("Ola ", new Map()), { status: 302, location: NICK_TAKEN }],
  ["nick with a zero-width space is taken", () => join("O\u200Bla", new Map()), { status: 302, location: NICK_TAKEN }],
  [
    "nick with a variation selector is taken",
    () => join("Ola\u{FE0F}", new Map()),
    { status: 302, location: NICK_TAKEN },
  ],
  ["same nick in another case joins", () => join("ola", secondGuestJar), thisRoom],
  ["lobby without the cookie is not found", () => lobby(room.id, new Map()), { status: 404 }],
  // The round (S-02) in this room, with three players: the host, Ola and the second guest. Skipped with SMOKE_ROUND=0.
  ...roundSteps(),
  // "Nowa gra" without the confirmation, while the game is in play (still in the lobby with SMOKE_ROUND=0): guests are
  // in the room, so it only asks and changes nothing. Before the evening's steps, which close the room, so every run
  // checks it.
  [
    "new game asks before closing a room with guests",
    () => newRoom({ confirmClose: false }),
    { status: 302, location: "/?error=open_room_has_guests" },
  ],
  // The evening (S-03) on from the round's reveal. Skipped with SMOKE_GAME=0 and SMOKE_ROUND=0.
  ...gameSteps(),
  ...closingSteps(),
  ["unknown link is not found", () => request("/j/AAAAAAAAAAAAAAAAAAAAAA", { cookies: new Map() }), { status: 404 }],
  // S-26: the history of one ended game, before the main room is deleted. In every mode.
  ...historySteps(),
  // S-13: the list of own games and the deletion of every ended game, while the host is signed in. In every mode.
  ...deleteSteps(),
  [
    "host signs out",
    () => request("/api/auth/signout", { method: "POST", cookies: hostJar }),
    { status: 302, location: HOME },
  ],
];

// A string matches the start of the value, a RegExp the pattern.
function matches(pattern, value) {
  return pattern instanceof RegExp ? pattern.test(value) : value.startsWith(pattern);
}

// At least one cookie this step set has `part` in its name, and every such cookie is HttpOnly.
function httpOnlyOk(actual, part) {
  const named = actual.cookies.filter((cookie) => cookie.includes(part));
  return named.length > 0 && named.every((cookie) => actual.httpOnly.includes(cookie));
}

// The same for Secure, checked only on https (HTTPS): a run against the dev server sees no Secure.
function secureOk(actual, part) {
  if (!HTTPS) return true;
  const named = actual.cookies.filter((cookie) => cookie.includes(part));
  return named.length > 0 && named.every((cookie) => (actual.secure ?? []).includes(cookie));
}

let failed = 0;
const skippedBecause = new Map();
for (const [name, run, expectation] of [...steps, ...roomSteps]) {
  // A round, evening, list or removal step with SMOKE_ROUND=0, SMOKE_GAME=0 or SMOKE_LIST=0: the third element names
  // the switch.
  if (run === null) {
    skippedBecause.set(expectation, (skippedBecause.get(expectation) ?? 0) + 1);
    console.log(`SKIP  ${name}  (${expectation})`);
    continue;
  }
  const actual = await run();
  // A function gives values known only after earlier steps (the room id).
  const expected = typeof expectation === "function" ? expectation() : expectation;
  // location: Location starts with it (a string) or matches it (a RegExp); exact: Location is exactly it (a bare "/"
  // as a prefix matches any path); contains: Location has every part; body: the response text matches it; cookie: a
  // cookie this step set ends with it; noCookie: no cookie this step set has it in its name; httpOnly: the step set
  // cookies whose names contain it, all of them HttpOnly; secure: the same for Secure, on https only.
  const contains = expected.contains ?? [];
  const ok =
    actual.status === expected.status &&
    (expected.location === undefined || matches(expected.location, actual.location)) &&
    (expected.exact === undefined || actual.location === expected.exact) &&
    contains.every((part) => actual.location.includes(part)) &&
    (expected.body === undefined || expected.body.test(actual.body ?? "")) &&
    (expected.cookie === undefined || actual.cookies.some((cookie) => cookie.endsWith(expected.cookie))) &&
    (expected.noCookie === undefined || !actual.cookies.some((cookie) => cookie.includes(expected.noCookie))) &&
    (expected.httpOnly === undefined || httpOnlyOk(actual, expected.httpOnly)) &&
    (expected.secure === undefined || secureOk(actual, expected.secure));
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${actual.status} ${mask(actual.location)}`);
  if (!ok) {
    failed++;
    console.log(`      expected ${expected.status} ${expected.exact ?? expected.location ?? ""}`);
    if (contains.length > 0) console.log(`      expected Location to contain ${contains.join(" and ")}`);
    if (expected.body !== undefined) console.log(`      expected the body to match ${expected.body}`);
    // Only a step that tells its body in words (linkPreview, gameIcons) gives `told`; a raw body is never printed.
    if (actual.told !== undefined) console.log(`      got ${actual.told}`);
    if (expected.cookie !== undefined) {
      console.log(`      expected a cookie ending in ${expected.cookie}, set: ${actual.cookies.join(", ") || "none"}`);
    }
    if (expected.noCookie !== undefined) {
      console.log(
        `      expected no cookie containing ${expected.noCookie}, set: ${actual.cookies.join(", ") || "none"}`,
      );
    }
    if (expected.httpOnly !== undefined) {
      console.log(
        `      expected HttpOnly cookies containing ${expected.httpOnly}, HttpOnly: ${actual.httpOnly.join(", ") || "none"}`,
      );
    }
    if (expected.secure !== undefined && HTTPS) {
      console.log(
        `      expected Secure cookies containing ${expected.secure}, Secure: ${(actual.secure ?? []).join(", ") || "none"}`,
      );
    }
  }
}

const skippedNote = skippedBecause.size
  ? ` (${[...skippedBecause].map(([reason, count]) => `${count} step(s) skipped: ${reason}`).join(", ")})`
  : "";
console.log(failed ? `\n${failed} step(s) failed${skippedNote}` : `\nAll smoke steps passed${skippedNote}`);
process.exit(failed ? 1 : 0);
