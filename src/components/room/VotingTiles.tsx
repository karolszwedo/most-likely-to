import type { InputHTMLAttributes } from "react";
import { Check } from "lucide-react";
import { SLICE_DOTS } from "@/components/room/chart-colors";
import { CohostButton, type RoleSwitchPreview } from "@/components/room/CohostButton";
import { ColorDotButton, ColorPalette, type ColorPicker } from "@/components/room/PlayerColorPicker";
import { mayOpenRemoval, RemovalVoteButton, type RemovalEntryPreview } from "@/components/room/RemovalVoteButton";
import { mayRemove, RemovePlayerButton, type RemovalPreview } from "@/components/room/RemovePlayerButton";
import type { ActionOutcome } from "@/components/room/room-actions";
import {
  CHOICE_GRID_TILE,
  TICK_BOX,
  TICK_MARK,
  TICK_RADIO,
  TILE,
  TILE_GRID,
  TILE_STRETCH,
  TILE_STRETCH_BY_CONTENT,
  VOTED_TILE,
} from "@/components/room/surfaces";
import { useT } from "@/lib/i18n/react";
import type { LobbyPlayer, RoomView } from "@/lib/rooms/shared";
import { cn } from "@/lib/utils";

// The look "Kafelki" of the voting's two lists (voting-two-columns; Karol's picks of 2026-12-01: the roles' caption M1
// and the leader's buttons A of gallery 1, set 2, P1 and D1 of the blue gallery), the default of the toggle "Kafelki |
// Lista" (src/lib/vote-layout.ts): the vote's options and the list "Gracze" while a question is voting, as tiles in two
// columns (TILE_GRID), so eight players take four rows and "Zagłosuj" stays near on a phone. Who has voted shows as
// the tile's blue fill (VOTED_TILE), the words "zagłosował(a)" only for a screen reader; the own choice as a ✓ in the
// radio's place and a light Blurple line round the tile (TICK_RADIO, CHOICE_GRID_TILE); "Gracze" marks no vote, the
// own one stands in "Twój głos: …" above it. The roles ("host · ty") are a quiet line under the nick instead of
// badges. RoundVoting chooses between these and its own rows ("Lista", one row per player as before).

// The radio button's value for an abstention, in both looks of the form; a player's radio carries the player's place in
// the list, so no nick can clash with it. The choice itself is kept as the nick.
export const ABSTAIN = "abstain";

// The layout inside an option's tile: the whole tile is its label, so a tap anywhere picks it; the radio and the nick
// with its roles under it. Exported for the states' matrix (/dev/ui-kitchen-sink).
export const CHOICE_LABEL_TILE = "flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2.5 py-3";
// The layout of a tile of "Gracze": the dot and the nick with its roles on the first line, a leader's buttons on a
// second one, the own colour's palette under them. Centred in its height, as the tiles of one grid row are equally
// high.
const PLAYER_TILE = "flex min-h-12 flex-col justify-center gap-2 px-2.5 py-1.5";
// A leader's buttons under the nick, level with it: past the 10 px dot (size-2.5) and the line's gap (gap-2). The own
// tile, whose dot is wider, never has them.
const LEADER_LINE = "flex flex-wrap items-center gap-1.5 pl-4.5";

// The roles under a nick in one line ("host · ty"), or "" with none.
function roleLine(words: readonly (string | false)[]): string {
  return words.filter((word): word is string => word !== false).join(" · ");
}

// The words a screen reader hears on the tile of a player who has voted, whose eyes see only the tile's fill
// (VOTED_TILE). id: the radio's description in the form.
function VotedWords({ id }: { id?: string }) {
  const t = useT();
  return (
    <span id={id} className="sr-only">
      {t.round.badges.voted}
    </span>
  );
}

// An option's radio: a real one, drawn as a ring and, chosen, as a ✓ on a light Blurple circle (TICK_RADIO).
function TickRadio(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  return (
    <span className={TICK_BOX}>
      <input type="radio" {...props} className={TICK_RADIO} />
      <Check aria-hidden="true" strokeWidth={3.5} className={TICK_MARK} />
    </span>
  );
}

// The nick and, under it, its roles in a quiet line.
function NickWithRoles({
  nick,
  roles,
  nickId,
  rolesId,
}: {
  nick: string;
  roles: string;
  nickId?: string;
  rolesId?: string;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span id={nickId} className="wrap-anywhere">
        {nick}
      </span>
      {roles !== "" && (
        <span id={rolesId} className="text-muted-foreground text-xs">
          {roles}
        </span>
      )}
    </span>
  );
}

interface ChoiceTilesProps {
  // The round's eligible players, in seat order.
  candidates: readonly LobbyPlayer[];
  me: string;
  voted: ReadonlySet<string>;
  idPrefix: string;
  // undefined: nothing chosen yet; null: "Wstrzymuję się".
  choice: string | null | undefined;
  onChoose: (next: string | null) => void;
  // The id of the line "Wybierz osobę albo „Wstrzymuję się”" while it stands under the list.
  errorId: string | null;
}

// The vote's options as tiles: a tile per player in two columns, "Wstrzymuję się" across both under them. Each radio
// is named by the nick alone (aria-labelledby, as the E2E specs find it), even though its label is the whole tile; the
// roles and the hidden "zagłosował(a)" are its description, as the badges of a row are (RoundVoting). No colour dots,
// as in the rows.
export function VoteChoiceTiles({ candidates, me, voted, idPrefix, choice, onChoose, errorId }: ChoiceTilesProps) {
  const t = useT();
  return (
    <ul className={TILE_GRID} data-layout="tiles">
      {candidates.map((player, index) => {
        const id = `${idPrefix}vote-${index}`;
        const nickId = `${id}-nick`;
        const rolesId = `${id}-roles`;
        const votedId = `${id}-voted`;
        const hasVoted = voted.has(player.nick);
        const roles = roleLine([
          player.host && t.round.badges.host,
          player.cohost && t.room.cohost.badge,
          player.nick === me && t.round.badges.me,
        ]);
        const describedBy = [roles !== "" && rolesId, hasVoted && votedId, errorId ?? false].filter(
          (part): part is string => part !== false,
        );
        return (
          <li key={player.nick} className={cn(CHOICE_GRID_TILE, "flex", hasVoted && VOTED_TILE)}>
            <label htmlFor={id} className={CHOICE_LABEL_TILE}>
              <TickRadio
                id={id}
                name={`${idPrefix}vote`}
                value={index}
                checked={choice === player.nick}
                onChange={() => {
                  onChoose(player.nick);
                }}
                aria-labelledby={nickId}
                aria-describedby={describedBy.length > 0 ? describedBy.join(" ") : undefined}
                aria-invalid={errorId !== null || undefined}
              />
              <NickWithRoles nick={player.nick} roles={roles} nickId={nickId} rolesId={rolesId} />
              {hasVoted && <VotedWords id={votedId} />}
            </label>
          </li>
        );
      })}
      <li className={cn(CHOICE_GRID_TILE, "flex", TILE_STRETCH)}>
        <label htmlFor={`${idPrefix}vote-abstain`} className={CHOICE_LABEL_TILE}>
          <TickRadio
            id={`${idPrefix}vote-abstain`}
            name={`${idPrefix}vote`}
            value={ABSTAIN}
            checked={choice === null}
            onChange={() => {
              onChoose(null);
            }}
            aria-describedby={errorId ?? undefined}
            aria-invalid={errorId !== null || undefined}
          />
          <span className="min-w-0 flex-1">{t.round.voting.abstain}</span>
        </label>
      </li>
    </ul>
  );
}

interface PlayerTilesProps {
  view: RoomView;
  // The round's eligible players: a latecomer let in during this question is not one.
  eligible: ReadonlySet<string>;
  voted: ReadonlySet<string>;
  colors: ReadonlyMap<string, number>;
  picker: ColorPicker;
  // The hint under the list, which says what the co-host role gives.
  cohostHintId: string;
  onCohost: (nick: string, cohost: boolean) => Promise<ActionOutcome>;
  onRemove: (nick: string) => Promise<ActionOutcome>;
  // A guest with no role opens a vote to remove a player (RemovalVoteButton, S-31).
  onOpenRemoval: (nick: string) => Promise<ActionOutcome>;
  refreshes: number;
  roleSwitch?: RoleSwitchPreview;
  removal?: RemovalPreview;
  removalEntry?: RemovalEntryPreview;
}

// "Gracze" as tiles, after the own vote and for a latecomer: every player with the dot of their stored colour (the own
// dot is the button that changes it, S-18), the ✓ of who has voted (never on a latecomer let in during this question),
// the roles under the nick ("współhost" only where the host's switch does not stand for it, "od następnego pytania" for
// that latecomer), and a leader's buttons on a second line (Karol's pick A): the host's co-host switch and "✕", whose
// name says "Usuń: <nick>"; on the same line a guest with no role has the entry to a vote to remove the tile's player
// (S-31, RemovalVoteButton). A tile takes both columns while it holds the own palette (TILE_STRETCH), the question
// whether to remove its player or to open a vote over them, or a refusal (TILE_STRETCH_BY_CONTENT); the tiles after it
// move down a row.
export function PlayerTiles({
  view,
  eligible,
  voted,
  colors,
  picker,
  cohostHintId,
  onCohost,
  onRemove,
  onOpenRemoval,
  refreshes,
  roleSwitch,
  removal,
  removalEntry,
}: PlayerTilesProps) {
  const t = useT();
  const isHost = view.role === "host";
  return (
    <ul className={TILE_GRID} data-layout="tiles">
      {view.players.map((player) => {
        const mayVote = eligible.has(player.nick);
        const color = colors.get(player.nick);
        const isMe = player.nick === view.me;
        // The host's switch on every guest's tile, never on the host's own; the host sees this list only after their own
        // vote.
        const switchShown = isHost && !player.host;
        const removable = mayRemove(view, player);
        const votable = mayOpenRemoval(view, player);
        const hasVoted = mayVote && voted.has(player.nick);
        const roles = roleLine([
          player.host && t.round.badges.host,
          // In the host's view the switch stands in its place; pressed, it says the same.
          player.cohost && !switchShown && t.room.cohost.badge,
          isMe && t.round.badges.me,
          !mayVote && t.round.voting.fromNextQuestion,
        ]);
        return (
          <li
            key={player.nick}
            className={cn(
              TILE,
              TILE_STRETCH_BY_CONTENT,
              PLAYER_TILE,
              hasVoted && VOTED_TILE,
              isMe && picker.open && TILE_STRETCH,
            )}
          >
            <div className="flex items-center gap-2">
              {isMe ? (
                <ColorDotButton picker={picker} />
              ) : (
                <span
                  aria-hidden="true"
                  data-color={color}
                  className={cn("size-2.5 shrink-0 rounded-full", color !== undefined && SLICE_DOTS[color])}
                />
              )}
              <NickWithRoles nick={player.nick} roles={roles} />
              {hasVoted && <VotedWords />}
            </div>
            {(switchShown || removable || votable) && (
              <div className={LEADER_LINE}>
                {switchShown && (
                  <CohostButton
                    player={player}
                    hintId={cohostHintId}
                    onCohost={onCohost}
                    refreshes={refreshes}
                    preview={roleSwitch}
                  />
                )}
                {removable && (
                  <RemovePlayerButton
                    player={player}
                    onRemove={onRemove}
                    refreshes={refreshes}
                    iconOnly
                    preview={removal}
                  />
                )}
                {votable && (
                  <RemovalVoteButton
                    nick={player.nick}
                    onOpen={onOpenRemoval}
                    refreshes={refreshes}
                    preview={removalEntry}
                  />
                )}
              </div>
            )}
            {isMe && <ColorPalette picker={picker} />}
          </li>
        );
      })}
    </ul>
  );
}
