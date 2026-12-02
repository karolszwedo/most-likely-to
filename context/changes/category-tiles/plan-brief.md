# Kategorie nowej gry jako kafelki z ikonką (R) — Plan Brief

> Full plan: `context/changes/category-tiles/plan.md`

## What & Why

Kategorie w formularzu „Nowa gra” na `/` stają się kafelkami z ikoną w kolorowym kółku, na telefonie i na laptopie. Dziś to 14 wierszy w wąskiej kolumnie 512 px: na laptopie host przewija prawie dwa ekrany do „Załóż grę”, a po bokach stoją puste pasy (Karol, 30.11 i 01.12.2026: „bardziej zapełnić ekran i ładniej pokazać”).

## Starting Point

`NewGameForm.tsx` rysuje `<ul>` wierszy (`TILE_LIST`, `CATEGORY_TILE`). W wierszu jest pole kategorii, jej nazwa i drugie pole „18+”, wyłączone, dopóki kategoria nie jest wybrana. Strona `/` ma jedną kolumnę 512 px z żywym tłem ekranów startowych (karty głosowania od `xl`). Kategorie nie mają ikon, a wyspa dostaje tylko `{ id, name }`.

## Desired End State

Telefon: siatka 2 × 7 kafelków. W kafelku jest ikona w kolorowym kółku i nazwa, a w dolnym wierszu „18+” i pole wyboru. Laptop: kolumna `/` ma 1024 px, kafelki stoją w 7 kolumnach × 2 rzędach z ikoną nad nazwą, a „Załóż grę” jest blisko dołu pierwszego ekranu. Cały kafelek wybiera kategorię, a wybrany ma jasnoniebieską ramkę i ✓. Formularz wysyła to samo co dziś.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Kafelek na telefonie | A: 2 kolumny, „18+” w każdym kafelku | Karol wybrał na zrzutach; lista o około 16 px dłuższa niż dziś (przyjęte) | Galeria 1 (`change.md`) |
| Laptop | L4: kolumna 1024 px, 7 × 2, ikona nad nazwą, nick do połowy | Najmniej przewijania („Załóż grę” na 782 px) | Galeria 1 |
| Wybrana kategoria | Z1: ramka `primary-text` 2 px i ✓ | Jak wybór w głosowaniu (`CHOICE_GRID_TILE`) | Galeria 1 |
| Ikony | I2: lucide w kółkach w kolorach graczy | Wyglądają tak samo na każdym telefonie (emoji nie) | Galeria 1 |
| Stuknięcie w szare „18+” | Wybiera samą kategorię | Bez martwego miejsca w kafelku, 18+ nigdy nie włącza się samo | Plan (Karol) |
| Długie angielskie słowa na telefonie | Pole wyboru w dolnym wierszu obok „18+” | „relationships” wchodziło pod pole w prawym górnym rogu | Plan (Karol) |
| Test | Mały e2e z próbnym alarmem, wysyłka przechwycona | Łapie błąd klikania, którego nie widać w testach jednostkowych, bez zakładania gry | Plan (Karol) |
| Kolory ikon | 14 różnych `chart-N`, kółko o kryciu 15% | Przy 15% próg 3:1 przechodzi dokładnie 14 kolorów (pomiar), przy 20% tylko 13 | Plan |
| Układ telefon/laptop | Zapytanie kontenera `field-group`, kolumna przez `lg:` | Podglądy w sekcjach 512 px pokazują układ telefonu nawet w szerokim oknie | Plan |
| Tło na `/` | Bez kart głosowania dla hosta, znaki i emotki zostają | Karty (288 px) nie mieszczą się obok kolumny 1024 px | Galeria 1 (L4) |

## Scope

**In scope:**
- moduł `category-tiles.ts` (ikony, kolory, klasy) z testem jednostkowym i parami kontrastu;
- formularz w kafelkach z pigułką „18+” i klikalnym kafelkiem;
- kolumna `/` 1024 px dla hosta, tło bez kart;
- podglądy (`ui-kitchen-sink`, `room-states`, `start-window`);
- test e2e z próbnym alarmem, reguła w AGENTS.md, wpis w `test-plan.md`, PR.

**Out of scope:**
- zmiana zachowania formularza (start bez kategorii, „Zaznacz wszystkie”, błędy) i tego, co wysyła;
- baza, `src/data/`, `/api/rooms`;
- strona logowania, `/` dla niezalogowanych, `/j/…`;
- przełącznik „Kafelki | Lista” na formularzu;
- emoji jako ikony.

## Architecture / Approach

Wygląd kafelka i mapa id → ikona i kolor żyją w jednym module `src/components/room/category-tiles.ts`. Cały kafelek reaguje na kliknięcie przez rozciągniętą etykietę kategorii. Pole kategorii i pigułka „18+” (dalej prawdziwe pole wyboru Radix) stoją nad nią, a wyłączona pigułka przepuszcza stuknięcie do kafelka. Ramka i fokus kafelka idą z CSS (`has-[…]` na polu kategorii). Układ telefonu i laptopa przełącza szerokość formularza (`@3xl/field-group:`), a szerokość kolumny `/` przełącza okno (`lg:max-w-5xl`). `StartBackdrop` dostaje `cards={false}` dla hosta.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Kafelki na ekranie „Nowa gra” | Nowy wygląd, ikony z testem i kontrastem, kolumna 1024 px, podglądy, zrzuty dla Karola | Długie nazwy na telefonie, kolory ikon, warstwa klikalna zasłaniająca pole przed `check()` w e2e |
| 2. Test e2e kafelków, reguła i PR | Test kliknięć i wysyłki w oknie laptopa i telefonu, próbny alarm, reguła, zielone CI | Przechwycenie wysyłki formularza bez zakładania gry |

**Prerequisites:** gałąź `category-tiles` od `origin/main` `2d2af4c` (jest, bez upstreamu); serwer dev do zrzutów (`npm run dev`).
**Estimated effort:** około 2 sesji (faza 1 z galerią zrzutów, faza 2 z rundą CI na alarm i revert).

## Open Risks & Assumptions

- Na telefonie „relationships” i „challenges” mogą się nie mieścić nawet z polem wyboru w dolnym wierszu (około 93 px na nazwę). Wtedy mniejsze kółko ikony albo odstępy, nigdy łamanie w środku słowa (zrzuty 1.6).
- Propozycja kolorów kategorii jest startowa: ostateczne przypisanie Karol akceptuje na zrzutach (1.10).
- E2E lokalnie odmawia (`.dev.vars` wskazuje produkcję), więc przewidywanie alarmu potwierdza dopiero CI.

## Success Criteria (Summary)

- Na laptopie host wybiera kategorie i zakłada grę prawie bez przewijania, a na telefonie lista nie jest dłuższa niż dziś o więcej niż kilkadziesiąt pikseli.
- Kliknięcie w dowolne miejsce kafelka wybiera kategorię, „18+” przełącza tylko 18+, a formularz wysyła dokładnie to, co host widzi.
- Karol akceptuje zrzuty po polsku i po angielsku, a CI (z nowym testem i próbnym alarmem) jest zielone.
