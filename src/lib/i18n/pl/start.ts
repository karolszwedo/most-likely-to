// Polish dictionary: the start screens' backdrop (start-screens-ui): the vote's card behind the page from xl
// (StartBackdrop.astro) and the phone's bubble under the content (StartBubble.astro); which question and nick stands
// where is in src/components/room/start-backdrop.ts. Both are decorations hidden from a screen reader, never a real
// room or a real player. The sample questions are whole sentences written out by hand, "…" at the start and "?" at the
// end, never imported from src/data/: the game's questions stay on the server (context/foundation/lessons.md, "Pytania
// gry tylko po stronie serwera"), and these texts reach the browser with the dictionary, where
// scripts/check-client-questions.mjs refuses a string that is exactly a text of the base; a whole sentence is not one
// (pattern: GAME_TEASER, src/lib/i18n/pl/link.ts). None repeats the two questions of GAME_TEASER, which GameIntro shows
// on the same screens, nor a field's example (placeholder), and no nick is one the e2e specs or scripts/smoke.mjs look
// for, or the nick field's example.
export const start = {
  // Above the card's question, as the round's screen starts its sentence.
  cardLabel: "Kto z nas najprawdopodobniej…",
  questions: {
    q1: "…zgubiłby telefon, trzymając go w ręce?",
    q2: "…przeżyłby tydzień bez internetu?",
    q3: "…spóźniłby się na własny ślub?",
    q4: "…zostałby influencerem?",
    q5: "…wygrałby w teleturnieju?",
    q6: "…zgubiłby się we własnym mieście?",
  },
  // The card's sample players, four on each card.
  nicks: {
    n1: "Marta",
    n2: "Tomek",
    n3: "Julka",
    n4: "Szymon",
    n5: "Maja",
    n6: "Filip",
  },
};
