---
change_id: voting-two-columns
title: Krótszy ekran głosowania na telefonie, nicki w dwóch kolumnach
status: implementing
created: 2026-12-01
updated: 2026-12-01
archived_at: null
---

## Notes

Punkt T kolejki (`Documents\sesja-gry.md`), lżejszy cykl przez `/10x-ui`.

Propozycja graczy (od Karola, 01.12.2026): na telefonie gra jest dość długa i przewinięcie na dół zajmuje dużo czasu.
Ekran głosowania podzielić na dwie kolumny, bez napisu „zagłosował(a)”: przy nicku tylko znaczek i podświetlenie, że
gracz zagłosował.

Decyzja Karola (01.12.2026): obie listy w dwóch kolumnach, czyli lista do wyboru przed głosem („Twój głos”) i lista
„Gracze” po głosie. Dokładny wygląd wybiera Karol na zrzutach (telefon 390 px).

Galeria 1 (01.12.2026; makiety skryptem na prawdziwym ekranie `/dev/room-window`, nowe stany `vote-guest-eight`,
`vote-guest-eight-after`, `vote-host-eight`; pliki w scratchpadzie sesji `89c06eae-…\scratchpad\gallery\`,
`gallery.html`, `inject.js`, `shots.mjs`): wygląd kafelka „zagłosował(a)” 1–4, oznaczenia host/ty M1–M2, przyciski
prowadzącego A–C. Wybór Karola (01.12.2026): **1, M1, A**:
- kafelek gracza, który zagłosował: zielona obwódka i ✓ w zielonym kółku po prawej (nowy token koloru „zagłosował”,
  wiersz w `PAIRS` `scripts/contrast.mjs`); mój wybór dalej `bg-accent` z kropką radia, więc wybrany i zagłosowany
  kafelek ma oba naraz (Zosia w galerii);
- „host”, „współhost”, „ty”: mały szary podpis pod nickiem („host · ty”), zamiast plakietek;
- przyciski prowadzącego po głosie („+ współhost” i „✕” bez słowa, nazwa w `aria-label`) w drugim wierszu kafelka,
  pod nickiem;
- obie listy (wybór przed głosem i „Gracze” po głosie, także u spóźnionego) w dwóch kolumnach, „Wstrzymuję się” na
  całą szerokość pod nickami; kolorowe kropki graczy zostają na liście „Gracze”; czytnik ekranu dalej słyszy
  „zagłosował(a)” (`sr-only`); paleta własnego koloru po otwarciu rozciąga kafelek na całą szerokość.

Dopisek Karola (01.12.2026): „możesz dać wybór? że można taki widok głosowania albo taki”. Decyzje:
- **każdy gracz wybiera sam u siebie**: przełącznik „Kafelki | Lista” (jak „Koło | Paski” przy odsłonie) nad listą
  przed głosem i nad listą „Gracze” po głosie, jeden wybór dla obu list, tak samo na telefonie i laptopie;
  zapamiętany w tej przeglądarce (`localStorage`, wzór `src/lib/rooms/remembered-nick.ts`), nic nie idzie na serwer;
- **na start kafelki w dwóch kolumnach**; „Lista” to dzisiejszy widok bez zmian (jeden wiersz na gracza, plakietka
  „zagłosował(a)”);
- przełącznik to nowy tekst w obu słownikach, nowa kontrolka w `/dev/ui-kitchen-sink` i stan w `/dev/room-states`.

Dalej `/10x-plan voting-two-columns` (lżejszy cykl, bez research). Do sprawdzenia w planie: szerokość od `lg`
(dziś głosowanie prowadzącego `lg:max-w-3xl`, gościa 512 px), testy e2e i jednostkowe, które szukają plakietki
„zagłosował(a)”, `/dev/room-states` i `/dev/ui-kitchen-sink` (kafelek „zagłosował” jako nowy stan), oba języki.

Widok tej zmiany (jeden): `RoundVoting` (`src/components/room/RoundVoting.tsx`), oba jego stany z listą nicków (przed
głosem i po głosie, także widok spóźnionego). Odsłona, poczekalnia i czat bez zmian.

Kontrakt: istniejący system projektowy. Wartości w `src/styles/global.css` (`:root`, `.dark`, `@theme inline`), kafelki
w `src/components/room/surfaces.ts` (`TILE_LIST`, `TILE`, `CHOICE_TILE`), komponenty w `src/components/ui` (`Badge`) i
`src/components/room` (`CohostButton`, `RemovePlayerButton`, `PlayerColorPicker`). Skan wartości zakodowanych na sztywno
(01.12) na `RoundVoting.tsx`, `CohostButton.tsx`, `RemovePlayerButton.tsx`, `PlayerColorPicker.tsx`, `surfaces.ts`:
0 trafień.

## Charges (wstępny audyt, 01.12.2026)

1. **Jedna kolumna kafelków** (`RoundVoting.tsx:382`, `TILE_LIST` = `flex flex-col`, i `:263` po głosie): każdy gracz to
   pełny wiersz 512 px, więc przy 8 graczach lista do wyboru ma 9 kafelków jeden pod drugim, a „Zagłosuj” spada pod
   ekran telefonu. Gracz przewija w każdej rundzie.
2. **Plakietka „zagłosował(a)” ze słowem** (`RoundVoting.tsx:113-118`, `PlayerBadges`): zajmuje szerokość obok nicku i
   w połówce kafelka by się nie zmieściła; powtarza to, co mówi „Zagłosowało: X z Y”. Do zastąpienia znaczkiem ✓ i
   podświetleniem kafelka, a czytnik ekranu dalej ma słyszeć „zagłosował(a)” (tekst `sr-only`).
3. **Dwa podświetlenia w jednej liście** (`surfaces.ts`, `CHOICE_TILE`: `has-[:checked]:bg-accent`): wybrany kafelek
   jest już podświetlony; drugie podświetlenie „ten gracz zagłosował” nie może wyglądać tak samo, bo gracz pomyli swój
   wybór z cudzym głosem. Prawdopodobnie nowy token (gra nie ma koloru „gotowe”), z wierszem w `PAIRS`
   (`scripts/contrast.mjs`).
4. **Przyciski prowadzącego w wierszu** (`RoundVoting.tsx:277`, `COHOST_ROW`; `CohostButton`, `RemovePlayerButton`) i
   paleta koloru pod własnym nickiem (`:325`, `ColorPalette`): w połówce kafelka po głosie się nie mieszczą. Wariant
   musi pokazać, gdzie stoją u hosta i współhosta.
5. **Plakietki „host”, „ty”, „współhost”** (`PlayerBadges`, `:111-113`): w połówce kafelka z nickiem do 20 znaków
   (`NICK_MAX_LENGTH`) zabraknie miejsca; do rozstrzygnięcia w wariantach (zostają, skrót, ikona).
