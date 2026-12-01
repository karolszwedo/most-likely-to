// The game's surfaces in one place (game-restyle, Karol's pick D1 "flat with a shadow", 2026-11-19), as reveal-motion.ts
// holds the reveal's motion: a card drawn in a view without the Card component (src/components/ui/card.tsx) looks like
// one, the card's colour and corners with the game's shadow (shadow-card, src/styles/global.css) instead of an outline.
// A view adds its own layout (flex, gap, padding) next to it with cn() or class:list. Whole class names only: Tailwind
// generates just the classes it finds written out.
// The voting's two lists (the vote's options and "Gracze" while a question is voting) stand as tiles in two columns
// (TILE_GRID), and who has voted shows as a green line and a ✓ on the tile (VOTED_TILE, VOTED_MARK) instead of a badge
// with a word: Karol's pick of 2026-12-01 (voting-two-columns, gallery 1: look 1, marks M1, the leader's buttons A),
// after players found the one column too long to scroll on a phone.
export const SURFACE = "bg-card rounded-xl shadow-card";

// The game's lists as tiles (Karol's pick of 2026-11-19, round 3 of the gallery): every row of the lists "Gracze" in the
// lobby and while a game is in play, the vote's options, the game's question list, the proposals of questions, the
// requests to come in and to come back, and the categories of a new game stands as a tile of its own, apart from the
// next one, with no outline and no line between rows. The list stays a <ul> of <li> (the E2E specs find its rows as
// listitems); the row keeps its own layout (padding, height) next to TILE.
export const TILE_LIST = "flex flex-col gap-2";
// Smaller corners than a card's (rounded-sm, SURFACE has rounded-xl), so a tile reads as a row of a list.
export const TILE = "bg-card rounded-sm shadow-card";
// A tile lying on a card (the categories of "Nowa gra" in RoomCard): a shade lighter than the card, as a card-coloured
// tile on a card stands apart by its shadow alone (Karol's pick B, 2026-11-19). foreground and input on muted are pairs
// of scripts/contrast.mjs.
export const TILE_ON_CARD = "bg-muted rounded-sm shadow-card";
// The vote's option (RoundVoting): the tile shows the choice and the keyboard focus of its radio, which has no outline of
// its own. The ring stays in view in the gap between the tiles.
export const CHOICE_TILE = `${TILE} has-[:checked]:bg-accent has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50`;

// The voting's lists in two columns (voting-two-columns), with the gap of TILE_LIST; the list stays a <ul> of <li>. A
// player who picked "Lista" (ViewToggle, src/lib/vote-layout.ts) sees TILE_LIST instead. The tiles of one row are
// equally high (the grid's default stretch).
export const TILE_GRID = "grid grid-cols-2 gap-2";
// A tile across both columns of TILE_GRID: "Wstrzymuję się" under the nicks, and a player's tile while its colour
// palette is open, which a half would squeeze.
export const TILE_STRETCH = "col-span-2";
// The same stretch, taken by a tile of TILE_GRID by itself while it holds the question whether to remove its player
// (an element with data-asking) or a refusal (ServerError, data-server-error), with no state of the view's own; the
// tiles after it move down a row.
export const TILE_STRETCH_BY_CONTENT = "has-[[data-asking]]:col-span-2 has-[[data-server-error]]:col-span-2";
// A tile of a player who has voted: a 2 px line in --voted along the tile's inner edge. An outline, not a ring: the
// option's focus ring (CHOICE_TILE, ring-3) and the tile's shadow (shadow-card) are both box-shadows and stay drawn
// next to it, and so does the chosen tile's bg-accent, so a tile both chosen and voted shows both. voted on card,
// accent and background are pairs of scripts/contrast.mjs.
export const VOTED_TILE = "outline-2 -outline-offset-2 outline-voted";
// The ✓ of a player who has voted, at the right end of the tile's row: a 20 px green circle with the icon in the
// page's colour (background on voted, a pair of scripts/contrast.mjs). Decoration: the screen reader hears the words
// "zagłosował(a)" from a sr-only text next to it.
export const VOTED_MARK =
  "ml-auto inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-voted text-background *:size-3.5";

// The reveal's result table: one card with the game's shadow and no line between the rows. overflow-hidden keeps the
// header's background and the bars in "Paski" inside its corners; the card's own shadow is drawn outside, never cut.
export const TABLE_FRAME = "bg-card rounded-lg shadow-card overflow-hidden";
