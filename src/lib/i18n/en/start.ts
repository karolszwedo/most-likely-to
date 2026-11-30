import type { Messages } from "@/lib/i18n";

// English dictionary: the start screens' backdrop (the vote's card) and the phone's bubble. The sample questions are
// whole sentences written out by hand, as in Polish, never imported from src/data/ (context/foundation/lessons.md,
// "Pytania gry tylko po stronie serwera"; scripts/check-client-questions.mjs); the card's players have English names.
export const start: Messages["start"] = {
  cardLabel: "Who’s most likely to…",
  questions: {
    q1: "…lose their phone while holding it?",
    q2: "…survive a week without the internet?",
    q3: "…be late for their own wedding?",
    q4: "…become an influencer?",
    q5: "…win a TV quiz show?",
    q6: "…get lost in their own town?",
  },
  nicks: {
    n1: "Zoe",
    n2: "Jess",
    n3: "Leo",
    n4: "Amy",
    n5: "Ruby",
    n6: "Dan",
  },
};
