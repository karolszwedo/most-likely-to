import {
  Banana,
  Briefcase,
  Clapperboard,
  Coffee,
  Gamepad2,
  Heart,
  PartyPopper,
  PawPrint,
  Pizza,
  Plane,
  Rocket,
  ShoppingBag,
  Trophy,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { TILE_ON_CARD } from "@/components/room/surfaces";

// The categories of "Nowa gra" as tiles with an icon in one place (category-tiles, Karol's picks of 2026-12-02 from
// gallery 1: A on a phone, L4 on a laptop, Z1 for the picked tile, I2 for the icons; then the decisions of planning the
// same day), as reveal-motion.ts holds the reveal's motion. A phone (the form below @3xl of its field-group container,
// so also every 512 px column) has two columns: the icon's circle and the name in the first row, then "18+" under the
// name and the category's checkbox at the right end (decision 2, so a long English name has the tile's whole width
// beside the icon). A laptop (the form of the 1024 px column, about 944 px wide) has seven columns × two rows: the
// circle and, in the top right corner, the checkbox, under them the name, at the bottom "18+". The whole tile picks the
// category: the category's label stretches over it (after:absolute after:inset-0), and the checkbox and the 18+ pill
// stand above that layer (z-10), so nothing is nested in the label, the checkbox's name stays the category's name alone
// (tests/e2e/english.spec.ts) and Playwright's check() reaches the box. A tap on the grey, disabled 18+ falls through to
// the label (pointer-events-none) and picks the category; only the next tap on the live 18+ turns its questions on
// (decision 1). The picked tile and the checkbox's keyboard focus show on the whole tile, through has-[…] on the
// category's checkbox (data-category), never the 18+ pill's: the light Blurple 2 px line of CHOICE_GRID_TILE (Z1) and
// the focus ring. The checkbox comes first in the DOM, before the pill (Tab goes "category → its 18+", and after "no
// category" NewGameForm focuses the first [data-slot="checkbox"]); the checkbox's place comes from absolute positioning,
// not the DOM's order. Whole class names only: Tailwind generates just the classes it finds written out.
//
// The icons and their colours live here, on the screen's side, never in the question base: src/data/ must not reach the
// browser (lessons.md, scripts/check-client-questions.mjs). Each category has its own icon (lucide) and its own players'
// colour (I2): the icon in text-chart-N on a circle of the same colour at 15%. Only the 14 colours whose icon reaches 3:1
// on that circle over the tile's bg-muted (1, 2, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 20; at 20% chart-2 falls
// short), each a pair of scripts/contrast.mjs; neighbouring tiles, in two columns and in seven, have different hues.
// tests/unit/category-tiles.test.ts keeps every category of the base with one icon and one colour of these.

export interface CategoryLook {
  icon: LucideIcon;
  // The icon's colour and its circle's, written out whole for Tailwind.
  tone: string;
}

// The key is a category's id from CATEGORIES (src/data/questions.ts), written out by hand.
export const CATEGORY_ICONS: Readonly<Record<string, CategoryLook>> = {
  "na-co-dzien": { icon: Coffee, tone: "text-chart-10 bg-chart-10/15" },
  imprezy: { icon: PartyPopper, tone: "text-chart-14 bg-chart-14/15" },
  przyszlosc: { icon: Rocket, tone: "text-chart-6 bg-chart-6/15" },
  "wpadki-i-obciach": { icon: Banana, tone: "text-chart-4 bg-chart-4/15" },
  "gry-i-internet": { icon: Wifi, tone: "text-chart-11 bg-chart-11/15" },
  "podroze-i-przygody": { icon: Plane, tone: "text-chart-15 bg-chart-15/15" },
  "sport-i-wyzwania": { icon: Trophy, tone: "text-chart-13 bg-chart-13/15" },
  "praca-i-szkola": { icon: Briefcase, tone: "text-chart-17 bg-chart-17/15" },
  "znane-gry": { icon: Gamepad2, tone: "text-chart-9 bg-chart-9/15" },
  popkultura: { icon: Clapperboard, tone: "text-chart-12 bg-chart-12/15" },
  "jedzenie-i-gotowanie": { icon: Pizza, tone: "text-chart-2 bg-chart-2/15" },
  "randki-i-zwiazki": { icon: Heart, tone: "text-chart-7 bg-chart-7/15" },
  "pieniadze-i-zakupy": { icon: ShoppingBag, tone: "text-chart-1 bg-chart-1/15" },
  "zwierzeta-i-dom": { icon: PawPrint, tone: "text-chart-20 bg-chart-20/15" },
};

// A category's icon and colour, or null for a category the map lacks (the unit test is red then; the tile shows an
// empty circle rather than break the form).
export function categoryLook(id: string): CategoryLook | null {
  return Object.hasOwn(CATEGORY_ICONS, id) ? CATEGORY_ICONS[id] : null;
}

// The list: a <ul> of <li> (the E2E specs find its rows as listitems), with the gap of TILE_LIST. The tiles of one row
// are equally high (the grid's default stretch).
export const CATEGORY_GRID = "grid grid-cols-2 gap-2 @3xl/field-group:grid-cols-7";

// A category's tile (exported for the states' matrix, /dev/ui-kitchen-sink): TILE_ON_CARD, a shade lighter than the
// card. Picked, the 2 px light Blurple line along its inner edge, its fill unchanged (Z1, as CHOICE_GRID_TILE); an
// outline, so the focus ring (ring-3) and the shadow, both box-shadows, stay drawn next to it. primary-text, ring/50 and
// input on muted are pairs of scripts/contrast.mjs. A phone's tile has the mockup's 10 px padding, which leaves the
// name room beside the circle and keeps the list near mockup A's length; a laptop's, 12 px.
export const CATEGORY_TILE = `${TILE_ON_CARD} relative flex flex-col gap-2 p-2.5 @3xl/field-group:p-3 has-[[data-category][data-state=checked]]:outline-2 has-[[data-category][data-state=checked]]:-outline-offset-2 has-[[data-category][data-state=checked]]:outline-primary-text has-[[data-category]:focus-visible]:ring-3 has-[[data-category]:focus-visible]:ring-ring/50`;

// The category's checkbox (the ui Checkbox, with data-category): at the end of the bottom row on a phone, centred on
// the 18+ pill (h-6 over the tile's p-2.5), and in the top right corner on a laptop, centred on the circle (size-10
// under p-3). Its own focus ring is off, as the tile draws it.
export const CATEGORY_BOX =
  "absolute right-2.5 bottom-3 z-10 size-5 cursor-pointer focus-visible:ring-0 @3xl/field-group:top-5.5 @3xl/field-group:right-3 @3xl/field-group:bottom-auto";

// The circle and the name: side by side on a phone, the circle over the name on a laptop.
export const CATEGORY_HEAD = "flex items-center gap-2 @3xl/field-group:flex-col @3xl/field-group:items-start";

// The icon's circle (aria-hidden), with the category's tone; 30 px on a phone, as in mockup A, 40 px on a laptop.
export const CATEGORY_CIRCLE = "grid size-7.5 shrink-0 place-items-center rounded-full @3xl/field-group:size-10";
export const CATEGORY_ICON = "size-4.5 @3xl/field-group:size-5.5";

// The category's label, the name alone, stretched over the whole tile by its ::after (the label is not positioned, so
// the layer takes the tile's box). A name never leaves its tile (break-words), though at 390 px no word of either
// language breaks inside.
export const CATEGORY_NAME =
  "block min-w-0 flex-1 cursor-pointer leading-tight break-words after:absolute after:inset-0 @3xl/field-group:flex-none";

// The 18+ pill: the category's 18+ checkbox drawn as a pill with the word "18+" (a Radix checkbox; NewGameForm's
// AdultPill). Off, an outline in border-input and the word in muted-foreground; on, the Blurple fill under white with a
// ✓ (ADULT_PILL_TICK); disabled while its category is not picked, dimmed and letting a tap fall through to the tile's
// label. Its own focus ring, as the tile's ring is the category's. input, muted-foreground and ring/50 on muted and
// primary-foreground on primary are pairs of scripts/contrast.mjs.
export const ADULT_PILL =
  "relative z-10 inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-input px-2.5 text-xs font-semibold text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground";
export const ADULT_PILL_TICK = "grid place-items-center";
export const ADULT_PILL_TICK_ICON = "size-3";
// The pill's place in the tile: at the bottom (mt-auto, so the pills of one row line up), under the name on a phone
// (the circle's size-7.5 and the head's gap-2), at the tile's left edge on a laptop.
export const ADULT_PILL_PLACE = "mt-auto ml-9.5 self-start @3xl/field-group:ml-0";
