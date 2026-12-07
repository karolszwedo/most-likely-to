import type { Messages } from "@/lib/i18n";
import { logEvent } from "@/lib/log";
import { roomErrorMessage } from "@/lib/rooms/errors";

// The game's actions from the room screen (src/pages/api/rooms/[id]/start.ts, vote.ts, reveal.ts, react.ts, next.ts,
// more.ts, skip.ts, end.ts, admit.ts, reject.ts, cohost.ts, color.ts, remove.ts, question-list.ts, question-draw.ts,
// question-remove.ts, question-edit.ts, question-add.ts, propose.ts, proposal-approve.ts, proposal-reject.ts,
// removal-vote.ts, removal-withdraw.ts): JSON
// from the app's own page (the routes check Content-Type and Origin), answered {ok: true} or {error: code}. A vote,
// "Odsłoń wynik", a thumb on the reveal (react, {reaction}), "Następne pytanie", "Jeszcze 5 pytań" (more, game-length)
// and "Pomiń pytanie" carry the number of the question on the screen ({round}), so none of them lands in a question the
// player has not seen. A leader's (the host's or a co-host's) "Wpuść" (admit) and
// "Odrzuć" (reject) carry the latecomer's nick from the list of requests ({nick}). The host's switch of the co-host
// role (cohost) carries the guest's nick and the role asked for ({nick, cohost}). A leader's "Usuń" of a player
// (remove, S-09) carries the guest's nick from the list of players ({nick}); like the switch, a move on the list of
// players. So do a player's "Za" in a vote to remove a player (removal-vote, S-31) and its "Cofnij" (removal-withdraw),
// with the target's nick ({nick}), only in the body: never in the URL, a log line or storage on the device. A player's
// pick of their own colour (color, S-18) carries the colour's number ({color}). The host's moves on the game's question
// list in the lobby:
// "Przejrzyj pytania" (question-list) and "Dolosuj pytanie" (question-draw) with {}, "Usuń" (question-remove) with the
// entry's {position}, "Popraw" (question-edit) with {position, text} and "Dodaj własne" (question-add) with {text}. A
// player's proposal of a question (propose, S-10) carries the text as typed ({text}), and a leader's "Zatwierdź"
// (proposal-approve) and "Odrzuć" (proposal-reject) the proposal's number from their list ({number}). A
// vote's target and a thumb go only in the body: never in the URL, a log line or storage on the device, except the
// voter's own tab's entry until the round stops voting (AGENTS.md, Hard Rules; S-04, src/lib/rooms/my-vote.ts), which
// RoundVoting writes, not this module. Browser lines go through src/lib/log.ts too, so the target cannot slip into
// one, nor can a question's text. A player's emote to the whole room, from every screen of the room (emote,
// src/pages/api/rooms/[id]/emote.ts), carries only the emote's id ({emote}, src/lib/rooms/emotes.ts). A player's
// message on the room's chat (chat, src/pages/api/rooms/[id]/chat.ts) carries the text as typed ({text},
// src/lib/rooms/chat.ts) or a gif from KLIPY's search with its description ({gif, title}, room-chat-gifs): only in the
// body, never in the URL, a log line or storage on the device, a gif's address neither. The host's "Usuń" of an ended
// game on its list of own games (delete, S-13, src/pages/api/rooms/[id]/delete.ts) goes with {}: not a move in a room,
// but the same kind of JSON action on the room's id.

export type RoomAction =
  | "start"
  | "vote"
  | "reveal"
  | "react"
  | "next"
  | "more"
  | "skip"
  | "end"
  | "admit"
  | "reject"
  | "cohost"
  | "color"
  | "remove"
  | "removal-vote"
  | "removal-withdraw"
  | "question-list"
  | "question-draw"
  | "question-remove"
  | "question-edit"
  | "question-add"
  | "propose"
  | "proposal-approve"
  | "proposal-reject"
  | "emote"
  | "chat"
  | "delete";

// The screen shows a refusal by its code's text (src/lib/rooms/errors.ts) in the screen's language, never text from
// the answer; the code comes along for a screen that tells one refusal from another (HostActions: questions_ran_out).
export type ActionOutcome = { ok: true } | { ok: false; code: string; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "unknown";
}

// A code no map knows ("unexpected") gives the generic text.
function refused(code: string, t: Messages): ActionOutcome {
  return { ok: false, code, message: roomErrorMessage(code, t) ?? "" };
}

// t: the island's dictionary (useT), for the refusal's text.
export async function sendRoomAction(
  roomId: string,
  action: RoomAction,
  body: unknown,
  t: Messages,
): Promise<ActionOutcome> {
  let res: Response;
  try {
    res = await fetch(`/api/rooms/${roomId}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch (error) {
    logEvent("warn", { op: action, roomId, step: "fetch", errName: errorName(error) });
    return refused("unexpected", t);
  }

  let answer: unknown;
  try {
    answer = await res.json();
  } catch (error) {
    logEvent("warn", { op: action, roomId, step: "answer", status: res.status, errName: errorName(error) });
    return refused(res.status >= 500 ? "service_unavailable" : "unexpected", t);
  }
  if (res.ok && isRecord(answer) && answer.ok === true) return { ok: true };
  if (isRecord(answer) && typeof answer.error === "string") return refused(answer.error, t);
  logEvent("warn", { op: action, roomId, step: "answer", status: res.status, field: "error" });
  return refused("unexpected", t);
}
