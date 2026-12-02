# Kategorie nowej gry jako kafelki z ikonką (R) — plan implementacji

## Overview

Formularz „Nowa gra” na `/` pokazuje dziś 14 kategorii jako wiersze w wąskiej kolumnie 512 px. Na laptopie host przewija prawie dwa ekrany do „Załóż grę”, a po bokach stoją puste pasy. Kategorie stają się kafelkami z ikoną w kolorowym kółku, na telefonie i na laptopie. Cały kafelek wybiera kategorię, a wybrany ma jasnoniebieską ramkę jak wybór w głosowaniu. Pytania 18+ włącza się pigułką „18+” w kafelku.

Lżejszy cykl: same ekrany i teksty, bez bazy, bez `src/lib/rooms/` i `src/pages/api/rooms/`. Zmiana dotyka `tests/`, więc idzie przez PR z zielonym CI.

**Wybór Karola z galerii 1 (02.12.2026): A, L4, Z1, I2** (`change.md`), z poprawką z planowania (02.12.2026, niżej „Decyzje z planowania”):

- telefon: dwie kolumny kafelków, ikona obok nazwy, a pod nazwą „18+” w każdym kafelku (szare i wyłączone, dopóki kategoria nie jest wybrana);
- laptop: kolumna strony `/` ma 1024 px, kafelki stoją w 7 kolumnach × 2 rzędach, ikona jest nad nazwą, pole wyboru w prawym górnym rogu, „18+” na dole kafelka, pole nicku do mniej więcej połowy szerokości karty; karty głosowania z tła na `/` znikają, bo się nie mieszczą;
- wybrana kategoria: jasnoniebieska ramka 2 px (`primary-text`) i ✓ w polu wyboru, tło kafelka bez zmian (jak `CHOICE_GRID_TILE`);
- ikony: lucide w kolorowych kółkach (kolory graczy `chart-N`, kółko w tym samym kolorze, półprzezroczyste).

**Decyzje z planowania (Karol, 02.12.2026):**

1. Stuknięcie w szare, wyłączone „18+” niewybranej kategorii wybiera samą kategorię, tak jak stuknięcie w każde inne miejsce kafelka. 18+ włącza dopiero drugie stuknięcie w „18+”. 18+ nigdy nie włącza się samo, tak jak dziś.
2. Na telefonie pole wyboru kategorii stoi w dolnym wierszu kafelka, na prawym końcu, w jednym wierszu z „18+”, a nie w prawym górnym rogu jak w makiecie A. Dzięki temu nazwa ma całą szerokość kafelka obok ikony. W makiecie A angielskie „relationships” wchodziło pod pole wyboru (zrzut z planowania: `en-phone-a.png` w scratchpadzie sesji `d3006771-…\scratchpad\r\`). Na laptopie zostaje układ L4, bo tam nazwa i tak ma całą szerokość kafelka.
3. Dochodzi mały test e2e kafelków z próbnym alarmem.

## Current State Analysis

- Kolumna strony: `<main class="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8">` w `src/pages/index.astro:53`, wspólna dla zalogowanego hosta i strony dla niezalogowanych (`Landing`). Ten sam napis klas stoi w podglądzie `src/pages/dev/start-window.astro:66` i `:75`.
- Lista kategorii: `<ul className={TILE_LIST}>` (`src/components/room/NewGameForm.tsx:212`), w każdym `<li>` `CATEGORY_TILE` (`:22`, `TILE_ON_CARD` + wiersz). Pole kategorii `Checkbox` z `name="category"`, obok etykieta, a z prawej drugi `Checkbox` z `name="adult"`, wyłączony, dopóki kategoria nie jest wybrana (`:219-248`). Etykieta 18+ ma `sr-only` „w kategorii X” (`texts.adultIn`).
- `Checkbox` (`src/components/ui/checkbox.tsx`) to `<button role="checkbox">` z Radix. W formularzu Radix dokłada ukryty `<input>`, który wysyła `name` i `value`. Wyłączone pole nic nie wysyła.
- Wyspa dostaje tylko `{ id, name }` kategorii (`categoryChoices`, `src/lib/rounds/draw.ts:139`). `CATEGORIES` (`src/data/questions.ts:29`) to 14 kategorii bez ikon. Angielskie nazwy (`CATEGORY_NAMES_EN`, `src/data/questions-en.ts:43`) bywają długie („Dating and relationships”, „Gaming and the internet”).
- Tło ekranów startowych (`src/components/room/StartBackdrop.astro`, geometria w `start-backdrop.ts:18-23`) zakłada kolumnę 512 px: znaki zapytania od `lg` w bocznych pasach, karty głosowania (`w-72`) od `xl`, `left-1/24` / `right-1/24` okna.
- `FieldGroup` jest już kontenerem zapytań (`@container/field-group`, `src/components/ui/field.tsx:42`). Formularz „Nowa gra” stoi w nim w całości.
- `FormField` (`src/components/auth/FormField.tsx:5`) nie przyjmuje `className`.
- Podglądy: `/dev/ui-kitchen-sink` ma macierz stanów kafelka kategorii (`src/pages/dev/ui-kitchen-sink.astro:874-963`, `CATEGORY_TILE` importowany z `NewGameForm`). `/dev/room-states` renderuje formularz w sekcjach 512 px (`:1330-1395`: domyślny, Android, iOS, wszystkie wybrane, błąd nicku). `/dev/start-window?screen=new` pokazuje całe okno.
- Testy: `tests/unit/new-game-form.test.ts` liczy przyciski `role="checkbox"` (2 × kategorie) i sprawdza stan startowy po `id` (`category-<id>`, `adult-<id>`). E2E `english.spec.ts:61` zaznacza kategorię `getByRole("checkbox", { name, exact: true }).check()`. `tests/e2e/support/room.ts:42` i smoke wysyłają formularz wprost, bez ekranu. Przeglądarka e2e ma `locale: "pl-PL"` (`playwright.config.ts:30`), a projekt `phone` gra tylko pliki z `testMatch` (`:49`).
- Kontrast (pomiar 02.12 kopią `scripts/contrast.mjs`): na kafelku `muted` z kółkiem `chart-N` o kryciu 15% próg 3:1 przechodzi 14 kolorów: 1, 2, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 20 (najsłabsze: `chart-12` 3,23, `chart-2` 3,11). Przy kryciu 20% przechodzi tylko 13 (odpada `chart-2` z 2,91). Nie przechodzą 3, 5, 8, 16, 18, 19.

## Desired End State

Na telefonie (390 px) host widzi pod „Kategorie pytań” siatkę 2 × 7 kafelków. W kafelku jest ikona w kolorowym kółku i nazwa, a w dolnym wierszu „18+” i pole wyboru na prawym końcu. Stuknięcie w dowolne miejsce kafelka, także w szare „18+”, wybiera albo odznacza kategorię. Wybrany kafelek ma jasnoniebieską ramkę i ✓, a jego „18+” robi się aktywne. Stuknięcie w aktywne „18+” włącza i wyłącza same pytania 18+, kategoria zostaje wybrana. Angielskie nazwy mieszczą się bez wchodzenia pod pole wyboru.

Na laptopie (1536×750) logo, ostrzeżenie o otwartym pokoju, karta „Nowa gra” i „Twoje gry” mają 1024 px. Kafelki stoją w 7 kolumnach × 2 rzędach z ikoną nad nazwą, a „Załóż grę” jest blisko dołu pierwszego ekranu (makieta: 782 px od góry strony). W tle `/` są znaki zapytania i emotki, bez kart głosowania. Strona logowania i `/` dla niezalogowanych wyglądają jak dziś.

Formularz wysyła to samo co dziś (`category` i `adult` z id kategorii). Klawiatura przechodzi po kolei przez pole kategorii i jej „18+” (wyłączone pomija). Po błędzie „Wybierz co najmniej jedną kategorię” fokus idzie na pierwsze pole kategorii. Czytnik ekranu słyszy nazwę kategorii przy jej polu i „18+ w kategorii X” przy pigułce.

Sprawdzenie: bramka (`npm run lint`, `npx astro check`, `npm test`, `npm run build`), nowy test e2e z próbnym alarmem i zrzuty dla Karola (telefon w prawdziwej wielkości, laptop 1:1, po polsku i `?lang=en`).

### Key Discoveries:

- Nazwa pola kategorii ma zostać samą nazwą kategorii: `english.spec.ts:61` szuka `getByRole("checkbox", { name: category, exact: true })`. Ikona jest więc `aria-hidden`, a pigułka „18+” nie może być w etykiecie kategorii.
- `check()` w Playwright klika środek pola. Gdyby rozciągnięta warstwa etykiety leżała nad polem, Playwright zgłosi „intercepts pointer events” i test się zatrzyma. Pole kategorii i pigułka muszą stać nad warstwą klikalną kafelka.
- `FieldGroup` jest kontenerem `field-group`, więc i siatka, i pole nicku mogą przełączać układ wariantem `@3xl/field-group:` (karta 1024 px ma około 944 px treści, kolumna 512 px około 430 px). Podglądy w sekcjach 512 px `/dev/room-states` pokazują wtedy układ telefonu nawet w szerokim oknie, a `/dev/start-window` w oknie laptopa pokazuje układ laptopa.
- Kolory ikon muszą być spoza par, które odpadają (3, 5, 8, 16, 18, 19). Kółko ma krycie 15%, a nie 22% z makiety: przy 20% przechodzi tylko 13 kolorów, a kategorii jest 14.
- Wyłączony przycisk w przeglądarce nie dostaje kliknięcia. Szare „18+” musi więc przepuszczać stuknięcie do kafelka (`pointer-events-none`, gdy wyłączone), żeby zadziałała decyzja 1.

## What We're NOT Doing

- Nie zmieniamy zachowania formularza: start bez zaznaczonych kategorii, „Zaznacz wszystkie | Odznacz wszystkie”, 18+ tylko w wybranej kategorii, błędy, pytanie o zamknięcie starego pokoju. Zmienia się tylko wygląd i to, że cały kafelek jest klikalny.
- Bez zmian w `/api/rooms`, bazie, `src/data/` (ikony nie trafiają do bazy pytań) i w tym, co formularz wysyła.
- Strona logowania, `/` dla niezalogowanych i `/j/…` zostają w kolumnie 512 px, z kartami głosowania w tle od `xl`.
- Formularz „Dołącz do gry” i inne listy kafelków (głosowanie, poczekalnia) bez zmian.
- Bez przełącznika „Kafelki | Lista” na formularzu (to jest tylko w głosowaniu).
- Bez emoji jako ikon (I3 odrzucone) i bez nowej biblioteki ikon.

## Implementation Approach

Cały wygląd kafelka i mapa ikon żyją w jednym module `src/components/room/category-tiles.ts`, jak `reveal-motion.ts` i `start-backdrop.ts`. Kafelek jest klikalny w całości przez rozciągniętą etykietę kategorii (`after:absolute after:inset-0`). Pole kategorii i pigułka „18+” stoją nad nią (`relative z-10`), więc nic nie jest zagnieżdżone w etykiecie. Układ telefonu i laptopa przełącza szerokość formularza (zapytanie kontenera `field-group`), a nie szerokość okna. Szerokość kolumny `/` przełącza okno (`lg:`), jak w reszcie gry. Test e2e przechwytuje wysyłkę formularza (`page.route`), więc żadna gra nie powstaje.

## Critical Implementation Details

- **Kolejność w DOM a wygląd.** Na telefonie pole wyboru stoi wizualnie na końcu dolnego wiersza, za „18+”. W DOM pole kategorii zostaje przed pigułką, żeby Tab szedł „kategoria → jej 18+”, a po błędzie `querySelector('[data-slot="checkbox"]')` (`NewGameForm.tsx:156`) trafiał w pierwsze pole kategorii. Miejsce w kafelku daje siatka (`col-start`/`row-start`), nie kolejność elementów. Pigułka nie może mieć `data-slot="checkbox"`.
- **Zaznaczony kafelek w CSS, nie w stanie.** Ramka i pierścień fokusu kafelka idą z klas `has-[…]` na polu kategorii (oznaczonym np. `data-category`), jak w `CHOICE_GRID_TILE`. Ogólne `has-[:checked]` albo `has-[:focus-visible]` złapałoby też pigułkę 18+. Wtedy macierz w `/dev/ui-kitchen-sink` pokazuje stany prawdziwym elementem.

## Phase 1: Kafelki na ekranie „Nowa gra”

### Overview

Moduł ikon i wyglądu kafelka z testem jednostkowym i parami kontrastu, nowy układ formularza (telefon 2 kolumny, laptop 7 × 2, pigułka „18+”, cały kafelek klikalny), kolumna `/` 1024 px dla hosta, tło bez kart, podglądy i zrzuty dla Karola.

### Changes Required:

#### 1. Ikony, kolory i klasy kafelka

**File**: `src/components/room/category-tiles.ts` (nowy)

**Intent**: Jedno miejsce na wygląd kafelka kategorii i mapę id → ikona i kolor, z komentarzem o wyborze Karola (A, L4, Z1, I2 i decyzje z planowania 02.12.2026). Ikony i kolory zostają po stronie ekranu, bo `src/data/` nie może trafić do przeglądarki.

**Contract**:
- `CATEGORY_ICONS: Readonly<Record<string, { icon: LucideIcon; tone: string }>>`. Klucz to id kategorii z `CATEGORIES`, wpisane ręcznie. `tone` to pełne klasy koloru (`text-chart-N bg-chart-N/15`), wypisane w całości dla Tailwinda. Ikony jak w makiecie (`icons.mjs` galerii). Kolory są z 14 przechodzących, każda kategoria ma swój, a sąsiednie kafelki (2 kolumny na telefonie, 7 na laptopie) mają różne odcienie. Propozycja startowa, do poprawki na zrzutach: `na-co-dzien` Coffee `chart-10`, `imprezy` PartyPopper `chart-14`, `przyszlosc` Rocket `chart-6`, `wpadki-i-obciach` Banana `chart-4`, `gry-i-internet` Wifi `chart-11`, `podroze-i-przygody` Plane `chart-15`, `sport-i-wyzwania` Trophy `chart-13`, `praca-i-szkola` Briefcase `chart-17`, `znane-gry` Gamepad2 `chart-9`, `popkultura` Clapperboard `chart-12`, `jedzenie-i-gotowanie` Pizza `chart-2`, `randki-i-zwiazki` Heart `chart-7`, `pieniadze-i-zakupy` ShoppingBag `chart-1`, `zwierzeta-i-dom` PawPrint `chart-20`.
- Klasy: siatka (`grid grid-cols-2 gap-2`, a od `@3xl/field-group:` 7 kolumn), kafelek (`TILE_ON_CARD` + `relative` + układ telefonu, od `@3xl/field-group:` układ laptopa), wybrany kafelek (ramka `outline-2 -outline-offset-2 outline-primary-text` przez `has-[…]` na polu kategorii) i fokus pola kategorii (`ring-3 ring-ring/50` na kafelku), rozciągnięta etykieta, kółko ikony, pigułka „18+” (obwódka `border-input`, tekst `muted-foreground`; włączona `bg-primary`, `text-primary-foreground` i ✓; wyłączona przygaszona i z `pointer-events-none`; własny pierścień fokusu). Tylko tokeny, bez wartości dowolnych (`p-[13px]`).
- Układ telefonu (kontener poniżej `@3xl`): pierwszy wiersz to kółko ikony i nazwa na całą resztę szerokości, drugi wiersz to „18+” pod nazwą i pole wyboru na prawym końcu (decyzja 2). Układ laptopa (`@3xl` i więcej): u góry kółko ikony i pole wyboru w prawym rogu, pod nimi nazwa, na dole „18+” (L4). Kafelki w jednym rzędzie mają równą wysokość (domyślne `stretch` siatki).
- Nazwa nigdy nie wychodzi poza kafelek (`break-words` jako zabezpieczenie). Docelowo żadne słowo, polskie ani angielskie, nie łamie się w środku przy 390 px. Jeśli „relationships” albo „challenges” się nie mieści, implementujący zmniejsza kółko ikony na telefonie albo odstępy, a nie tekst.
- `CATEGORY_TILE` przechodzi tutaj z `NewGameForm.tsx` (eksport dla macierzy stanów).

#### 2. Formularz w kafelkach

**File**: `src/components/room/NewGameForm.tsx`

**Intent**: Lista kategorii rysuje siatkę kafelków z `category-tiles.ts`. Stan, walidacja, skrót „Zaznacz wszystkie” i to, co formularz wysyła, zostają bez zmian.

**Contract**:
- `<ul>` z `<li>` zostaje (e2e szuka wierszy jako `listitem`). W kafelku: ikona (`aria-hidden`), pole kategorii `Checkbox` (`id` `category-<id>`, `name="category"`, `value=id`, `aria-invalid` przy błędzie, znacznik dla `has-[…]`), `Label htmlFor` z samą nazwą kategorii, rozciągnięta na cały kafelek, i pigułka „18+”.
- Pigułka „18+” to dalej pole wyboru Radix (`id` `adult-<id>`, `name="adult"`, `value=id`, `disabled={!choice.on}`, `checked={choice.on && choice.adult}`), narysowane jako pigułka: ✓ (Indicator) i słowo `texts.adult`, a dla czytnika `sr-only` `texts.adultIn(category.name)` w środku przycisku. Bez osobnej etykiety i bez `data-slot="checkbox"`. Własny komponent w tym pliku albo `CheckboxPrimitive.Root` wprost. `src/components/ui/checkbox.tsx` zostaje bez zmian.
- Pole nicku od `@3xl/field-group:` ma mniej więcej połowę szerokości karty (klasa ze skali Tailwinda, np. `max-w-md`). `FormField` (`src/components/auth/FormField.tsx`) dostaje opcjonalne `className` dla swojego `Field`.
- `Preview` dostaje opcjonalne `adult?: readonly string[]` (kategorie z włączonym 18+ na start podglądu), żeby podgląd pokazał włączoną pigułkę. Prawdziwa strona go nie ustawia.

#### 3. Kolumna `/` i tło bez kart

**Files**: `src/components/room/start-backdrop.ts`, `src/components/room/StartBackdrop.astro`, `src/pages/index.astro`, `src/pages/dev/start-window.astro`

**Intent**: Zalogowany host na `/` ma od `lg` kolumnę 1024 px, a pod nią tło bez kart głosowania. Niezalogowani i strona logowania zostają jak dziś. Podgląd `start-window?screen=new` używa tych samych klas co strona, żeby zrzuty pokazywały prawdziwy ekran.

**Contract**:
- W `start-backdrop.ts` dwie stałe kolumny, przy komentarzu o geometrii: dzisiejsza kolumna startowa (`mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8`) i kolumna nowej gry (ta sama, z `lg:max-w-5xl`). Komentarz o geometrii mówi, że przy kolumnie nowej gry karty z tła się nie mieszczą i są wyłączone.
- `StartBackdrop.astro` dostaje `cards?: boolean` (domyślnie `true`). Przy `false` nie rysuje warstwy kart (`hidden xl:block`). Znaki zapytania i emotki zostają.
- `index.astro`: `<main>` bierze kolumnę nowej gry, gdy jest `user`, a startową dla `Landing`. `<StartBackdrop cards={!user} />`.
- `start-window.astro`: ekran `new` bierze kolumnę nowej gry i `cards={false}`. Ekrany `home` i `signin` biorą stałą startową, bez zmiany wyglądu.

#### 4. Pary kontrastu

**File**: `scripts/contrast.mjs`

**Intent**: Każdy kolor ikony kategorii na jej kółku spełnia próg 3:1, a zmiana tokenu, która by to zepsuła, zapala `npm run lint`.

**Contract**: Wiersz `[`chart-N`, ["muted", "chart-N/15"], UI]` dla każdego z 14 kolorów użytych w `CATEGORY_ICONS`, z komentarzem wskazującym `category-tiles.ts`. Kolory wpisane ręcznie, bez importu modułu. Ramka wybranego kafelka (`primary-text` na `muted`), pierścień fokusu, obwódka pigułki (`input` na `muted`), jej tekst (`muted-foreground` na `muted`) i włączona pigułka (`primary-foreground` na `primary`) mają już swoje pary.

#### 5. Test jednostkowy mapy ikon

**File**: `tests/unit/category-tiles.test.ts` (nowy)

**Intent**: Nowa kategoria bez ikony jest czerwonym testem, a nie pustym miejscem w kafelku (zarzut 2 z audytu).

**Contract**: Wyrocznia to `CATEGORIES` z `src/data/questions.ts` (test może importować bazę). Każde id ma dokładnie jedną ikonę, mapa nie ma id spoza `CATEGORIES`, a kolory (`chart-N` w `tone`) są parami różne i wszystkie z listy przechodzących (1, 2, 4, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 20, wpisanej w teście ręcznie). `tests/unit/new-game-form.test.ts` dalej przechodzi bez zmian (2 × kategorie przycisków `role="checkbox"`, stan startowy po `id`). Jeśli implementacja zmieni coś, na czym on polega, poprawka testu musi zostawić jego wyrocznię (decyzje z `categories-unticked`).

#### 6. Podglądy

**Files**: `src/pages/dev/ui-kitchen-sink.astro`, `src/pages/dev/room-states.astro`

**Intent**: Macierz stanów pokazuje nowy kafelek i nową kontrolkę (pigułkę „18+”). Stany formularza pokazują włączone 18+.

**Contract**:
- `/dev/ui-kitchen-sink`: wiersz kafelka kategorii (domyślny, najechanie, fokus, wybrany, błąd, wyłączony z uzasadnieniem albo „nie dotyczy”) i nowy wiersz pigułki „18+” (domyślna wyłączona, aktywna, najechanie, fokus, włączona). Import `CATEGORY_TILE` i klas z `category-tiles.ts`. Kafelki macierzy z ikoną, bo stan wybrany zmienia tylko ramkę.
- `/dev/room-states`: stan „wszystkie wybrane” albo nowy stan z kilkoma wybranymi kategoriami i 18+ włączonym w jednej (`preview.adult`). Sekcje 512 px pokazują układ telefonu.
- `/dev/start-window?screen=new` (zmiana 3) pokazuje całe okno laptopa i telefonu.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi z nowymi parami kontrastu: `npm run lint`
- Typy przechodzą: `npx astro check`
- Testy jednostkowe przechodzą, w tym nowy `tests/unit/category-tiles.test.ts` i bez zmian w wyroczni `tests/unit/new-game-form.test.ts`: `npm test`
- Build przechodzi (w nim kontrola, że pytania bazy nie trafiły do `dist/client`): `npm run build`
- Lista testów e2e dalej się buduje: `npx playwright test --list`

#### Manual Verification:

- `/dev/start-window?screen=new` na telefonie (390 px) po polsku i `?lang=en`: 2 kolumny, „18+” i pole wyboru w dolnym wierszu, żadna nazwa nie wchodzi pod pole wyboru ani nie łamie się w środku słowa
- `/dev/start-window?screen=new` na laptopie (1536×750) po polsku i `?lang=en`: kolumna 1024 px, 7 × 2 kafelki z ikoną nad nazwą, w tle bez kart głosowania; `?screen=home` i `?screen=signin` jak przed zmianą
- Kliknięcie w kafelek, w jego nazwę, w ikonę i w szare „18+” wybiera kategorię, a w aktywne „18+” przełącza tylko 18+; Tab przechodzi „kategoria → jej 18+”; po „Załóż grę” bez kategorii fokus jest na pierwszym polu kategorii
- `/dev/ui-kitchen-sink` pokazuje wiersze kafelka kategorii i pigułki „18+” we wszystkich stanach
- Karol akceptuje zrzuty (telefon w prawdziwej wielkości, laptop jako całe okno 1:1, po polsku i po angielsku, z kilkoma wybranymi kategoriami i 18+ w jednej), w tym kolory ikon

**Implementation Note**: Po zielonej bramce fazy zatrzymaj się na zrzuty i akceptację Karola, zanim zaczniesz fazę 2.

---

## Phase 2: Test e2e kafelków, reguła i PR

### Overview

Test w przeglądarce sprawdza to, czego nie widać w testach jednostkowych: klikalny kafelek, szare „18+” i to, co formularz wysyła. Dochodzi do tego próbny alarm, reguła dla następnego agenta, PR i zielone CI.

### Changes Required:

#### 1. Test e2e

**File**: `tests/e2e/category-tiles.spec.ts` (nowy), `playwright.config.ts` (`testMatch` projektu `phone`)

**Intent**: Ryzyko: kafelek, w którym kliknięcie w złe miejsce nic nie robi albo robi dwie rzeczy naraz (kliknięcie „18+” przy okazji odznacza kategorię), a formularz wysyła coś innego, niż host widzi. Wyrocznia to decyzje Karola (cały kafelek wybiera, szare „18+” wybiera samą kategorię, aktywne „18+” przełącza samo 18+) i układ A/L4, a nie klasy z `category-tiles.ts`.

**Contract**:
- Wzór i zasady: `context/foundation/test-plan.md` §6.4 (wyrocznia, okno projektu sprawdzone na starcie jak `projectWidth` w `start-screens.spec.ts`, „Spec w oknie telefonu”). Gra w projektach `chromium` (1280×720) i `phone` (390×844). Zalogowany host (`storageState`), ekran po polsku (`locale: "pl-PL"`), nazwy kategorii i słowa wpisane ręcznie.
- Kroki: host otwiera `/`, czeka na wyspę (pierwsze kliknięcie ponawiane `toPass`, jak `english.spec.ts:60`), klika kafelek „Imprezy” poza polem wyboru (np. w ikonę, `click({ position })` na `listitem`): pole „Imprezy” jest zaznaczone. Klika szare „18+” kafelka „Przyszłość”: „Przyszłość” jest zaznaczona, a jej „18+” niezaznaczone. Klika „18+” w „Imprezy”: jego 18+ zaznaczone, „Imprezy” dalej zaznaczone. Wpisuje nick i klika „Załóż grę”.
- Wysyłka: `page.route` na `POST /api/rooms` czyta treść formularza i przerywa żądanie (`abort`), więc żadna gra nie powstaje i budżet gier się nie zmienia. Asercja: `category` to dokładnie `imprezy` i `przyszlosc`, a `adult` to dokładnie `imprezy`.
- Układ: w `chromium` kafelki 1–7 stoją w jednym rzędzie (ta sama górna krawędź), a ósmy niżej; w `phone` po dwa w rzędzie. Strona nie jest szersza od okna (`scrollWidth - clientWidth` równe 0).

#### 2. Próbny alarm

**Intent**: Dowód, że test łapie błąd, dla którego powstał.

**Contract**: Osobny commit, który zdejmuje przepuszczanie stuknięcia z wyłączonej pigułki (usuwa `pointer-events-none` w stanie wyłączonym). Przewidywanie wpisane w opis commita przed pushem i sprawdzone lokalnie, o ile się da (e2e lokalnie odmawia, więc przewidywanie potwierdza CI): w `e2e` czerwony tylko `category-tiles.spec.ts`, w `chromium` i `phone`, na asercji „Przyszłość jest zaznaczona po stuknięciu w jej 18+”, a `ci`, `db` i `smoke` zielone. Potem revert, zielone CI i wpis wyniku w `test-plan.md` §6.4, jak przy poprzednich alarmach.

#### 3. Reguła dla następnego agenta i plan testów

**Files**: `AGENTS.md` („## UI”), `context/foundation/test-plan.md` (§6.4: lista specs i „Spec w oknie telefonu”)

**Intent**: Następny agent, który doda kategorię albo ruszy formularz, nie zgubi ikony ani klikalnego kafelka.

**Contract**: Jedno zdanie w „## UI”: kategorie nowej gry to kafelki z `category-tiles.ts` (mapa ikon i kolorów; nowa kategoria dostaje ikonę i kolor z przechodzących, test pilnuje). Cały kafelek wybiera kategorię przez rozciągniętą etykietę, pole kategorii i pigułka „18+” stoją nad nią, a nazwa pola to sama nazwa kategorii (e2e). Wybór Karola z 02.12.2026. Do tego wpis nowego specu w §6.4.

#### 4. PR

**Intent**: Push gałęzi `category-tiles` (za zgodą Karola), PR do `main`, zielone `ci`, `smoke`, `db`, `e2e`, opis PR z wyborem Karola i wynikiem alarmu. Scala Karol.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi: `npm run lint`
- Typy przechodzą: `npx astro check`
- Testy jednostkowe przechodzą: `npm test`
- Build przechodzi: `npm run build`
- Lista testów e2e zawiera nowy test w obu projektach: `npx playwright test --list`
- Próbny alarm: bez `pointer-events-none` na wyłączonej pigułce nowy test jest czerwony w CI dokładnie tak, jak przewidziano, a po revercie zielony
- CI na PR jest zielone (`ci`, `smoke`, `db`, `e2e`)

#### Manual Verification:

- Po scaleniu i wdrożeniu Karol zakłada grę na produkcji na telefonie i laptopie: kafelki klikają się jak w podglądzie, gra startuje z wybranymi kategoriami

---

## Testing Strategy

### Unit Tests:

- `tests/unit/category-tiles.test.ts`: każda kategoria z `CATEGORIES` ma ikonę, mapa nie ma obcych id, kolory są różne i z listy przechodzących.
- `tests/unit/new-game-form.test.ts` bez zmiany wyroczni: stan startowy, liczba pól, skrót bez nazwy i bez wysyłki.
- `scripts/contrast.mjs` (w `npm run lint`): 14 nowych par ikon na kółku.

### Integration Tests:

- `tests/e2e/category-tiles.spec.ts` w `chromium` i `phone`: kliknięcia w kafelek i w „18+” (decyzja 1), wysłany formularz przechwycony i przerwany, układ 7 × 2 i 2 kolumny, brak poziomego przewijania.
- `tests/e2e/english.spec.ts` dalej zaznacza kategorię po dokładnej angielskiej nazwie i zakłada grę przez formularz.

### Manual Testing Steps:

1. `/dev/start-window?screen=new` na telefonie 390×844 i na laptopie 1536×750, po polsku i `?lang=en`: układ, długie nazwy, tło bez kart.
2. Klikanie kafelka, nazwy, ikony, szarego i aktywnego „18+”, klawiatura (Tab, spacja) i fokus po błędzie.
3. `/dev/ui-kitchen-sink`: wiersze kafelka kategorii i pigułki „18+”.
4. Po wdrożeniu: prawdziwa gra z telefonu i laptopa.

## Performance Considerations

14 ikon lucide to kilka KB w paczce wyspy (import nazwany, reszta biblioteki odpada przy budowaniu). Bez wpływu na czas otwierania strony.

## Migration Notes

Nie dotyczy: bez bazy i bez zmiany tego, co formularz wysyła.

## References

- Wybór Karola i audyt: `context/changes/category-tiles/change.md`
- Makiety galerii 1: scratchpad sesji `762999aa-…\scratchpad\r\` (`gallery.html`, `inject.js`, `icons.mjs`); zrzut angielski z planowania: scratchpad sesji `d3006771-…\scratchpad\r\en-phone-a.png`
- Wzór kafelka wyboru i ramki: `src/components/room/surfaces.ts` (`CHOICE_GRID_TILE`, `TILE_ON_CARD`), plan `context/changes/voting-two-columns/plan.md`
- Geometria tła: `src/components/room/start-backdrop.ts:18-23`
- Formularz: `src/components/room/NewGameForm.tsx:205-250`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Kafelki na ekranie „Nowa gra”

#### Automated

- [x] 1.1 Lint przechodzi z nowymi parami kontrastu: `npm run lint` — 54d89da
- [x] 1.2 Typy przechodzą: `npx astro check` — 54d89da
- [x] 1.3 Testy jednostkowe przechodzą, w tym nowy `tests/unit/category-tiles.test.ts` i bez zmian w wyroczni `tests/unit/new-game-form.test.ts`: `npm test` — 54d89da
- [x] 1.4 Build przechodzi (w nim kontrola, że pytania bazy nie trafiły do `dist/client`): `npm run build` — 54d89da
- [x] 1.5 Lista testów e2e dalej się buduje: `npx playwright test --list` — 54d89da

#### Manual

- [x] 1.6 `/dev/start-window?screen=new` na telefonie (390 px) po polsku i `?lang=en`: 2 kolumny, „18+” i pole wyboru w dolnym wierszu, żadna nazwa nie wchodzi pod pole wyboru ani nie łamie się w środku słowa — 54d89da
- [x] 1.7 `/dev/start-window?screen=new` na laptopie (1536×750) po polsku i `?lang=en`: kolumna 1024 px, 7 × 2 kafelki z ikoną nad nazwą, w tle bez kart głosowania; `?screen=home` i `?screen=signin` jak przed zmianą — 54d89da
- [x] 1.8 Kliknięcie w kafelek, w jego nazwę, w ikonę i w szare „18+” wybiera kategorię, a w aktywne „18+” przełącza tylko 18+; Tab przechodzi „kategoria → jej 18+”; po „Załóż grę” bez kategorii fokus jest na pierwszym polu kategorii — 54d89da
- [x] 1.9 `/dev/ui-kitchen-sink` pokazuje wiersze kafelka kategorii i pigułki „18+” we wszystkich stanach — 54d89da
- [x] 1.10 Karol akceptuje zrzuty (telefon w prawdziwej wielkości, laptop jako całe okno 1:1, po polsku i po angielsku, z kilkoma wybranymi kategoriami i 18+ w jednej), w tym kolory ikon — 54d89da

### Phase 2: Test e2e kafelków, reguła i PR

#### Automated

- [x] 2.1 Lint przechodzi: `npm run lint` — bbf05b3
- [x] 2.2 Typy przechodzą: `npx astro check` — bbf05b3
- [x] 2.3 Testy jednostkowe przechodzą: `npm test` — bbf05b3
- [x] 2.4 Build przechodzi: `npm run build` — bbf05b3
- [x] 2.5 Lista testów e2e zawiera nowy test w obu projektach: `npx playwright test --list` — bbf05b3
- [x] 2.6 Próbny alarm: bez `pointer-events-none` na wyłączonej pigułce nowy test jest czerwony w CI dokładnie tak, jak przewidziano, a po revercie zielony — 4991a3c, revert 92edf6c, §6.4 eb8da6a
- [ ] 2.7 CI na PR jest zielone (`ci`, `smoke`, `db`, `e2e`)

#### Manual

- [ ] 2.8 Po scaleniu i wdrożeniu Karol zakłada grę na produkcji na telefonie i laptopie: kafelki klikają się jak w podglądzie, gra startuje z wybranymi kategoriami
