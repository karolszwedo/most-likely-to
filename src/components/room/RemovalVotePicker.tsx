import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SLICE_DOTS } from "@/components/room/chart-colors";
import { mayOpenRemoval, RemovalVoteButton, type RemovalEntryPreview } from "@/components/room/RemovalVoteButton";
import type { ActionOutcome } from "@/components/room/room-actions";
import { SURFACE, TILE_LIST, TILE_ON_CARD } from "@/components/room/surfaces";
import { useT } from "@/lib/i18n/react";
import { playerColors } from "@/lib/rooms/chart";
import type { RoomView } from "@/lib/rooms/shared";
import { cn } from "@/lib/utils";

// The dev previews only: the card unfolded, and one of its entries asking, on its way or refused.
export interface RemovalPickerPreview {
  open?: boolean;
  entry?: RemovalEntryPreview;
}

// A player's row in the card: the dot and the nick, the entry at the row's end; it wraps, so the question and a
// refusal take a line of their own under it.
const PICKER_ROW = "flex min-h-11 flex-wrap items-center gap-3 gap-y-2 px-3 py-1.5";

interface Props {
  view: RoomView;
  // Unique ids when /dev/room-states renders several screens on one page; "" on the real page.
  idPrefix: string;
  // Opens a vote over a player (RemovalVoteButton).
  onOpen: (nick: string) => Promise<ActionOutcome>;
  refreshes: number;
  preview?: RemovalPickerPreview;
}

// The entry to a vote to remove a player where the view has no list "Gracze" (Karol's pick A2 of 2026-12-07): the
// reveal, the skipped last question and the voting before the own vote. At the view's end, for a guest with no role
// only (mayOpenRemoval), "Głosowanie nad usunięciem gracza…" unfolds a card with the players a vote may be over, each
// with the same entry as next to a nick on the list; "Zwiń" folds it. Unfolding takes the focus to "Zwiń", folding
// back to the button that unfolds, so a keyboard keeps its place. Folded or not, it starts anew with every question
// (each view mounts it anew).
export function RemovalVotePicker({ view, idPrefix, onOpen, refreshes, preview }: Props) {
  const t = useT();
  const texts = t.room.removalVote;
  const [open, setOpen] = useState(preview?.open ?? false);
  // Set by the player's own press only, so the focus moves after it and never on a render of someone else's move.
  const moveFocus = useRef(false);
  const unfoldRef = useRef<HTMLButtonElement>(null);
  const foldRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (open ? foldRef : unfoldRef).current?.focus();
  }, [open]);
  const targets = view.players.filter((player) => mayOpenRemoval(view, player));
  if (targets.length === 0) return null;
  const colors = playerColors(view.players);
  const titleId = `${idPrefix}removal-picker-title`;

  function toggle(next: boolean) {
    moveFocus.current = true;
    setOpen(next);
  }

  if (!open) {
    return (
      <div>
        <Button
          ref={unfoldRef}
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={false}
          onClick={() => {
            toggle(true);
          }}
        >
          <Vote />
          {texts.pickerButton}
          <ChevronDown />
        </Button>
      </div>
    );
  }

  return (
    <section aria-labelledby={titleId} className={cn(SURFACE, "flex flex-col gap-3 p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-sm font-medium">
            {texts.pickerTitle}
          </h2>
          <p className="text-muted-foreground text-xs">{texts.pickerHint}</p>
        </div>
        <Button
          ref={foldRef}
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded
          onClick={() => {
            toggle(false);
          }}
        >
          {texts.fold}
          <ChevronUp />
        </Button>
      </div>
      <ul className={TILE_LIST}>
        {targets.map((player) => {
          const color = colors.get(player.nick);
          return (
            <li key={player.nick} className={cn(TILE_ON_CARD, PICKER_ROW)}>
              <span className="mr-auto flex min-w-0 items-center gap-x-2">
                <span
                  aria-hidden="true"
                  data-color={color}
                  className={cn("size-2.5 shrink-0 rounded-full", color !== undefined && SLICE_DOTS[color])}
                />
                <span className="min-w-0 break-words">{player.nick}</span>
              </span>
              <RemovalVoteButton nick={player.nick} onOpen={onOpen} refreshes={refreshes} preview={preview?.entry} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
