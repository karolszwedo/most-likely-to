import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PartyPopper, Plus, ShieldCheck, ShieldMinus, SkipForward } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import EmoteBar, { type EmoteBarPreview } from "@/components/room/EmoteBar";
import EmoteBubbles, { type ShownEmote } from "@/components/room/EmoteBubbles";
import RoomChat, { type ChatBody, type ChatPreview } from "@/components/room/RoomChat";
import { focusTarget, focusWasLost } from "@/components/room/focus";
import GameSummary from "@/components/room/GameSummary";
import type { HostActionsPreview } from "@/components/room/HostActions";
import JoinRequests from "@/components/room/JoinRequests";
import { LiveBanner } from "@/components/room/LiveBanner";
import { RemovalVoteBar, type RemovalBarPreview } from "@/components/room/RemovalVoteBar";
import { mayRemove } from "@/components/room/RemovePlayerButton";
import PlayerLink from "@/components/room/PlayerLink";
import ProposalForm, { type ProposalFormPreview } from "@/components/room/ProposalForm";
import type { QuestionListActions } from "@/components/room/QuestionList";
import QuestionProposals, { type QuestionProposalsPreview } from "@/components/room/QuestionProposals";
import type { QuestionReactionPreview, Reaction } from "@/components/room/QuestionReaction";
import RoomLobby, { type LobbyPreview } from "@/components/room/RoomLobby";
import { RoomErrorBoundary } from "@/components/room/RoomErrorBoundary";
import { endInHalves, roomColumn } from "@/components/room/room-frame";
import { sendRoomAction, type ActionOutcome, type RoomAction } from "@/components/room/room-actions";
import RoundReveal from "@/components/room/RoundReveal";
import RoundSkipped from "@/components/room/RoundSkipped";
import RoundVoting, { type VotingPreview } from "@/components/room/RoundVoting";
import { useRoomState, type LivePreview, type RoomLiveConfig } from "@/components/room/useRoomState";
import type { UiLang } from "@/lib/i18n";
import { useScreenLang } from "@/lib/i18n/live-lang";
import { I18nProvider, useLang, useSpoken, useT, useTextState } from "@/lib/i18n/react";
import { announcement, announcementKey, removalAnnouncement, roleAnnouncement, skipNotice } from "@/lib/rooms/announce";
import type { SignedFields } from "@/lib/live-sync/signature";
import { playerColors, type ResultView } from "@/lib/rooms/chart";
import { appendChatMessage, keepPlayersChat, parseChatMessage, type ChatMessage } from "@/lib/rooms/chat";
import { EMOTE_MAX_SHOWN, EMOTE_SHOW_MS, parseEmoteMessage, type EmoteMessage } from "@/lib/rooms/emotes";
import { forgetMyVote } from "@/lib/rooms/my-vote";
import { removalEnd, removalOpened, type RemovalEnd } from "@/lib/rooms/removal-notice";
import {
  browserNickStorage,
  browserSessionStorage,
  colorAskedIn,
  markColorAsked,
  readRememberedColor,
  rememberColor,
  rememberedColorRequest,
  rememberNick,
} from "@/lib/rooms/remembered-nick";
import type { RoomView } from "@/lib/rooms/shared";
import { cn } from "@/lib/utils";
import {
  browserLayoutStorage,
  DEFAULT_VOTE_LAYOUT,
  readVoteLayout,
  rememberVoteLayout,
  type VoteLayout,
} from "@/lib/vote-layout";

// Starting state for the dev previews (/dev/room-states with several screens on one page, /dev/room-window with one);
// the real page never sets it. With a preview the screen makes no network call at all: no fetch, no channel, no
// report, and its actions only answer "ok" (a vote shows "Głos oddany", a thumb is pressed at once; a leader's actions
// and the host's co-host switch stay busy, as they do until the new state arrives).
export interface ScreenPreview extends LivePreview, LobbyPreview, VotingPreview {
  idPrefix: string;
  // The reveal as if the player had picked this view with the toggle.
  resultView?: ResultView;
  // The voting's two lists as if the player had picked this look with the toggle "Kafelki | Lista"; without it the
  // default. A preview never reads or writes the browser's storage.
  voteLayout?: VoteLayout;
  // A leader's buttons of the voting, the reveal or the skipped last question.
  host?: HostActionsPreview;
  // The notice of the co-host role (S-07) as if it had just changed to the view's leader: given (leader true) or taken.
  roleNotice?: boolean;
  // The thumbs of the reveal: one given, a tap on its way or refused.
  reaction?: QuestionReactionPreview;
  // The screen throws once it is in the browser, to show RoomErrorBoundary's screen.
  crash?: boolean;
  // The emotes' bar and bubbles: the bar resting or refused, bubbles on the screen (they stay; only a channel's emote
  // goes away after EMOTE_SHOW_MS).
  emotes?: EmotesPreview;
  // A player's proposal form and a leader's list of proposals (S-10).
  proposalForm?: ProposalFormPreview;
  proposals?: QuestionProposalsPreview;
  // The screen fills the window as on /r/… (/dev/room-window): the chat, the emotes' bar and bubbles stand where they do
  // there. Without it (/dev/room-states, several screens on one page) all of them stay inside the screen's frame.
  window?: boolean;
  // The reveal comes in with its motion as it mounts, as when the result is revealed in an open tab
  // (/dev/room-window); without it a preview's reveal stands, as after a reload.
  revealMotion?: boolean;
  // The room's chat (S-23): its messages, texts and gifs, the field typed in, resting or refused, below lg unfolded or
  // folded with new messages, and the gif search open in one of its states (room-chat-gifs).
  chat?: ChatPreview;
  // The bar of a vote to remove a player (S-31): its "Za" or "Cofnij" on its way or refused; and the quiet line in its
  // place as if that vote had just ended in the view shown.
  removalBar?: RemovalBarPreview;
  removalNotice?: RemovalEnd;
}

export interface EmotesPreview extends EmoteBarPreview {
  shown?: EmoteMessage[];
}

// The players' link comes with the room's state (RoomView.linkUrl, S-09), so a link replaced by a removal reaches the
// screen with the next fetch, not only on a page load. gifSearchKey: the key of KLIPY's gif search the room's page
// hands over (room-chat-gifs: getGifSearchKey, src/lib/rooms/gif-key.ts), apart from the live config, or null without
// one, and then the chat has no button "GIF" (RoomChat); a preview gives its own or null, and never asks KLIPY.
interface Props {
  roomId: string;
  initial: RoomView;
  realtime?: RoomLiveConfig | null;
  gifSearchKey: string | null;
  preview?: ScreenPreview;
}

// /dev/room-states: throws after the first render in the browser, so the server's render of the page still works
// (an error boundary catches nothing on the server).
function PreviewCrash() {
  useEffect(() => {
    throw new Error("Preview crash");
  }, []);
  return null;
}

// "Koniec wieczoru" for everyone once the room is closed: "Zakończ grę", "Nowa gra" or the sweep of abandoned games
// (decision D4 of context/archive/2026-10-15-full-game-evening/research.md), the same screen whichever way it closed.
// Under the thanks the summary of the game (S-15, PRD FR-022: GameSummary) when it had a revealed question; a game with
// none ends as before, with no summary. With the summary's chart, from lg two halves (endInHalves): the title, the
// counts, the nicks with none and the next step on the left, the chart on the right; below lg, and without a chart,
// one column in the order of the DOM. The title stays first, so the focus after "Zakończ grę" goes to it.
function EveningEnd({ view, idPrefix, titleAs: Title }: { view: RoomView; idPrefix: string; titleAs: "h1" | "h2" }) {
  const t = useT();
  const halves = endInHalves(view);
  return (
    <section
      className={cn(
        "flex flex-col items-center gap-4 py-12 text-center",
        halves && "lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-10 lg:gap-y-5 lg:py-0 lg:text-left",
      )}
    >
      <div className={cn("flex flex-col items-center gap-4", halves && "lg:col-start-1 lg:items-start")}>
        <PartyPopper aria-hidden="true" className="text-muted-foreground size-10" />
        <Title className={cn("text-2xl font-semibold text-balance", halves && "lg:text-4xl")}>{t.room.end.title}</Title>
        <p className="text-lg">{t.room.end.thanks}</p>
      </div>
      {view.summary !== null && (
        <GameSummary
          colors={playerColors(view.players)}
          me={view.me}
          summary={view.summary}
          place="end"
          idPrefix={idPrefix}
          halves={halves}
        />
      )}
      <div className={cn(halves && "lg:col-start-1")}>
        {view.role === "host" ? (
          <a href="/" className={buttonVariants()}>
            <Plus />
            {t.room.end.newGame}
          </a>
        ) : (
          <p className="text-muted-foreground">{t.room.end.askHost}</p>
        )}
      </div>
    </section>
  );
}

// A leader's (the host's or a co-host's) moves that replace the whole view; after them the focus goes to the new view's
// heading. "Jeszcze 5 pytań" (more, game-length) is one of them: it opens the next question at once. A leader's
// answer to a latecomer ("Wpuść", "Odrzuć"), the host's co-host switch, a leader's removal of a player (remove, S-09:
// a move on the list of players, as the switch), the host's moves on the game's question list in
// the lobby ("Przejrzyj pytania", "Dolosuj pytanie", "Usuń", "Popraw", "Dodaj"; QuestionList moves the focus itself),
// a player's thumb on the reveal, a player's proposal and a leader's answer to one (S-10) keep the view, so they keep
// the focus too; when one of the player's own moves takes the pressed button away (an answer that empties its row, the
// last proposal of the limit, a vote), the focus goes by the rule of src/components/room/focus.ts.
const VIEW_CHANGING: readonly RoomAction[] = ["start", "reveal", "next", "more", "skip", "end"];

// The room's screen for its host or a player: the lobby, the round's voting, its reveal, a skipped last question or
// the end of the evening, chosen by the room's status and the round's phase. A leader (the host or a co-host, S-07;
// view.leader) gets the moves of the game and, while a game is in play, the latecomers waiting to be let in (S-08)
// above the view, the players' proposals of questions (S-10) and the players' link above it too (S-09); the host alone
// keeps the game's question list, the co-host switch and "Nowa gra". Every player may propose a question (S-10), under
// the view until the room closes, and writes on the room's chat (S-23) and sends emotes (S-16) in every status.
// useRoomState keeps the state live; the actions go to the game's endpoints and then look again at once, without
// waiting for the bell.
function RoomContent({ roomId, initial, realtime, gifSearchKey, preview }: Props) {
  const t = useT();
  const lang = useLang();
  const isPreview = Boolean(preview);
  // The players' emotes on this screen (S-16), from the room's players' channel: only what the Worker signed for this
  // room (useRoomState opens the envelope, room-chat), and of that only an emote of the list from a player on this
  // screen's own list of players (parseEmoteMessage), each for EMOTE_SHOW_MS, the oldest dropped past EMOTE_MAX_SHOWN. A
  // preview's bubbles stay.
  const [emotes, setEmotes] = useState<ShownEmote[]>(() =>
    (preview?.emotes?.shown ?? []).map((message, index) => ({ ...message, key: index })),
  );
  const emoteKey = useRef(emotes.length);
  const emoteTimers = useRef(new Set<number>());
  const nicksRef = useRef<ReadonlySet<string>>(new Set(initial.players.map((player) => player.nick)));
  const onEmote = useCallback((fields: SignedFields) => {
    const message = parseEmoteMessage(fields, nicksRef.current);
    if (!message) return;
    const key = emoteKey.current;
    emoteKey.current += 1;
    setEmotes((shown) => [...shown, { ...message, key }].slice(-EMOTE_MAX_SHOWN));
    const timer = window.setTimeout(() => {
      emoteTimers.current.delete(timer);
      setEmotes((shown) => shown.filter((emote) => emote.key !== key));
    }, EMOTE_SHOW_MS);
    emoteTimers.current.add(timer);
  }, []);
  useEffect(() => {
    const timers = emoteTimers.current;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);
  // The room's chat (S-23), from the same channel and through the same check: a message of a player on this screen's
  // own list (parseChatMessage), each id once, the last CHAT_MAX_KEPT (appendChatMessage): texts and gifs from KLIPY's
  // media hosts (room-chat-gifs). Only in this tab's memory, never in the browser's storage, so a reload starts empty.
  // A preview starts with its own messages.
  const [chat, setChat] = useState<readonly ChatMessage[]>(() => preview?.chat?.messages ?? []);
  const onChat = useCallback((fields: SignedFields) => {
    const message = parseChatMessage(fields, nicksRef.current);
    if (!message) return;
    setChat((list) => appendChatMessage(list, message));
  }, []);
  const { view, refreshFailed, liveBroken, refresh, refreshes } = useRoomState({
    roomId,
    initial,
    realtime,
    lang,
    preview,
    onEmote,
    onChat,
  });
  // The browser tab's name goes along with a switch of the language; a preview leaves its page's name alone.
  const tabTitle = t.room.page.tabTitle.lobby;
  useEffect(() => {
    if (!isPreview) document.title = tabTitle;
  }, [isPreview, tabTitle]);
  // A layout effect, so the new list holds before the browser runs anything else: a message of a removed player that
  // finishes its check right after the render that took the player's messages away (keepPlayersChat below) meets the
  // list without them and stays away (impl-review F4). A layout effect does nothing on the server, as React 19 renders.
  useLayoutEffect(() => {
    nicksRef.current = new Set(view.players.map((player) => player.nick));
  }, [view.players]);
  // A removed player's messages leave the chat (room-chat, decision 2): as soon as a refreshed state brings a list of
  // players without their nick, from the chat's list itself, not only from what is drawn, so a player who comes in later
  // under the same nick never brings them back. Adjusting state while rendering (react.dev, "You Might Not Need an
  // Effect"), as the announcement below.
  const [chatPlayers, setChatPlayers] = useState(view.players);
  if (view.players !== chatPlayers) {
    setChatPlayers(view.players);
    const nicks = new Set(view.players.map((player) => player.nick));
    setChat((list) => keepPlayersChat(list, nicks));
  }
  const inFrame = isPreview && !preview?.window;
  const idPrefix = preview ? `${preview.idPrefix}-` : "";
  // The states page has its own h1, so there the screen's title is an h2 (as titleAs in SignInCard.astro).
  const titleAs = isPreview ? "h2" : "h1";
  const key = announcementKey(view);
  // Adjusting state while rendering (react.dev, "You Might Not Need an Effect"): a new question, phase or status sets
  // the announcement (src/lib/rooms/announce.ts); never on the first render.
  const [shownKey, setShownKey] = useState(key);
  const [announced, setAnnounced] = useTextState("");
  // "Koło" or "Paski" as this player picked it; null until they do. Here and not in RoundReveal, so the pick survives
  // the next round while the page lives. Never sent anywhere or stored.
  const [resultView, setResultView] = useState<ResultView | null>(preview?.resultView ?? null);
  // "Kafelki" or "Lista" for the voting's two lists, as this player picked it (src/lib/vote-layout.ts). Here and not in
  // RoundVoting, which mounts anew with every question, so the pick holds for the next ones; remembered in this browser
  // alone, so it holds after a reload and in the next games too, and no other player sees it.
  const [voteLayout, setVoteLayout] = useState<VoteLayout>(preview?.voteLayout ?? DEFAULT_VOTE_LAYOUT);
  // Read after mounting, not in useState, so the first render matches the server's HTML, which knows no pick and has
  // the default (as useNickField reads the remembered nick): a player who picked "Lista" sees the tiles for a moment
  // after a reload. Never from a preview.
  useEffect(() => {
    if (isPreview) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of the browser's storage after hydration, which the server's render cannot see
    setVoteLayout(readVoteLayout(browserLayoutStorage()));
  }, [isPreview]);
  const chooseVoteLayout = useCallback(
    (next: VoteLayout) => {
      setVoteLayout(next);
      if (!isPreview) rememberVoteLayout(browserLayoutStorage(), next);
    },
    [isPreview],
  );
  // The number of the round whose reveal reached this screen while it stood (the voting turned into the reveal in this
  // tab, or a phone that slept through the voting woke up on it: the result is new to that player too): only that reveal
  // comes in with the motion (RoundReveal's animate, reveal-motion.ts; AGENTS.md §UI). Never on the first render, so
  // after a reload or for a latecomer on the reveal the result stands, but a preview may ask for it (revealMotion). Set
  // with the announcement, so a refresh that keeps the key (polling, the bell) never plays it again.
  const [motionRound, setMotionRound] = useState<number | null>(() =>
    preview?.revealMotion && initial.round !== null ? initial.round.number : null,
  );
  if (key !== shownKey) {
    setShownKey(key);
    setAnnounced(announcement(view, lang));
    if (view.round?.phase === "revealed") setMotionRound(view.round.number);
  }
  // The co-host role given or taken by the host between two refreshes (S-07; roleAnnouncement), apart from the key: said
  // in a live region of its own and shown above the view until the view moves on (another question, phase or status) or
  // the role changes again. Never on the first render, but a preview may start with it (roleNotice). wasLeader: before
  // the change, so the words are made in the screen's language now.
  const [shownLeader, setShownLeader] = useState(view.leader);
  const [roleNews, setRoleNews] = useState<{ wasLeader: boolean; key: string } | null>(() =>
    preview?.roleNotice ? { wasLeader: !initial.leader, key } : null,
  );
  // The same words in the live region, made once: a switch of the language changes the notice on the screen and empties
  // the region, so the change is never read out again as news.
  const [roleAnnounced, setRoleAnnounced] = useTextState(
    preview?.roleNotice ? roleAnnouncement(!initial.leader, initial, lang) : "",
  );
  if (view.leader !== shownLeader) {
    setShownLeader(view.leader);
    setRoleNews({ wasLeader: shownLeader, key });
    setRoleAnnounced(roleAnnouncement(shownLeader, view, lang));
  }
  const roleNotice = roleNews !== null && roleNews.key === key ? roleAnnouncement(roleNews.wasLeader, view, lang) : "";
  // A vote to remove a player opened or ended between two refreshes (S-31; removal-notice.ts), apart from the key, as
  // the role: the end is shown in the bar's place (RemovalVoteBar) until the view moves on or a newer end replaces it,
  // and both are said in a live region of their own. Never on the first render (after a reload, or for a latecomer,
  // nothing ended in front of them), but a preview may start with an end (removalNotice); never once the room is closed
  // (the game's end takes every vote with it, and "Koniec wieczoru" says enough). A change of the count of "Za" alone is
  // no news: the bar shows it.
  const [removalSeen, setRemovalSeen] = useState(view);
  const [removalNews, setRemovalNews] = useState<{ end: RemovalEnd; key: string } | null>(() =>
    preview?.removalNotice ? { end: preview.removalNotice, key } : null,
  );
  const [removalSaid, setRemovalSaid] = useState<{ end: RemovalEnd | null; opened: string | null } | null>(null);
  if (view !== removalSeen) {
    setRemovalSeen(view);
    const ended = removalEnd(removalSeen, view);
    const opened = removalOpened(removalSeen, view);
    if (view.status !== "closed" && (ended !== null || opened !== null)) {
      if (ended !== null) setRemovalNews({ end: ended, key });
      setRemovalSaid({ end: ended, opened });
    }
  }
  const removalNotice =
    removalNews !== null && removalNews.key === key && view.status !== "closed" ? removalNews.end : null;
  // Put together while drawing, in the screen's language now: a switch of the language keeps the region quiet until
  // the next news (useSpoken).
  const removalSpoken = useSpoken(removalSaid === null ? "" : removalAnnouncement(removalSaid, view.me, lang));
  const contentRef = useRef<HTMLDivElement>(null);
  // The view's title, its first heading: where the focus goes after a move that replaced the view, and when the
  // player's own move took the pressed button away with nothing nearer left (focus.ts; JoinRequests and
  // QuestionProposals stand outside contentRef and get it as a prop).
  const focusTitle = useCallback(() => {
    focusTarget(contentRef.current?.querySelector<HTMLElement>("h1, h2") ?? null);
  }, []);
  // The view the host's move started from, until another view replaces it: the pressed button goes away with its view,
  // so the focus goes to the new heading instead of the page's start. Other players' focus is never moved.
  const movedFrom = useRef<string | null>(null);
  // A leader's accepted "Usuń" (S-09) until the refreshed list has no such nick: the removed nick, the view it was
  // pressed in and the nick of the next row with "Usuń", if any. Kept apart from movedFrom: a removal that keeps the
  // view must not leave a target that a later move of someone else would take the focus to.
  const removal = useRef<{ nick: string; key: string; next: string | null } | null>(null);
  // The player's own vote from the press until the state shows it: the view it was cast in and the round's number.
  // Here and not in RoundVoting, which goes away with the view when the vote is the last one and reveals the round.
  const pendingVote = useRef<{ key: string; round: number } | null>(null);
  // A guest's accepted opening of a vote to remove a player (S-31) until the state shows it: the nick and the view it
  // was pressed in. The entry went away with the vote's target (mayOpenRemoval), so the focus goes to the new bar's
  // title, not to its "Za" or "Cofnij", where a second Enter would take the own "Za" back at once. A refusal drops it.
  const pendingOpening = useRef<{ nick: string; key: string } | null>(null);
  // The bar's title and the notice of an ended vote (RemovalVoteBar), outside contentRef.
  const removalTitleRef = useRef<HTMLParagraphElement>(null);
  const removalNoticeRef = useRef<HTMLParagraphElement>(null);
  // What a screen reader hears after the leader's own removal; the link's change is said by PlayerLink.
  const [removedNotice, setRemovedNotice] = useTextState("");
  useEffect(() => {
    if (movedFrom.current === null || movedFrom.current === key) return;
    movedFrom.current = null;
    focusTitle();
  }, [key, focusTitle]);
  // After the leader's own removal, once the list has no such nick: the pressed button went away with its row, so the
  // focus goes to the next row's "Usuń" or, with none, to the heading "Gracze"; when the removal revealed the round (the
  // last vote it waited for), the view went away too, and the focus goes to the new view's heading, as after a move
  // that changes the view. Only when the focus was lost with the button: a leader who moved on keeps their place.
  useEffect(() => {
    const removed = removal.current;
    if (removed === null || view.players.some((player) => player.nick === removed.nick)) return;
    removal.current = null;
    setRemovedNotice(t.room.screen.removed(removed.nick));
    if (!focusWasLost()) return;
    const content = contentRef.current;
    if (removed.key === key && removed.next !== null) {
      const next =
        [...(content?.querySelectorAll<HTMLElement>("[data-remove]") ?? [])].find(
          (button) => button.dataset.remove === removed.next,
        ) ?? null;
      if (focusTarget(next)) return;
    }
    if (removed.key === key) {
      focusTarget(content?.querySelector<HTMLElement>(`#${CSS.escape(idPrefix)}players-heading`) ?? null);
      return;
    }
    focusTitle();
  }, [view, key, idPrefix, focusTitle, setRemovedNotice, t]);
  // After the player's own vote, once the state shows it (this round's me_voted) or the view moved on (the vote was the
  // last one and revealed the round, or a leader skipped the question or ended the game meanwhile): "Zagłosuj" went
  // away with the form, so the focus goes to the view's title, the voting's or the reveal's, not to "Głos oddany", an
  // alert read out already. Only when the focus was lost with the button. A preview gets no state, so it never moves.
  useEffect(() => {
    const cast = pendingVote.current;
    if (cast === null) return;
    const shown =
      cast.key !== key || (view.round?.phase === "voting" && view.round.number === cast.round && view.round.me_voted);
    if (!shown) return;
    pendingVote.current = null;
    if (focusWasLost()) focusTitle();
  }, [view, key, focusTitle]);
  // After the player's own opening of a vote, once the state shows it (the vote over that nick, or the nick gone with a
  // vote that settled at once): the pressed entry went away, so the focus goes to the bar's title, else the notice in
  // its place, else the view's title. Only when the focus was lost with the entry; dropped when the view moved on
  // before the state showed the vote.
  useEffect(() => {
    const opening = pendingOpening.current;
    if (opening === null) return;
    const opened = view.removal.vote?.nick === opening.nick;
    const gone = !view.players.some((player) => player.nick === opening.nick);
    if (!opened && !gone) {
      if (opening.key !== key) pendingOpening.current = null;
      return;
    }
    pendingOpening.current = null;
    if (!focusWasLost()) return;
    if (focusTarget(opened ? removalTitleRef.current : removalNoticeRef.current)) return;
    focusTitle();
  }, [view, key, focusTitle]);
  // The nick the database took for this player (the host, a guest or a latecomer let in) becomes this browser's
  // remembered nick for the next join form and "Nowa gra" (S-14): only the nick, never a vote. Never from a preview.
  useEffect(() => {
    if (isPreview) return;
    rememberNick(browserNickStorage(), view.me);
  }, [isPreview, view.me]);
  // This tab's own vote (S-04, decision D1; my-vote.ts) lives only while its round is voting: here and not in
  // RoundVoting, which goes away with the round's view, it is forgotten at the reveal, a skip of the last question, the
  // game's end and in the lobby; the next round's vote (a skip opens it at once) forgets an entry of the round before
  // when it mounts. Never from a preview.
  const votingRound = view.round?.phase === "voting" ? view.round.number : null;
  useEffect(() => {
    if (isPreview || votingRound !== null) return;
    forgetMyVote(browserSessionStorage("my_vote"), roomId);
  }, [isPreview, roomId, votingRound]);

  const act = useCallback(
    async (action: RoomAction, body: unknown): Promise<ActionOutcome> => {
      if (isPreview) return { ok: true };
      if (VIEW_CHANGING.includes(action)) movedFrom.current = key;
      const outcome = await sendRoomAction(roomId, action, body, t);
      // Only a refused move of the leader's own drops its focus target: a thumb refused while "Następne pytanie" is on
      // its way (round_over) must not.
      if (!outcome.ok && VIEW_CHANGING.includes(action)) movedFrom.current = null;
      // Accepted or refused, the room's state may have moved on (a refused vote: already cast, already revealed).
      refresh();
      return outcome;
    },
    [isPreview, roomId, refresh, key, t],
  );
  // A player's message on the chat (S-23), a text or a gif ({ gif, title }, room-chat-gifs), sent as an emote is
  // (EmoteBar), past act: it changes nothing in the room's state, so nothing is looked at again and no move's focus is
  // noted. A preview sends nothing and answers "ok".
  const sendChat = useCallback(
    (body: ChatBody): Promise<ActionOutcome> =>
      isPreview ? Promise.resolve<ActionOutcome>({ ok: true }) : sendRoomAction(roomId, "chat", body, t),
    [isPreview, roomId, t],
  );
  const start = useCallback(() => act("start", {}), [act]);
  // The vote noted before it is sent, as removal: the bell may bring the state with it (or with the reveal) before the
  // answer. A refusal drops it, and the focus stays on "Zagłosuj", which waits focusable (RoundVoting).
  const vote = useCallback(
    async (target: string | null, round: number): Promise<ActionOutcome> => {
      const cast = { key, round };
      pendingVote.current = cast;
      const outcome = await act("vote", { target, round });
      if (!outcome.ok && pendingVote.current === cast) pendingVote.current = null;
      return outcome;
    },
    [act, key],
  );
  const reveal = useCallback((round: number) => act("reveal", { round }), [act]);
  const react = useCallback((reaction: Reaction, round: number) => act("react", { reaction, round }), [act]);
  const next = useCallback((round: number) => act("next", { round }), [act]);
  // "Jeszcze 5 pytań" after the game's last question (game-length), with the round's number as "Następne pytanie".
  const more = useCallback((round: number) => act("more", { round }), [act]);
  const skip = useCallback((round: number) => act("skip", { round }), [act]);
  const end = useCallback(() => act("end", {}), [act]);
  const admit = useCallback((nick: string) => act("admit", { nick }), [act]);
  const reject = useCallback((nick: string) => act("reject", { nick }), [act]);
  // A player's proposal of a question and a leader's answer to one (S-10), by the proposal's number.
  const propose = useCallback((text: string) => act("propose", { text }), [act]);
  const approveProposal = useCallback((number: number) => act("proposal-approve", { number }), [act]);
  const rejectProposal = useCallback((number: number) => act("proposal-reject", { number }), [act]);
  // The host's switch by a guest's nick: true gives the co-host role, false takes it back.
  const setCohost = useCallback((nick: string, cohost: boolean) => act("cohost", { nick, cohost }), [act]);
  // A leader's "Usuń" by a guest's nick on the list "Gracze" (S-09). Accepted, the screen remembers where the focus goes
  // once the refreshed list has no such nick (the effect below): the next row's "Usuń", taken from the list as it was
  // at the press.
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const remove = useCallback(
    async (nick: string): Promise<ActionOutcome> => {
      const before = viewRef.current;
      const at = before.players.findIndex((player) => player.nick === nick);
      const next = before.players.slice(at + 1).find((player) => mayRemove(before, player))?.nick ?? null;
      // Set before sending, as movedFrom: a state refreshed by the bell may come before the answer, and the effect
      // waits anyway until the list has no such nick (review of S-09, F4). A refusal drops it.
      const target = { nick, key, next };
      removal.current = target;
      const outcome = await act("remove", { nick });
      if (!outcome.ok) removal.current = removal.current === target ? null : removal.current;
      return outcome;
    },
    [act, key],
  );
  // A vote to remove a player (S-31): a guest with no role opens one from an entry by a nick, which counts as their own
  // "Za"; on the bar every player but the target gives "Za" (the same move) or takes it back ("Cofnij"). The opening is
  // noted before it is sent, as removal: the bell may bring the state with it before the answer.
  const openRemoval = useCallback(
    async (nick: string): Promise<ActionOutcome> => {
      const opening = { nick, key };
      pendingOpening.current = opening;
      const outcome = await act("removal-vote", { nick });
      if (!outcome.ok && pendingOpening.current === opening) pendingOpening.current = null;
      return outcome;
    },
    [act, key],
  );
  const voteRemoval = useCallback((nick: string) => act("removal-vote", { nick }), [act]);
  const withdrawRemoval = useCallback((nick: string) => act("removal-withdraw", { nick }), [act]);
  // The player's own colour from the palette on the list "Gracze" (S-18). Accepted, it becomes this browser's
  // remembered colour for the next game; a colour the game gave on the way in only when the player taps it in the
  // palette, which keeps it with no request (review of S-18, F4). Never from a preview.
  const ownColor = view.players.find((player) => player.nick === view.me)?.color ?? null;
  const setColor = useCallback(
    async (color: number): Promise<ActionOutcome> => {
      const outcome: ActionOutcome = color === ownColor ? { ok: true } : await act("color", { color });
      if (outcome.ok && !isPreview) rememberColor(browserNickStorage(), color);
      return outcome;
    },
    [act, isPreview, ownColor],
  );
  // The remembered colour (S-18, decision 5), asked for at most once per room: on the first state with the player on
  // the list, unless this tab has already asked in this room (sessionStorage; without it, once per page load), so a
  // reload in the middle of a game never changes the player's colour behind their back. Noted as asked first, then
  // sent only when rememberedColorRequest finds it free; a refusal (color_taken a moment before) passes in silence,
  // with no message and nothing remembered. Never from a preview.
  const colorAsked = useRef(false);
  useEffect(() => {
    if (isPreview || colorAsked.current || !view.players.some((player) => player.nick === view.me)) return;
    colorAsked.current = true;
    const session = browserSessionStorage();
    if (colorAskedIn(session, roomId)) return;
    markColorAsked(session, roomId);
    const color = rememberedColorRequest(view, readRememberedColor(browserNickStorage()));
    if (color !== null) void act("color", { color });
  }, [isPreview, view, roomId, act]);
  // The game's question list carries the entry's position, the handle that never changes, and the host's text.
  const questionActions = useMemo<QuestionListActions>(
    () => ({
      onOpen: () => act("question-list", {}),
      onDraw: () => act("question-draw", {}),
      onRemove: (position) => act("question-remove", { position }),
      onEdit: (position, text) => act("question-edit", { position, text }),
      onAdd: (text) => act("question-add", { text }),
    }),
    [act],
  );

  let content;
  if (view.status === "closed") {
    content = <EveningEnd view={view} idPrefix={idPrefix} titleAs={titleAs} />;
  } else if (view.round === null) {
    content = (
      <RoomLobby
        view={view}
        idPrefix={idPrefix}
        titleAs={titleAs}
        refreshFailed={refreshFailed}
        onStart={start}
        questionActions={questionActions}
        onCohost={setCohost}
        onRemove={remove}
        onOpenRemoval={openRemoval}
        onColor={setColor}
        refreshes={refreshes}
        preview={preview}
      />
    );
  } else if (view.round.phase === "skipped") {
    content = (
      <RoundSkipped
        // Each round starts with fresh buttons.
        key={view.round.number}
        view={view}
        round={view.round}
        idPrefix={idPrefix}
        titleAs={titleAs}
        refreshFailed={refreshFailed}
        onNext={next}
        onMore={more}
        onEnd={end}
        onOpenRemoval={openRemoval}
        refreshes={refreshes}
        hostPreview={preview?.host}
        removalPreview={preview && { open: preview.removalPicker, entry: preview.removalEntry }}
      />
    );
  } else if (view.round.phase === "voting") {
    content = (
      <RoundVoting
        // A new round starts with a fresh choice.
        key={view.round.number}
        roomId={roomId}
        view={view}
        round={view.round}
        idPrefix={idPrefix}
        titleAs={titleAs}
        refreshFailed={refreshFailed}
        onVote={vote}
        onReveal={reveal}
        onSkip={skip}
        onEnd={end}
        onCohost={setCohost}
        onRemove={remove}
        onOpenRemoval={openRemoval}
        onColor={setColor}
        refreshes={refreshes}
        layout={voteLayout}
        onLayout={chooseVoteLayout}
        preview={preview}
        hostPreview={preview?.host}
      />
    );
  } else {
    content = (
      <RoundReveal
        key={view.round.number}
        view={view}
        round={view.round}
        idPrefix={idPrefix}
        titleAs={titleAs}
        refreshFailed={refreshFailed}
        animate={motionRound === view.round.number}
        chosenView={resultView}
        onChooseView={setResultView}
        onNext={next}
        onMore={more}
        onEnd={end}
        onReact={react}
        onOpenRemoval={openRemoval}
        refreshes={refreshes}
        hostPreview={preview?.host}
        reactionPreview={preview?.reaction}
        removalPreview={preview && { open: preview.removalPicker, entry: preview.removalEntry }}
      />
    );
  }

  // The state's column in the page's frame (src/components/room/room-frame.ts), so the banner, the notice of the role, a
  // leader's list of requests, the note after a skip, the chat (from lg to xl) and the emotes' bar are as wide as the
  // view under them.
  return (
    <div className={cn("flex flex-col gap-6", roomColumn(view), inFrame && "relative")}>
      <p aria-live="polite" className="sr-only">
        {announced}
      </p>
      <p aria-live="polite" className="sr-only">
        {removedNotice}
      </p>
      {/* On the page from the start, so a screen reader hears the role's change (a live region added together with its
          text is often not read). */}
      <p aria-live="polite" className="sr-only">
        {roleNotice && roleAnnounced}
      </p>
      {/* On the page from the start too: a vote to remove a player opened or ended (S-31). */}
      <p aria-live="polite" className="sr-only">
        {removalSpoken}
      </p>
      {view.status !== "closed" && <LiveBanner broken={liveBroken} />}
      {roleNotice && (
        // Not a live region: the one above says it. The same words, for the eye, until the view moves on.
        <Alert role="note">
          {view.leader ? <ShieldCheck /> : <ShieldMinus />}
          <AlertTitle>{roleNotice}</AlertTitle>
        </Alert>
      )}
      {view.status !== "closed" && (
        // Outside contentRef, near the role's notice: "Za" and "Cofnij" keep the view, so they are not a move that
        // takes the focus to the view's title (S-31). The quiet line of an ended vote first, then a running one's bar.
        <RemovalVoteBar
          view={view}
          notice={removalNotice}
          viewKey={key}
          idPrefix={idPrefix}
          onVote={voteRemoval}
          onWithdraw={withdrawRemoval}
          refreshes={refreshes}
          titleRef={removalTitleRef}
          noticeRef={removalNoticeRef}
          focusTitle={focusTitle}
          preview={preview?.removalBar}
        />
      )}
      {view.leader && view.status !== "closed" && (
        // Outside contentRef: answering a request keeps the view, so it is not a move that takes the focus to the view's
        // heading; only an answer that took the pressed button away moves it (focusTitle last). In the lobby too (S-04):
        // there a request is always one to come back, a latecomer asks only once the game is in play.
        <JoinRequests
          requests={view.requests}
          returning={view.returning}
          onAdmit={admit}
          onReject={reject}
          refreshes={refreshes}
          focusTitle={focusTitle}
        />
      )}
      {view.leader && view.status !== "closed" && (
        // Outside contentRef, as the requests: answering a proposal keeps the view, and the focus unless the answer took
        // the pressed button away. The pill's line is the label of the link right below it, so it stands there only when
        // that link has one: on the reveal the link is one low line with no label line, so the pill takes its own line
        // there (Karol's pick of 2026-11-15, reveal-ui), or it would cover "Kopiuj".
        <QuestionProposals
          proposals={view.proposals}
          approvable={view.status === "playing"}
          onLinkLine={view.status === "playing" && view.linkUrl !== null && view.round?.phase !== "revealed"}
          onApprove={approveProposal}
          onReject={rejectProposal}
          refreshes={refreshes}
          idPrefix={idPrefix}
          focusTitle={focusTitle}
          preview={preview?.proposals}
        />
      )}
      {view.leader && view.status === "playing" && view.linkUrl !== null && (
        // A leader's players' link while the game is in play (S-09, decision 5): a latecomer asks through it, and a
        // removal replaces it. Outside contentRef, as the requests. On the reveal in one low line (Karol's pick of
        // 2026-11-15, reveal-ui): the same element as in the voting, with no key, so the focus on "Kopiuj", "Skopiowano"
        // and the grey line go along to the reveal.
        <PlayerLink
          linkUrl={view.linkUrl}
          idPrefix={idPrefix}
          preview={preview?.link}
          compact={view.round?.phase === "revealed"}
        />
      )}
      {skipNotice(view) && (
        // Not a live region: the announcement above already says the skip with the new question.
        <Alert role="note">
          <SkipForward />
          <AlertTitle>{t.room.screen.skipped.title}</AlertTitle>
          <AlertDescription>{t.room.screen.skipped.text}</AlertDescription>
        </Alert>
      )}
      {preview?.crash && <PreviewCrash />}
      <div ref={contentRef} className="contents">
        {content}
      </div>
      {view.status !== "closed" && (
        // Outside contentRef, or a new round would take the typed text with its view. Right before the chat and the
        // emotes' bar, which stays last: below lg its slot keeps the page's end clear of the bar fixed to the window.
        <ProposalForm
          own={view.own_proposals}
          idPrefix={idPrefix}
          lobby={view.status === "lobby"}
          hostInLobby={view.status === "lobby" && view.role === "host"}
          onPropose={propose}
          preview={preview?.proposalForm}
        />
      )}
      {/* In every status, the end of the evening too. Outside contentRef, as the proposal's form: its heading "Czat" is
          never the view's title that a leader's move takes the focus to, and a new round leaves the typed text alone. */}
      <RoomChat
        messages={chat}
        players={view.players}
        idPrefix={idPrefix}
        inFrame={inFrame}
        gifSearchKey={gifSearchKey}
        onSend={sendChat}
        preview={preview?.chat}
      />
      {/* Outside contentRef, with no heading: an emote is not a move that takes the focus to the view's heading. */}
      <EmoteBar roomId={roomId} idPrefix={idPrefix} inFrame={inFrame} preview={preview?.emotes} />
      <EmoteBubbles shown={emotes} players={view.players} inFrame={inFrame} still={isPreview} />
    </div>
  );
}

// The island's root: the dictionary of the page's language (lang, from Astro.locals.lang), or of the one the player
// switched to on this page (useScreenLang), for the whole screen, the error boundary's message included.
export default function RoomScreen({ lang, ...props }: Props & { lang: UiLang }) {
  return (
    <I18nProvider lang={useScreenLang(lang)}>
      <RoomErrorBoundary roomId={props.roomId} titleAs={props.preview ? "h2" : "h1"} isPreview={Boolean(props.preview)}>
        <RoomContent {...props} />
      </RoomErrorBoundary>
    </I18nProvider>
  );
}
