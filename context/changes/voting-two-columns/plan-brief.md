# Głosowanie w dwóch kolumnach (T) — Plan Brief

> Full plan: `context/changes/voting-two-columns/plan.md`

## What & Why

Gracze mówią, że na telefonie ekran głosowania jest długi i przewijanie do „Zagłosuj” trwa (propozycja z 01.12.2026). Obie listy nicków ekranu głosowania stają się kafelkami w dwóch kolumnach: zamiast napisu „zagłosował(a)” kafelek ma niebieskie tło, a mój wybór ma ✓ w miejscu kółka radia. Każdy gracz może u siebie wrócić do dzisiejszego widoku przełącznikiem „Kafelki | Lista”.

## Starting Point

Dziś forma głosu i lista „Gracze” to jedna kolumna kafelków po 512 px. Przy 8 graczach forma ma 9 kafelków jeden pod drugim. Przy nicku stoją plakietki „host”, „ty” i „zagłosował(a)”, a u prowadzącego przyciski „+ współhost” i „✕ usuń” w tym samym wierszu. Odsłona ma już przełącznik „Koło | Paski”, z którego bierzemy wzór.

## Desired End State

Na telefonie z 8 graczami forma ma 4 rzędy po dwa kafelki i „Wstrzymuję się” na całą szerokość, a „Zagłosuj” jest blisko. Kafelek gracza, który zagłosował, ma niebieskie tło (`bg-voted`), a czytnik ekranu dalej słyszy „zagłosował(a)”. Mój wybór ma ✓ na jasnoniebieskim kółku w miejscu kółka radia i jasnoniebieską ramkę. Pod nickiem jest szary podpis „host · ty”. Przyciski prowadzącego są w drugim wierszu kafelka. Nad obiema listami stoi „Kafelki | Lista”, wybór zostaje w przeglądarce, a „Lista” to dzisiejszy widok.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Wygląd „zagłosował” | 2, P1, D1 (niebieska galeria, po odrzuceniu zielonej obwódki z galerii 1): niebieskie tło `bg-voted` (`oklch(0.3 0.06 277)`); mój wybór ✓ w miejscu kółka radia i jasnoniebieska ramka; „Gracze” bez znaku mojego głosu | Zielona obwódka „zbyt pstrokata”; ✓ znaczy tylko „mój wybór”, więc nie myli się z cudzym głosem. | change.md (galerie) |
| Role przy nicku | M1: szary podpis „host · ty” pod nickiem | Plakietki nie mieszczą się w połówce kafelka. | change.md (galeria) |
| Przyciski prowadzącego | A: „+ współhost” i „✕” bez słowa w drugim wierszu | Mieszczą się w połówce; nazwa „Usuń <nick>” zostaje w `aria-label`. | change.md (galeria) |
| Które listy | Obie: forma przed głosem i „Gracze” po głosie, także u spóźnionego | Obie są długie przy 8 graczach. | change.md |
| Wybór widoku | „Kafelki \| Lista” u każdego gracza, jeden dla obu list, na start kafelki | Karol: „możesz dać wybór?”. | change.md |
| Gdzie zapis | `localStorage` (`mlt-vote-layout`), nic na serwer | Wzór zapamiętanego nicka; to sam wygląd, nic o grze. | change.md |
| Kolumny na laptopie | Wszędzie 2, także u prowadzącego w 768 px | Jeden wygląd; na laptopie nie ma problemu z przewijaniem. | Plan |
| Pytanie o usunięcie, błąd | Kafelek rozciąga się na całą szerokość | Tak samo jak przy otwartej palecie, którą Karol już wybrał. | Plan |
| Wspólny przełącznik | `ViewToggle` wyjęty z „Koło \| Paski” | Oba przełączniki wyglądają i działają tak samo. | Plan |
| Testy | Test jednostkowy zapisu + jeden test e2e z próbnym alarmem | Zapis i odczyt po przeładowaniu to ryzyko przeglądarki. | Plan |

## Scope

**In scope:**
- Kafelki w dwóch kolumnach w formie głosu i w „Gracze” w trakcie pytania.
- Token `voted` z parami kontrastu, klasy w `surfaces.ts`.
- Przełącznik „Kafelki | Lista” z zapisem w przeglądarce, teksty PL i EN.
- Podglądy w `/dev/room-states` i `/dev/ui-kitchen-sink`, reguła w AGENTS.md, test e2e, zrzuty.

**Out of scope:**
- Lobby, odsłona, koniec wieczoru, historia, czat.
- Nowy wygląd „Listy” (zostaje dzisiejszy kod).
- 3 kolumny na laptopie, zmiana szerokości kolumn.
- Zapis wyboru na serwerze, w ciasteczku albo w bazie.

## Architecture / Approach

`RoomScreen` trzyma wybór widoku (jak „Koło | Paski”), czyta go z `localStorage` po zamontowaniu i zapisuje przy przełączeniu (`src/lib/vote-layout.ts`). `RoundVoting` dostaje `layout` i rysuje albo dzisiejsze wiersze („Lista”), albo kafelki z nowego pliku `VotingTiles.tsx`. Wygląd kafelków pochodzi z klas w `surfaces.ts` i z tokenu `voted` w `global.css`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Fundament | Token, klasy, zapis z testem, `ViewToggle`, teksty; ekran bez zmian | Odsłona zmieni wygląd po wyjęciu przełącznika |
| 2. Kafelki na ekranie głosowania | Obie listy w dwóch kolumnach, przełącznik nad nimi | Nazwa radia przestaje być samym nickiem (e2e) |
| 3. Podglądy, test e2e i zrzuty | Stany podglądów, reguła, e2e z próbnym alarmem, akceptacja Karola | Przeładowanie w `round.spec.ts` zakłóca istniejące kroki |

**Prerequisites:** gałąź `voting-two-columns` (już jest, commity `5d884fc`, `7d63421`).
**Estimated effort:** 1–2 sesje, 3 fazy.

## Open Risks & Assumptions

- Kto wybrał „Listę”, po odświeżeniu strony przez chwilę widzi kafelki (serwer nie zna wyboru). Zwykle gracz dochodzi do głosowania na żywo, bez odświeżania.
- Długi nick (20 znaków) łamie się w połówce na 2 linie; akceptowane w galerii.

## Success Criteria (Summary)

- Gość na telefonie z 8 graczami głosuje bez długiego przewijania i widzi, kto zagłosował, po niebieskim tle kafelka.
- Kto woli dzisiejszy widok, przełącza na „Lista” i tak zostaje.
- Czytnik ekranu i istniejące testy e2e działają jak dziś.
