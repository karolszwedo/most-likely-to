import { useEffect, useRef, useState } from "react";
import { UserX } from "lucide-react";
import { ServerError } from "@/components/auth/ServerError";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { ActionOutcome } from "@/components/room/room-actions";
import { useSpoken, useT, useTextState } from "@/lib/i18n/react";
import type { LobbyPlayer, RoomView } from "@/lib/rooms/shared";
import { cn } from "@/lib/utils";

// The dev previews only (/dev/room-states, /dev/room-window): one entry asking, on its way or refused.
export interface RemovalEntryPreview {
  nick: string;
  confirming?: boolean;
  sending?: boolean;
  error?: string | null;
}

// The entries of the views' lists and of the card of players (/dev/room-states, /dev/room-window only): one entry
// asking, on its way or refused, and the card unfolded where the view has no list (RemovalVotePicker).
export interface RemovalEntriesPreview {
  removalEntry?: RemovalEntryPreview;
  removalPicker?: boolean;
}

// Whether this screen opens votes to remove a player at all: only a guest with no role does on screen (decision 14 of
// context/changes/removal-vote/change.md; the host and a co-host keep S-09's "Usuń", and give "Za" on the bar), and
// not once the room is closed. Its rows on the list "Gracze" then hold the entry at their end, as a leader's hold
// "Usuń" (COHOST_ROW).
export function opensRemoval(view: RoomView): boolean {
  return view.status !== "closed" && view.role === "guest" && !view.leader;
}

// Over whom this screen offers to open a vote to remove a player (removal-vote, S-31): over any guest of the room but
// the player themselves, a co-host too (decision 1), never the host, and not over the current vote's target, whose bar
// is already there. A player on a pause, or one while a vote over someone else runs, keeps an ordinary entry (Karol's
// pick F3): the database refuses the tap (removal_paused, removal_busy) and the refusal shows under the row. The
// database decides all of it again (vote_to_remove).
export function mayOpenRemoval(view: RoomView, player: LobbyPlayer): boolean {
  if (!opensRemoval(view) || player.host || player.nick === view.me) return false;
  return player.nick !== view.removal.vote?.nick;
}

// The entry at rest (Karol's pick A2): the icon alone in a circle of the row's height, quiet as the "✕" of a leader in
// the voting's tiles (RemovePlayerButton). Exported for the states' matrix (/dev/ui-kitchen-sink).
export const REMOVAL_ENTRY_SHAPE = "size-7 px-0 has-[>svg]:px-0";
// Asking, the question may wrap with a long nick: rounded-lg instead of the pill keeps a rounded box on two lines, as
// RemovePlayerButton asks. max-w-full: the button is shrink-0, so without it a question longer than the row overflows
// the row instead of wrapping. Exported for the states' matrix too.
export const REMOVAL_ENTRY_ASKING = "h-auto min-h-8 max-w-full rounded-lg py-1.5 whitespace-normal";
// While the press is on its way the button waits, still focusable (aria-disabled, not disabled), as CohostButton's.
export const REMOVAL_BUSY = "aria-disabled:cursor-default aria-disabled:opacity-50";

interface Props {
  // The player the vote would be over.
  nick: string;
  // Opens the vote, which counts as the player's own "Za": POST …/removal-vote (src/components/room/RoomScreen.tsx).
  onOpen: (nick: string) => Promise<ActionOutcome>;
  // How many refreshed states the screen has had (useRoomState), changed or not.
  refreshes: number;
  preview?: RemovalEntryPreview;
}

// The entry that opens a vote to remove a player, next to a nick on the list "Gracze" (the lobby's rows, the voting's
// tiles or rows after the own vote) and in the card of players where the view has no list (RemovalVotePicker). A
// first press asks "Otworzyć głosowanie nad usunięciem: <nick>?" in the same button, with "Anuluj" next to it, on a
// line of its own under the row (Karol's pick B1, the pattern of S-09's RemovePlayerButton); the second press sends.
// Accepted, the button waits until a refreshed state comes (the spinner): normally the vote over the nick is there and
// the entry has gone with it (mayOpenRemoval), and RoomScreen takes the focus to the bar. A refusal shows its code's
// text under the row (Karol's pick F3: a player on a pause, another vote running). "Anuluj" takes the focus back to
// the entry.
export function RemovalVoteButton({ nick, onOpen, refreshes, preview }: Props) {
  const t = useT();
  const texts = t.room.removalVote;
  const own = preview?.nick === nick ? preview : undefined;
  const [confirming, setConfirming] = useState(own?.confirming ?? false);
  const [busy, setBusy] = useState(own?.sending ?? false);
  const [error, setError] = useTextState(own?.error ?? null);
  // The count of refreshed states when the press was accepted; null while no accepted press waits.
  const [acceptedAt, setAcceptedAt] = useState<number | null>(null);
  const refreshesRef = useRef(refreshes);
  useEffect(() => {
    refreshesRef.current = refreshes;
  }, [refreshes]);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Adjusting state while rendering (react.dev, "You Might Not Need an Effect"): a state refreshed after the accepted
  // press still offers the entry (the vote ended at once, or this screen missed it), so the button is free again.
  if (busy && acceptedAt !== null && refreshes > acceptedAt) {
    setBusy(false);
    setConfirming(false);
    setAcceptedAt(null);
  }
  const asking = confirming || busy;
  // The question stands while the player decides, so the switch of the language must not read it out again.
  const spoken = useSpoken(confirming && !busy ? texts.confirm(nick) : "");

  async function press() {
    if (busy) return;
    if (!confirming) {
      setError(null);
      setConfirming(true);
      return;
    }
    setBusy(true);
    const outcome = await onOpen(nick);
    if (outcome.ok) {
      setAcceptedAt(refreshesRef.current);
      return;
    }
    setBusy(false);
    setConfirming(false);
    setError(outcome.message);
  }

  function cancel() {
    setConfirming(false);
    buttonRef.current?.focus();
  }

  let label: React.ReactNode = <UserX className="size-3.5" />;
  if (busy) {
    label = (
      <>
        <Spinner aria-hidden="true" className="size-3.5" />
        {texts.opening}
      </>
    );
  } else if (confirming) {
    label = texts.confirm(nick);
  }

  return (
    <>
      {/* Asking, the icon's place in the row stays taken by an empty one of its size, so nothing slides under the
          pointer for the second click of a double click (review of S-09, F1). */}
      {asking && (
        <span
          aria-hidden="true"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), `invisible ${REMOVAL_ENTRY_SHAPE}`)}
        >
          <UserX className="size-3.5" />
        </span>
      )}
      {/* Always the same element, so the focus stays on the button while it turns into the question; asking, the
          wrapper takes a line of its own under the row, and data-asking lets a tile of the voting's two columns take
          both columns meanwhile (TILE_STRETCH_BY_CONTENT, surfaces.ts). */}
      <div
        data-asking={asking || undefined}
        className={asking ? "flex basis-full flex-wrap items-center justify-end gap-2" : "contents"}
      >
        <Button
          ref={buttonRef}
          type="button"
          size="sm"
          variant={asking ? "destructive" : "outline"}
          aria-label={asking ? undefined : texts.entryLabel(nick)}
          aria-disabled={busy || undefined}
          className={cn(REMOVAL_BUSY, asking ? REMOVAL_ENTRY_ASKING : `text-muted-foreground ${REMOVAL_ENTRY_SHAPE}`)}
          onClick={() => void press()}
        >
          {label}
        </Button>
        {confirming && !busy && (
          <Button type="button" size="sm" variant="ghost" onClick={cancel}>
            {texts.cancel}
          </Button>
        )}
      </div>
      {/* A screen reader may not read a focused button again when its name changes; this says the question. */}
      <span aria-live="polite" className="sr-only">
        {spoken}
      </span>
      {error && (
        <div className="basis-full">
          <ServerError message={error} />
        </div>
      )}
    </>
  );
}
