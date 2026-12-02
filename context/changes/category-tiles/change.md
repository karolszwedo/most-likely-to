---
change_id: category-tiles
title: Kategorie nowej gry na laptopie jako siatka kafelków z ikonką
status: implementing
created: 2026-12-02
updated: 2026-12-02
archived_at: null
---

## Notes

Punkt R kolejki (`Documents\sesja-gry.md`), lżejszy cykl przez `/10x-ui`; kolejność T → R → U zatwierdzona 01.12.2026.

Karol (30.11.2026): „zmienimy to, jak się na laptopie wyświetlają kategorie, żeby bardziej zapełnić nimi ekran i żeby
fajniej to wyglądało”. Doprecyzowane 01.12.2026: na komputerze dziś lista (wiersze w wąskiej kolumnie na środku), ma być
**siatka kafelków z ikonką kategorii**, żeby wykorzystać więcej ekranu. Warianty na zrzutach (laptop 1536×750 jako całe
okno 1:1), wybiera Karol.

Widok tej zmiany (jeden): formularz „Nowa gra” na `/` (`src/components/room/NewGameForm.tsx` w `RoomCard`,
`src/pages/index.astro`), jego część „Kategorie”. Pole nicku, ostrzeżenie o zamknięciu pokoju i reszta strony bez zmian,
o ile wariant nie wymaga ich przestawienia przy szerszej karcie.

Kontrakt: istniejący system projektowy. Wartości w `src/styles/global.css` (`:root`, `.dark`, `@theme inline`), kafelki
w `src/components/room/surfaces.ts` (`TILE_LIST`, `TILE_ON_CARD`, `TILE_GRID`, `CHOICE_GRID_TILE`, `TICK_*` z T),
komponenty w `src/components/ui` (`Checkbox`, `Label`, `Field*`, `Button`), ikony z `lucide-react` (już w zależnościach).
Skan wartości zakodowanych na sztywno (02.12) na `NewGameForm.tsx`, `index.astro`, `RoomCard.astro`: 0 trafień.

## Charges (wstępny audyt, 02.12.2026)

1. **Czternaście wierszy w jednej wąskiej kolumnie** (`index.astro:53`, `<main>` `max-w-lg`; `NewGameForm.tsx:212`,
   `TILE_LIST` = `flex flex-col`; `CATEGORY_TILE` `:22`): każda kategoria to pełny wiersz 512 px, sama lista ma około
   720 px, czyli prawie całą wysokość okna laptopa 1536×750, a po bokach stoją puste pasy z tłem. Host przewija przy każdej
   nowej grze, a „Załóż grę” jest około dwóch ekranów pod logo.
2. **Kategoria nie ma ikony ani miejsca na nią** (`src/data/questions.ts:29`, `CATEGORIES` ma tylko `id` i `name`;
   `categoryChoices`, `src/lib/rounds/draw.ts:139`, daje wyspie tylko te dwa pola): host rozpoznaje kategorię tylko po
   tekście. Mapa id → ikona musi żyć po stronie ekranu (moduł w `src/components/room/`), nie w bazie pytań, bo `src/data/`
   nie może trafić do przeglądarki (`npm run lint`, `scripts/check-client-questions.mjs`); nowa kategoria bez ikony ma
   być błędem testu, nie pustym miejscem w kafelku.
3. **Zaznaczenie i 18+ w jednym wierszu** (`NewGameForm.tsx:219-248`): zaznaczoną kategorię widać tylko po ptaszku w
   małym polu, a obok stoi drugie pole „18+”, wyłączone, dopóki kategoria nie jest zaznaczona. W węższym kafelku siatki
   oba muszą się zmieścić i nie mylić: jeśli cały kafelek ma reagować na kliknięcie (jak `CHOICE_GRID_TILE` w
   głosowaniu), pole 18+ nie może stać w środku etykiety kategorii (zagnieżdżona kontrolka), a zaznaczony kafelek
   potrzebuje wyglądu na `bg-muted` (karta na karcie, `TILE_ON_CARD`) z parą kontrastu w `scripts/contrast.mjs`.
4. **Szerokość strony splata się z tłem ekranów startowych** (przypadkowa architektura; `start-backdrop.ts:18-23`):
   geometria tła zakłada kolumnę 512 px: znaki zapytania i emotki stoją w bocznych pasach od `lg`, a karty głosowania
   od `xl` potrzebują 384 px z każdej strony; nad kolumną stoi logo `GameLogo` (około 540 px). Szersza karta „Nowa gra”
   wejdzie na tło, więc wariant musi powiedzieć, co robi tło na `/` przy szerszej karcie (przesunąć, przerzedzić,
   schować karty) i czy poszerza się tylko karta, czy cała kolumna (ostrzeżenie o otwartym pokoju, „Twoje gry”).

Do zachowania w planie (nie zarzuty): e2e szuka pola po dokładnej nazwie kategorii
(`tests/e2e/english.spec.ts:61`, `getByRole("checkbox", { name, exact: true })`), więc ikona `aria-hidden`; po błędzie
„Wybierz co najmniej jedną kategorię” fokus idzie na pierwsze `[data-slot="checkbox"]` (`NewGameForm.tsx:156`);
`CATEGORY_TILE` w `/dev/ui-kitchen-sink` (`:881-963`), formularz w `/dev/room-states` i całe okno w `/dev/start-window`;
oba języki (angielskie nazwy kategorii bywają dłuższe).

Decyzja Karola (02.12.2026): kafelki także na telefonie, głównie pod telefon („kafelki są głównie pod telefon robione”),
jak kafelki głosowania z T; na laptopie szersza siatka. Galeria pokazuje telefon (390×844, prawdziwa wielkość) i laptop
(1536×750, całe okno 1:1).

Galeria 1 (02.12.2026; makiety skryptem na prawdziwym ekranie `/dev/start-window?screen=new`, pliki w scratchpadzie
sesji `762999aa-…\scratchpad\r\`: `gallery.html`, `inject.js`, `shots.mjs`, `icons.mjs`). Pomiar „Załóż grę” od góry
strony: telefon dziś 1135 px (lista 608 px), laptop dziś 1146 px przy oknie 750. Warianty:
- telefon (dwie kolumny): A „18+” w każdym kafelku (1151 px, dłużej niż dziś), B „18+” tylko w wybranym (1087), C „18+”
  pod siatką, wiersz wybranych kategorii, każda osobno (1065), D ikona nad nazwą (1399);
- laptop: L1 karta 768 px, 4 kolumny, ikona obok nazwy (885), L2 768 px, 4 kolumny, ikona nad nazwą (1000), L3 1024 px,
  5 kolumn (779), L4 1024 px, 7 kolumn × 2 rzędy (782); przy 1024 px karty głosowania z tła się nie mieszczą;
- wybrana kategoria: Z1 ramka `primary-text` i ✓ (jak wybór w głosowaniu), Z2 tło `accent` i ✓;
- ikony: I1 kreski lucide (szare, wybrane niebieskie), I2 kolorowe kółka (kolory `chart-N`), I3 emoji.
Rekomendacja sesji: C, L4, Z1, I2.

**Wybór Karola (02.12.2026): A, L4, Z1, I2**:
- telefon: dwie kolumny kafelków, ikona obok nazwy, pole wyboru w rogu kafelka, pod nazwą znaczek „18+” w każdym
  kafelku (szary i wyłączony, dopóki kategoria nie jest wybrana); lista o około 16 px dłuższa niż dziś (przyjęte);
- laptop (od `lg`): karta „Nowa gra” 1024 px, kafelki w 7 kolumnach × 2 rzędach, ikona nad nazwą, „18+” w kafelku, pole
  nicku do połowy szerokości; karty głosowania z tła na `/` się nie mieszczą (schować albo przesunąć, technika w planie);
- wybrana kategoria: jasnoniebieska ramka 2 px (`primary-text`) i ✓ w polu wyboru, jak wybór w głosowaniu
  (`CHOICE_GRID_TILE`), tło kafelka bez zmian;
- ikony: lucide w kolorowych kółkach (kolory `chart-N`, przezroczyste tło w tym samym kolorze); mapa id → ikona i kolor
  po stronie ekranu, test pilnuje, że każda kategoria ma ikonę; pary kontrastu ikon na `muted` w `scripts/contrast.mjs`.
Dalej `/10x-plan category-tiles` (lżejszy cykl, bez research): cały kafelek klikalny bez zagnieżdżania pola 18+ w
etykiecie kategorii, fokus, angielskie nazwy (dłuższe), `/dev/ui-kitchen-sink` (`CATEGORY_TILE`), `/dev/room-states`,
`/dev/start-window`, e2e `english.spec.ts:61` (pole po dokładnej nazwie kategorii).
