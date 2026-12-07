import { contentLang, messages, type UiLang } from "@/lib/i18n";
import type { RemovalEnd } from "@/lib/rooms/removal-notice";
import { questionSentence, type RoomView } from "@/lib/rooms/shared";

// What the room screen tells a screen reader when the game moves on, and when it shows the note after a skip, worked
// out from the room's state alone (context/archive/2026-10-15-full-game-evening/plan.md, Faza 4 #1). No DOM, so the
// unit tests check it; RoomScreen sets its live regions from here. The same words for the host and every guest; a move
// the host or a co-host may make is the leader's ("prowadzący", S-07). The words are the screen's language's
// (src/lib/i18n/pl/announce.ts, lang: the screen's); a base question's sentence is in its text's own language, a
// player's text starts in the screen's (contentLang).

// Changes with the room's status, the round's phase and its number, and with nothing else: a vote changes who has
// voted, never this key, so a vote is not announced as a new question. Nor does the number of the game's questions
// (question_count, game-length): an approved proposal changes it mid-round, and that alone is no news to read out.
export function announcementKey(view: RoomView): string {
  return `${view.status}:${view.round?.phase ?? ""}:${String(view.round?.number ?? "")}`;
}

// The sentence for the state the key points at; "" in the lobby, which the player sees for themselves. Every question
// says its number out of the game's questions ("Pytanie 7 z 15.", as RoundCounter shows it, game-length); the first one
// starts the game first, and the one after a skip says the skip first, so a screen that slept through the skip still
// hears it.
export function announcement(view: RoomView, lang: UiLang): string {
  const t = messages(lang).announce;
  if (view.status === "closed") return t.eveningEnd;
  const { round } = view;
  if (round === null) return "";
  if (round.phase === "skipped") return t.skipped;
  if (round.phase === "revealed") return t.revealed;

  // The question's sentence in the language the view gives with it (src/lib/i18n, contentLang), the rest in the
  // screen's.
  const question = t.question(
    round.number,
    view.question_count,
    questionSentence(round.question, contentLang(round.questionLang, lang)),
  );
  if (round.after_skip) return t.afterSkip(question);
  if (round.number === 1) return t.gameStarted(question);
  return question;
}

// "Prowadzący pominął poprzednie pytanie. Głosy z niego przepadły." above the question, for the whole round that opened
// after a skip. The database says so (after_skip), not the screen's memory: a screen that slept through a reveal would
// take an ordinary "Następne pytanie" for a skip.
export function skipNotice(view: RoomView): boolean {
  return view.status === "playing" && view.round?.phase === "voting" && view.round.after_skip;
}

// What a guest hears and sees when the host gives them the co-host role or takes it back (S-07), between the state the
// screen showed (wasLeader) and the refreshed one: "" when the role stayed, for the host, who always leads, and once
// the room is closed. Apart from announcementKey: the role changes no question, phase or status, and a change of role
// together with a new question is said as both.
export function roleAnnouncement(wasLeader: boolean, view: RoomView, lang: UiLang): string {
  if (view.role === "host" || view.status === "closed" || view.leader === wasLeader) return "";
  const t = messages(lang).announce;
  return view.leader ? t.cohostGiven : t.cohostTaken;
}

// The quiet line in the bar's place once a vote to remove a player ended (removal-vote, Karol's pick E2), the same
// words a screen reader hears: the target is gone, or stays; the target's own screen, which only sees it stay, in the
// second person. me: the nick of the screen's own player.
export function removalEndSentence(end: RemovalEnd, me: string, lang: UiLang): string {
  const t = messages(lang).room.removalVote;
  if (end.kind === "gone") return t.gone(end.nick);
  return end.nick === me ? t.staysMe : t.stays(end.nick);
}

// What a screen reader hears when a vote to remove a player opens or ends between two refreshes (removal-vote, plan
// Faza 3 #3; removal-notice.ts finds both): the end first, then the opening, so an end over X and an opening over Y in
// one refresh are said as both; the target's own screen in the second person; never who opened it or gave "Za". ""
// with neither. A change of the count of "Za" alone is no news: the bar shows it. Apart from announcementKey, as
// roleAnnouncement: a vote changes no question, phase or status, and one that lapses with a leader's move is said
// with the new question.
export function removalAnnouncement(
  news: { end: RemovalEnd | null; opened: string | null },
  me: string,
  lang: UiLang,
): string {
  const t = messages(lang).room.removalVote;
  const sentences: string[] = [];
  if (news.end !== null) sentences.push(removalEndSentence(news.end, me, lang));
  if (news.opened !== null) sentences.push(news.opened === me ? t.openedMe : t.opened(news.opened));
  return sentences.join(" ");
}
