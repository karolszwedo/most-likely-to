import { SLICE_DOTS } from "@/components/room/chart-colors";
import type { Messages } from "@/lib/i18n";

// The living backdrop of the start screens in one place (start-screens-ui, Karol's picks of 2026-11-28 from round 2 of
// the gallery: R3 on a laptop, P1 on a phone), as reveal-motion.ts holds the reveal's motion: where each piece stands,
// how big, in which colour and when it comes in. StartBackdrop.astro draws the fixed layer behind the page (question
// marks; from lg emotes rising on the sides; from xl the vote's card, on the left and on the right by turns),
// StartBubble.astro the phone's bubble under the page's content. The motion is CSS only, the --animate-start-* tokens
// in src/styles/global.css, whose comments give each one's period and number of copies: a card, an emote and a bubble
// come in their turn in a fixed cycle, each copy with its own delay-* (tw-animate-css), so the delays below and those
// periods change together. Everything moves only under motion-safe:; with reduced motion in the system the question
// marks stand, the first card (on the left) stands with its mark, the first bubble stands, and the other cards and
// bubbles and all the emotes are motion-reduce:hidden. Whole class names only: Tailwind generates just the classes it
// finds written out. Places are shares of the window or steps of the spacing scale, sizes text-6xl…9xl, colours the
// players' (text-chart-N, the dots SLICE_DOTS). The texts come from the dictionary (start, src/lib/i18n/pl/start.ts);
// the question mark and the emoji are signs, not words, so a preview with ?lang=xx shows them without ⟦…⟧.
//
// Geometry: below lg every start screen is one column of at most 512 px, and from lg the gutters beside it are
// (window − 512) / 2, only 256 px at 1024. So from lg a question mark or an emote stands in its gutter with its whole
// width at 1024 px: on the right from 3/4 + a little, on the left ending before 1/4, and the marks near the top keep
// off the big logo (GameLogo, about 540 px wide over the column). The card (w-72, 288 px) needs 384 px a side, so it
// comes only from xl (1280 px), 1/32 to 1/24 of the window from its edge. The signed-in host's "Nowa gra" on / is the
// one start screen with a wider column from lg (NEW_GAME_COLUMN, 1024 px: the categories' tiles in seven columns,
// category-tiles, Karol's L4 of 2026-12-02): beside it the cards do not fit even at 1536 px, so that page draws the
// backdrop without them (StartBackdrop cards={false}); its question marks and emotes stay, partly behind the card.

// The start screens' column (the page's <main>): / for someone not signed in, and its preview on /dev/start-window.
export const START_COLUMN = "mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8";
// The signed-in host's "Nowa gra" on /: the same column, 1024 px wide from lg.
export const NEW_GAME_COLUMN = "mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8 lg:max-w-5xl";

type Question = keyof Messages["start"]["questions"];
type Nick = keyof Messages["start"]["nicks"];

// Every question mark: a "?" in a heavy weight, standing on its own line.
export const MARK = "absolute font-extrabold leading-none";
// The marks of each layout, as in the mockup (PHONE, and RIGHT with LEFT_FREE): place, size and tilt, colour and how
// faint, speed of the float and its delay. Faint on a phone, as they stand behind the content there.
export const PHONE_MARKS: readonly string[] = [
  "-left-6 top-1/3 text-8xl -rotate-12 text-chart-2 opacity-15 motion-safe:animate-start-float-slow",
  "left-5/6 top-3/10 text-7xl rotate-12 text-chart-4 opacity-10 motion-safe:animate-start-float delay-700",
  "left-4/5 top-11/20 text-8xl rotate-6 text-chart-1 opacity-15 motion-safe:animate-start-float-fast delay-1400",
  "-left-6 top-3/5 text-7xl rotate-12 text-chart-3 opacity-10 motion-safe:animate-start-float delay-300",
  "left-3/4 top-4/5 text-9xl -rotate-6 text-chart-5 opacity-15 motion-safe:animate-start-float-slow delay-1000",
  "left-1/12 top-7/8 text-7xl rotate-12 text-chart-6 opacity-10 motion-safe:animate-start-float-fast delay-1800",
];
export const WIDE_MARKS: readonly string[] = [
  // The right side, top to bottom.
  "left-4/5 top-1/20 text-9xl rotate-12 text-chart-2 opacity-20 motion-safe:animate-start-float-slow",
  "left-24/25 top-1/12 text-6xl -rotate-12 text-chart-9 opacity-25 motion-safe:animate-start-float delay-900",
  "left-7/8 top-1/5 text-7xl -rotate-12 text-chart-4 opacity-25 motion-safe:animate-start-float-fast delay-700",
  "left-7/9 top-2/5 text-8xl rotate-6 text-chart-1 opacity-20 motion-safe:animate-start-float delay-1500",
  "left-11/12 top-11/20 text-6xl rotate-12 text-chart-5 opacity-25 motion-safe:animate-start-float-fast delay-300",
  "left-4/5 top-2/3 text-8xl -rotate-6 text-chart-3 opacity-20 motion-safe:animate-start-float-slow delay-1100",
  "left-7/8 top-3/4 text-9xl rotate-12 text-chart-6 opacity-15 motion-safe:animate-start-float delay-1900",
  // The left side, only at the top and at the bottom.
  "left-1/32 top-1/40 text-9xl -rotate-6 text-chart-1 opacity-20 motion-safe:animate-start-float delay-500",
  "left-1/6 top-1/16 text-6xl rotate-12 text-chart-3 opacity-25 motion-safe:animate-start-float-fast delay-1300",
  "left-1/50 top-3/4 text-9xl -rotate-12 text-chart-4 opacity-15 motion-safe:animate-start-float-slow delay-200",
  "left-1/6 top-5/6 text-7xl rotate-6 text-chart-2 opacity-20 motion-safe:animate-start-float delay-1700",
];

// One emote now and then from below, from lg, on the left and on the right by turns (8 copies; the gaps of 3.5 and
// 4.5 s are --animate-start-emote's). Each starts just below the window; its tilt (rotate-*) also turns its way up a
// little outwards, away from the column.
export const EMOTE = "absolute -bottom-12 leading-none motion-reduce:hidden motion-safe:animate-start-emote";
export const EMOTES: readonly { emoji: string; place: string }[] = [
  { emoji: "😂", place: "left-1/12 text-4xl -rotate-3 delay-800" },
  { emoji: "🔥", place: "right-1/10 text-3xl rotate-3 delay-4300" },
  { emoji: "👀", place: "left-1/6 text-3xl -rotate-3 delay-8800" },
  { emoji: "🤔", place: "right-1/6 text-4xl rotate-3 delay-12300" },
  { emoji: "😱", place: "left-1/20 text-4xl -rotate-3 delay-16800" },
  { emoji: "🙈", place: "right-1/20 text-3xl rotate-3 delay-20300" },
  { emoji: "👑", place: "left-1/8 text-3xl -rotate-3 delay-24800" },
  { emoji: "🎉", place: "right-1/8 text-4xl rotate-3 delay-28300" },
];

// The vote's card from xl (R3): a question, four sample players and, a moment later, the mark of one of them. Not the
// round's form (RoundVoting): no field, no button, and the circle of a choice is a plain element. 6 cards, one every
// 6.4 s (--animate-start-card); its mark (--animate-start-mark) takes the card's delay. The first card, on the left, is
// the one that stands with reduced motion.
export const CARD_MOTION = "motion-safe:animate-start-card";
export const CARD_MARK_MOTION = "motion-safe:animate-start-mark";
// Each sample player has one colour on every card, as a player keeps theirs for the whole game (SLICE_DOTS).
export const NICK_DOTS: Record<Nick, string> = {
  n1: SLICE_DOTS[1],
  n2: SLICE_DOTS[0],
  n3: SLICE_DOTS[3],
  n4: SLICE_DOTS[2],
  n5: SLICE_DOTS[4],
  n6: SLICE_DOTS[5],
};

export interface StartCard {
  // Its edge, height and tilt.
  place: string;
  delay: string;
  question: Question;
  nicks: readonly [Nick, Nick, Nick, Nick];
  // The place of the marked player in nicks.
  marked: number;
}

export const CARDS: readonly StartCard[] = [
  {
    place: "left-1/24 top-1/4 -rotate-3",
    delay: "delay-500",
    question: "q1",
    nicks: ["n1", "n2", "n3", "n4"],
    marked: 1,
  },
  {
    place: "right-1/24 top-1/3 rotate-2",
    delay: "delay-6900",
    question: "q2",
    nicks: ["n5", "n3", "n6", "n1"],
    marked: 2,
  },
  {
    place: "left-1/32 top-2/7 rotate-2",
    delay: "delay-13300",
    question: "q3",
    nicks: ["n2", "n4", "n5", "n6"],
    marked: 0,
  },
  {
    place: "right-1/32 top-1/4 -rotate-2",
    delay: "delay-19700",
    question: "q4",
    nicks: ["n6", "n1", "n2", "n3"],
    marked: 3,
  },
  {
    place: "left-1/24 top-1/3 -rotate-1",
    delay: "delay-26100",
    question: "q5",
    nicks: ["n3", "n5", "n4", "n2"],
    marked: 1,
  },
  {
    place: "right-1/24 top-2/7 rotate-3",
    delay: "delay-32500",
    question: "q6",
    nicks: ["n4", "n6", "n1", "n5"],
    marked: 0,
  },
];

// The phone's bubble (P1): 6 bubbles in one place under the content, one every 3.8 s (--animate-start-bubble), each
// with a player's dot of its own. The first one is the one that stands with reduced motion.
export const BUBBLE_MOTION = "motion-safe:animate-start-bubble";
export const BUBBLES: readonly { question: Question; dot: string; delay: string }[] = [
  { question: "q1", dot: SLICE_DOTS[1], delay: "delay-400" },
  { question: "q2", dot: SLICE_DOTS[0], delay: "delay-4200" },
  { question: "q3", dot: SLICE_DOTS[3], delay: "delay-8000" },
  { question: "q4", dot: SLICE_DOTS[2], delay: "delay-11800" },
  { question: "q5", dot: SLICE_DOTS[4], delay: "delay-15600" },
  { question: "q6", dot: SLICE_DOTS[5], delay: "delay-19400" },
];
