// The game's surfaces in one place (game-restyle, Karol's pick D1 "flat with a shadow", 2026-11-19), as reveal-motion.ts
// holds the reveal's motion: a card drawn in a view without the Card component (src/components/ui/card.tsx) looks like
// one, the card's colour and corners with the game's shadow (shadow-card, src/styles/global.css) instead of an outline.
// A view adds its own layout (flex, gap, padding) next to it with cn() or class:list. Whole class names only: Tailwind
// generates just the classes it finds written out.
// The voting's two lists (the vote's options and "Gracze" while a question is voting) stand as tiles in two columns
// (TILE_GRID), after players found the one column too long to scroll on a phone. Who has voted shows as the tile's blue
// fill (VOTED_TILE) instead of a badge with a word, and the own choice as a ✓ in the radio's place with a light Blurple
// line round its tile (CHOICE_GRID_TILE, TICK_RADIO): Karol's picks of 2026-12-01 (voting-two-columns, gallery 1: the
// roles' caption M1 and the leader's buttons A; then, a green line with a ✓ on every voted tile found too loud, the
// blue gallery: set 2, P1, D1).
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
// A tile of a player who has voted, in both lists of "Kafelki": the blue fill --voted in place of the card's (cn()
// merges it over TILE's bg-card), with no line and no mark; the screen reader hears the words "zagłosował(a)" from a
// sr-only text in the tile. Text, the roles' caption, the players' dots, the radio's ring, the leader's buttons and
// the focus ring on voted are pairs of scripts/contrast.mjs.
export const VOTED_TILE = "bg-voted";
// The vote's option as a tile of TILE_GRID ("Kafelki"): the chosen tile keeps its fill (card, or voted) and gets a 2 px
// light Blurple line along its inner edge, the one line of the list, so the own choice stands out from the tiles of
// who has voted. An outline, not a ring: the focus ring (ring-3) and the tile's shadow (shadow-card) are box-shadows
// and stay drawn next to it. The radio is TICK_RADIO. primary-text on card and on voted are pairs of
// scripts/contrast.mjs.
export const CHOICE_GRID_TILE = `${TILE} has-[:checked]:outline-2 has-[:checked]:-outline-offset-2 has-[:checked]:outline-primary-text has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50`;
// The radio of an option in "Kafelki", drawn by the game: an empty ring (border-input) and, chosen, a ✓ on a light
// Blurple circle in its place (Karol, 2026-12-01). TICK_BOX stacks the input (TICK_RADIO, the peer) and the icon
// (TICK_MARK, shown only while the radio is checked) in one cell of a grid; the input stays a real radio, so the
// keyboard and the screen reader work as with the native one. The ✓ is background on primary-text, a pair of
// scripts/contrast.mjs.
export const TICK_BOX = "grid size-5 shrink-0 place-items-center";
export const TICK_RADIO =
  "peer col-start-1 row-start-1 size-5 cursor-pointer appearance-none rounded-full border-2 border-input outline-none checked:border-primary-text checked:bg-primary-text";
export const TICK_MARK =
  "pointer-events-none invisible col-start-1 row-start-1 size-3.5 text-background peer-checked:visible";

// The circles of the bar of a vote to remove a player (removal-vote, Karol's own variant K1 of 2026-12-07): one circle
// per "Za" needed, a ✓ for each one given, filled from the left, never a nick or a player's own place (the hard rule of
// anonymity, AGENTS.md). They look like the radio of "Kafelki" above: an empty ring (border-input on the bar's card)
// and, given, a ✓ on a light Blurple circle (background on primary-text); many of them wrap onto the next lines.
// VOTE_CIRCLE_FOR goes next to VOTE_CIRCLE through cn(), which keeps its border colour. input on card, primary-text on
// card and background on primary-text are pairs of scripts/contrast.mjs.
export const VOTE_CIRCLES = "flex flex-wrap gap-1.5";
export const VOTE_CIRCLE = "grid size-5 shrink-0 place-items-center rounded-full border-2 border-input";
export const VOTE_CIRCLE_FOR = "border-primary-text bg-primary-text";
export const VOTE_CIRCLE_TICK = "size-3.5 text-background";

// The reveal's result table: one card with the game's shadow and no line between the rows. overflow-hidden keeps the
// header's background and the bars in "Paski" inside its corners; the card's own shadow is drawn outside, never cut.
export const TABLE_FRAME = "bg-card rounded-lg shadow-card overflow-hidden";
