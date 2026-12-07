import { useEffect, useRef, useState, type RefObject } from "react";
import { Check, Undo2, UserCheck, UserX, Vote } from "lucide-react";
import { ServerError } from "@/components/auth/ServerError";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { focusTarget, focusWasLost } from "@/components/room/focus";
import { REMOVAL_BUSY } from "@/components/room/RemovalVoteButton";
import type { ActionOutcome } from "@/components/room/room-actions";
import {
  SURFACE,
  TILE,
  VOTE_CIRCLE,
  VOTE_CIRCLE_FOR,
  VOTE_CIRCLE_TICK,
  VOTE_CIRCLES,
} from "@/components/room/surfaces";
import { useLang, useT, useTextState } from "@/lib/i18n/react";
import { removalEndSentence } from "@/lib/rooms/announce";
import type { RemovalEnd } from "@/lib/rooms/removal-notice";
import type { RoomView } from "@/lib/rooms/shared";
import { cn } from "@/lib/utils";

// The dev previews only: the bar's button on its way, or refused.
export interface RemovalBarPreview {
  sending?: boolean;
  error?: string | null;
}

interface Props {
  view: RoomView;
  // How the vote before ended, when this screen saw it end in the view it shows now (removal-notice.ts; RoomScreen
  // keeps it keyed by the view, as the notice of the co-host role), or null.
  notice: RemovalEnd | null;
  // The view now (announcementKey): a refusal stands until the view moves on.
  viewKey: string;
  // Unique ids when /dev/room-states renders several screens on one page; "" on the real page.
  idPrefix: string;
  // "Za": POST …/removal-vote; "Cofnij": POST …/removal-withdraw (src/components/room/RoomScreen.tsx).
  onVote: (nick: string) => Promise<ActionOutcome>;
  onWithdraw: (nick: string) => Promise<ActionOutcome>;
  // How many refreshed states the screen has had (useRoomState), changed or not.
  refreshes: number;
  // The bar's title and the notice, where RoomScreen takes the focus after the player opened a vote, and where this
  // bar takes it once the player's own "Za" or "Cofnij" ended the vote.
  titleRef: RefObject<HTMLParagraphElement | null>;
  noticeRef: RefObject<HTMLParagraphElement | null>;
  // The view's title, when there is nothing nearer left (focus.ts).
  focusTitle: () => void;
  preview?: RemovalBarPreview;
}

// The room's vote to remove a player above the view (removal-vote, S-31), for every player in every status of the
// room but a closed one (RoomScreen), outside the view: a move here never takes the focus to the view's title.
// - The bar while a vote runs (Karol's own variant K1 of 2026-12-07, a card as C1): "Trwa głosowanie nad usunięciem:
//   <nick>" and under it one circle per "Za" needed, a ✓ for each one given, filled from the left with no nick and no
//   player's own place (the hard rule of anonymity), next to them "2/3" for the eye and "Za: 2 z 3 potrzebnych" for a
//   screen reader (decision 9). On the right the blue "Za" or, once the player's own "Za" is in (me_for), "Cofnij" with
//   the quiet line under the title (decision 7): the same button, so a press that swaps them keeps the focus on it.
//   The target sees the same card with "Trwa głosowanie nad twoim usunięciem" and no button (decision 3, pick D1).
// - The quiet line in the bar's place once the vote ended (pick E2, decision 13): "<nick> nie jest już w pokoju." or
//   "…: <nick> zostaje.", until a leader's next move that changes the view; next to a new bar when one vote ended and
//   another opened in one refresh.
// - A refusal of the bar's press under the bar, or alone when the bar went away meanwhile (pick F3).
// Accepted, the button waits until a refreshed state comes (the spinner), so it never flips back for a moment (S-09
// F1, refreshes). When the player's own press ended the vote, the bar goes away with the focused button: the focus goes
// to the notice in its place, else the view's title (focus.ts), only when it was lost with it.
export function RemovalVoteBar({
  view,
  notice,
  viewKey,
  idPrefix,
  onVote,
  onWithdraw,
  refreshes,
  titleRef,
  noticeRef,
  focusTitle,
  preview,
}: Props) {
  const t = useT();
  const lang = useLang();
  const texts = t.room.removalVote;
  const vote = view.removal.vote;
  const [busy, setBusy] = useState(preview?.sending ?? false);
  // The count of refreshed states when the press was accepted; null while no accepted press waits.
  const [acceptedAt, setAcceptedAt] = useState<number | null>(null);
  const [error, setError] = useTextState(preview?.error ?? null);
  // The view the refusal came in.
  const [errorKey, setErrorKey] = useState(viewKey);
  const refreshesRef = useRef(refreshes);
  const viewKeyRef = useRef(viewKey);
  useEffect(() => {
    refreshesRef.current = refreshes;
    viewKeyRef.current = viewKey;
  }, [refreshes, viewKey]);
  // The player's own press from the moment it is sent until its answer has been seen in a refreshed state.
  const ownMove = useRef<{ nick: string } | null>(null);
  // Adjusting state while rendering (react.dev, "You Might Not Need an Effect").
  if (busy && acceptedAt !== null && refreshes > acceptedAt) {
    setBusy(false);
    setAcceptedAt(null);
  }
  // After every render: the press seen with the vote still on (its button swapped "Za" and "Cofnij", the focus stays),
  // or the vote gone with the focused button.
  useEffect(() => {
    const move = ownMove.current;
    if (move === null) return;
    if (vote?.nick === move.nick) {
      if (!busy) ownMove.current = null;
      return;
    }
    ownMove.current = null;
    if (!focusWasLost()) return;
    if (focusTarget(noticeRef.current)) return;
    focusTitle();
  });

  async function press(nick: string, mine: boolean) {
    if (busy) return;
    setError(null);
    setBusy(true);
    const move = { nick };
    ownMove.current = move;
    const outcome = await (mine ? onWithdraw(nick) : onVote(nick));
    if (outcome.ok) {
      setAcceptedAt(refreshesRef.current);
      return;
    }
    if (ownMove.current === move) ownMove.current = null;
    setBusy(false);
    setError(outcome.message);
    setErrorKey(viewKeyRef.current);
  }

  const shownError = error !== null && errorKey === viewKey ? error : null;
  const refusal = shownError && (
    <div className="basis-full">
      <ServerError message={shownError} />
    </div>
  );

  let bar: React.ReactNode = null;
  if (vote !== null) {
    const isTarget = vote.nick === view.me;
    const ticks = Math.min(vote.votes_for, vote.needed);
    const titleId = `${idPrefix}removal-vote-title`;
    let label: React.ReactNode;
    if (busy) {
      label = (
        <>
          <Spinner aria-hidden="true" />
          {vote.me_for ? texts.undoSending : texts.forSending}
        </>
      );
    } else if (vote.me_for) {
      label = (
        <>
          <Undo2 />
          {texts.undo}
        </>
      );
    } else {
      label = (
        <>
          <UserX />
          {texts.for}
        </>
      );
    }
    bar = (
      <section
        aria-labelledby={titleId}
        className={cn(SURFACE, "flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3")}
      >
        <Vote aria-hidden="true" className="text-muted-foreground size-5 shrink-0 self-start" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p ref={titleRef} id={titleId} className="font-medium wrap-anywhere">
            {isTarget ? texts.targetTitle : texts.title(vote.nick)}
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <span aria-hidden="true" className={VOTE_CIRCLES}>
              {Array.from({ length: vote.needed }, (_, place) => (
                <span key={place} className={cn(VOTE_CIRCLE, place < ticks && VOTE_CIRCLE_FOR)}>
                  {place < ticks && <Check strokeWidth={3} className={VOTE_CIRCLE_TICK} />}
                </span>
              ))}
            </span>
            <span aria-hidden="true" className="text-muted-foreground text-sm tabular-nums">
              {texts.ratio(vote.votes_for, vote.needed)}
            </span>
            <span className="sr-only">{texts.count(vote.votes_for, vote.needed)}</span>
          </div>
          {!isTarget && vote.me_for && <p className="text-muted-foreground text-sm">{texts.mine}</p>}
        </div>
        {!isTarget && (
          // Always the same element, "Za" or "Cofnij", so a press that swaps them keeps the focus on it.
          <Button
            type="button"
            size="sm"
            variant={vote.me_for ? "outline" : "default"}
            aria-label={busy || vote.me_for ? undefined : texts.forLabel(vote.nick)}
            aria-disabled={busy || undefined}
            className={REMOVAL_BUSY}
            onClick={() => void press(vote.nick, vote.me_for)}
          >
            {label}
          </Button>
        )}
        {refusal}
      </section>
    );
  }

  return (
    <>
      {notice && (
        // Not a live region: RoomScreen's says it, once. The same words for the eye, until the view moves on.
        <p
          ref={noticeRef}
          hidden
          role="note"
          className={cn(TILE, "text-muted-foreground flex min-h-11 items-center gap-2 px-3 py-1.5 text-sm")}
        >
          {notice.kind === "gone" ? (
            <UserX aria-hidden="true" className="size-4 shrink-0" />
          ) : (
            <UserCheck aria-hidden="true" className="size-4 shrink-0" />
          )}
          {removalEndSentence(notice, view.me, lang)}
        </p>
      )}
      {bar}
      {vote === null && refusal}
    </>
  );
}
