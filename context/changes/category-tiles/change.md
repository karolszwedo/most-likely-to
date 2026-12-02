---
change_id: category-tiles
title: Kategorie nowej gry na laptopie jako siatka kafelków z ikonką
status: new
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
oba języki (angielskie nazwy kategorii bywają dłuższe); telefon: R mówi o laptopie, wariant telefonu tylko, jeśli Karol
zechce.
