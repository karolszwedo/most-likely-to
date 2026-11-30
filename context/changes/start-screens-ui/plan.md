# Ekrany startowe z dużym logo i żywym tłem (start-screens-ui) Implementation Plan

## Overview

Strona główna i pozostałe ekrany startowe są dziś puste po bokach i nic się na nich nie dzieje (Karol, 28.11.2026). Zmiana
daje czterem ekranom startowym jedną wspólną ramę wybraną w galeriach 1 i 2. Ta rama to duże logo „Most Likely To” w
kolorach graczy, które lekko się buja, i żywe tło: pytajniki, karta pytania z zaznaczeniem osoby (raz z lewej, raz z
prawej) i co jakiś czas jedna emotka lecąca od dołu. Na telefonie są słabe pytajniki i jeden dymek z przykładowym
pytaniem pod treścią. Mały napis z nazwą gry w pasku znika tam, gdzie stoi duże logo. Treść stron (formularze, karty)
się nie zmienia.

**Decyzje (2026-11-28):**

- **Karol** (`change.md`, galerie 1 i 2):
  1. Logo D: nazwa w kolorach graczy, duża, buja się. Tło na komputerze: karta pytania z wariantu 8, pytajniki z
     wariantu 2, co jakiś czas jedna emotka od dołu („ale nie za dużo”). Dodatek X („Jak grać”) odrzucony.
  2. Układ na komputerze: **R3**, czyli karta na zmianę z lewej i z prawej, pytajniki po obu stronach.
  3. Telefon: **P1**, czyli pytajniki i logo, a pod treścią jeden dymek z pytaniem, który co chwilę się zmienia.
  4. Logo na „Nowej grze” **zostaje, tej samej wielkości co na pozostałych ekranach startowych**.
  5. Mały napis z nazwą gry w pasku **znika wszędzie tam, gdzie stoi duże logo** („trochę dziwnie, żeby były 2 obok
     siebie”).
  6. Złożoność MEDIUM, 0 pytań merytorycznych, fazy 1–3 jak niżej (zatwierdzone przy planie).
- **Sesja** (technika, Karol przyjął „technikę rozstrzygam sam”):
  1. **Na `/j/` rama tylko przy pierwszej wizycie**, czyli tam, gdzie dziś stoi `GameIntro` („Dołącz do gry”, „Poproś o
     wejście”, także z pytaniem „To ty?”). Ekran czekania, ekran po „Odrzuć” i komunikaty zostają bez zmian. Wynika
     to z reguły join-page-ui („waiting screen shows nothing of the game”, `LinkScreen.astro:13-15`), a pilnuje
     tego `tests/e2e/latecomer.spec.ts:92`.
  2. **Ruch tylko w CSS, bez wyspy React i bez skryptu.** Na tych ekranach przełącznik języka przeładowuje stronę
     (`LanguageSwitch.tsx:79-91`), więc tło jest zwykłym HTML-em z serwera. Telefon nie dostaje nowego JS
     (pomiar G z 27.11, `context/archive/2026-11-27-phone-load-speed/`). Karta, dymek i emotki chodzą w stałym cyklu
     kilku pytań i pozycji z modułu danych, nie losowo jak w makiecie.
  3. **Karta pytania od `xl` (1280 px).** Między `lg` a `xl` bok ma 256–384 px, a karta 288–300 px, więc nie mieści się
     obok kolumny 512 px. Tam stoją tylko pytajniki i emotki. Poniżej `lg` układ jest telefonowy (AGENTS.md, UI).
  4. **Przykładowe pytania, imiona i etykieta karty tylko w słownikach** (nowy obszar `start`). Każde pytanie jest całym
     zdaniem z „…” i „?”, nigdy importem z `src/data/`. Inaczej `scripts/check-client-questions.mjs` uzna je za
     pytanie bazy, bo słowniki trafiają do `dist/client`. W wersji angielskiej karta ma angielskie imiona.
  5. **Logo czyta się jako tekst „Most Likely To”** (z prawdziwymi spacjami między słowami), nie jest ukryte przed
     czytnikiem. Po zniknięciu napisu z paska to ono niesie nazwę gry. Tło i dymek są `aria-hidden`.
  6. **Nowy podgląd `/dev/start-window`** (`?screen=home|new|signin`, `?lang=en|xx`) daje całe okno `/` i
     `/auth/signin`. `/j/` ma już `/dev/link-window`. Dziś brakuje podglądu całego okna tych ekranów, a `?lang=xx`
     działa tylko pod `/dev/`.
  7. **Test e2e** sprawdza, że przy ograniczonym ruchu nic się nie rusza, że tło jest ukryte przed czytnikiem i nie
     zasłania formularza, oraz że pasek przy logo nie ma napisu. Ma próbny alarm. Testów zrzutów dalej brak.
     Bramką wyglądu są zrzuty dla Karola.

## Current State Analysis

- **`/` niezalogowany**: `index.astro:46-67` renderuje `AppHeader` i `<main class="mx-auto … max-w-lg …">`, a w nim
  `Landing.astro`, czyli `GameIntro` (h1 „Kto z nas najprawdopodobniej…?” w `text-3xl`, `GameIntro.astro:18`), przycisk
  logowania, linijkę o linku i slot z `HomeScreenHint`.
- **`/` zalogowany („Nowa gra”)**: ten sam `main`, w nim `OpenRoomNotice`, `RoomCard` z h1 „Nowa gra” (e2e szuka go po
  roli: `tests/e2e/english.spec.ts:59`), `HostGamesLink` i `HomeScreenHint`.
- **`/auth/signin`**: bez `AppHeader`, sam przełącznik języka w rogu (`signin.astro:19-21`). `main` ma `bg-background`
  (`signin.astro:22`), które przykryłoby tło.
- **`/j/<kod>`**: `j/[token].astro:113-118` renderuje `AppHeader` i `LinkScreen`. `GameIntro titleAs="p"` stoi tylko
  przy pierwszej wizycie (`LinkScreen.astro:34-35, 39`, warunek `firstVisit` liczony w samym komponencie).
- **Pasek**: `AppHeader.astro:36-45` pokazuje nazwę gry (`t.host.header.gameName`) jako link do `/` (host) albo zwykły
  tekst (gość), a obok `HeaderActions` w `justify-between`. Żaden test nie sprawdza tej nazwy.
- **Ruch w grze**: tylko CSS. Klasy `tw-animate-css` są zebrane w `reveal-motion.ts`, a jedyny własny keyframe to
  `--animate-emote-rise` w `@theme` (`global.css:190-211`). JS nigdzie nie czyta `prefers-reduced-motion`.
  `tw-animate-css` ma `delay-*` i `fill-mode-*` (opóźnienie i wypełnienie animacji), ale nie ma `duration-*` dla
  animacji (Tailwind ustawia nim tylko czas przejścia).
- **Kolory graczy**: `--chart-1…20` w `.dark` (`global.css:99-118`), każdy ≥ 3:1 do `--background` i `--card`
  (`scripts/contrast.mjs:66-67`). Klasy w `chart-colors.ts` (`SLICE_DOTS` to `bg-chart-N`).
- **Pilnujące skrypty**:
  - `scripts/ui-literals.mjs` sprawdza `src/components/room/*` (bez rekurencji, a podkatalog wywali `EISDIR`),
    `index.astro`, `signin.astro`, `j/[token].astro` i podglądy `/dev`. Zabrania hex, `oklch(`, `rgb(`, wartości
    `-[Npx]`/`-[Nrem]` i klas palety.
  - `scripts/ui-text.mjs` nie przepuszcza polskiej litery poza słownikami.
  - `tests/unit/i18n.test.ts:189-222` wymaga, żeby liść słownika był napisem albo funkcją (bez tablic), żeby klucze w
    PL i EN były te same, a angielski tekst nie miał `'`, `"` ani `...`.

## Desired End State

Na `/` (przed i po zalogowaniu), `/auth/signin` i przy pierwszej wizycie na `/j/<kod>` nad treścią stoi duże logo w
kolorach graczy, a za treścią żywe tło. Na laptopie od 1280 px karta pytania wyskakuje na zmianę z lewej i z prawej, a
pytajniki unoszą się po obu stronach. Co kilka sekund jedna emotka leci od dołu po bokach, najwyżej około trzech
naraz. Na telefonie słabe pytajniki stoją za treścią, a pod treścią zmienia się jeden dymek z pytaniem. W pasku tych
ekranów nie ma małego napisu z nazwą gry, są tylko „Wyloguj” (host) i przełącznik języka. Przy wyłączonym ruchu w
systemie wszystko stoi: logo, pytajniki, jedna karta z zaznaczeniem i jeden dymek. Formularze działają jak dziś, tło
nie przyjmuje kliknięć i czytnik go nie widzi. Teksty tła są w obu językach.

Weryfikacja: bramka (`npm run lint`, `npx astro check`, `npm test`, `npm run build`), nowy test e2e w CI z próbnym
alarmem, zrzuty dla Karola (laptop w skali 1:1, telefon w prawdziwej wielkości) z `/dev/start-window` i `/dev/link-window`
w obu językach oraz przegląd `?lang=xx`.

### Key Discoveries:

- `LinkScreen.astro:34-35` liczy `firstVisit` w samym komponencie. Strona `j/[token].astro` i `/dev/link-window`
  potrzebują go też dla paska i tła, więc warunek przenosi się do `link-page.ts` jako jedna funkcja.
- `tests/e2e/latecomer.spec.ts:92` (`getByText(/Kto z nas najprawdopodobniej/)` ma 0 trafień na ekranie czekania) już
  pilnuje, żeby karta tła z etykietą „Kto z nas najprawdopodobniej…” nie trafiła na ekran czekania.
- `scripts/check-client-questions.mjs:55` liczy trafienie tylko wtedy, gdy kawałek pliku jest **dokładnie** tekstem bazy.
  Całe zdanie „…zasnąłby na własnej imprezie?” jest bezpieczne (wzór: `GAME_TEASER`, `src/lib/i18n/pl/link.ts:8`), a
  samo zakończenie sklejane w kodzie już nie.
- Tailwind 4.3 ma przestrzeń `--text-shadow-*` w `@theme`, więc cień liter logo może być tokenem
  (`text-shadow-logo`), nie literałem w widoku.
- `/dev/room-states` renderuje prawdziwy `Landing` (`room-states.astro:1303-1321`), ale ręczne kopie karty `/j/`
  (`:1615, 1678, 1740, 3656, 3672`) i „Nowej gry” (`:1329-1499`). Kopie trzeba uzupełnić o logo ręcznie.
- Projekt `phone` w `playwright.config.ts:47-52` wybiera spec po nazwie (`testMatch`), a `chromium` to Desktop Chrome
  1280 × 720, więc karta (`xl`) jest w kadrze testu.

## What We're NOT Doing

- Rama na `/j/` poza pierwszą wizytą: ekran czekania, ekran po „Odrzuć”, „Ten link nie działa”, „Ta gra już się
  skończyła”, błąd. Nie dostają też innych ekranów (`/gry`, `/gry/<id>`, `/r/<id>`), które zachowują napis w pasku.
- Wyspa React, skrypt w przeglądarce, losowanie pozycji czy pytań, wstrzymywanie przy ukrytej karcie. Przeglądarka sama
  dławi animacje CSS w tle.
- Dodatek X („Jak grać”) i zmiana tekstów `GameIntro` (tytuł i zdanie zostają, zmienia się tylko wielkość tytułu).
- Pytania z bazy w tle, w żadnej postaci. Karta niczego nie wysyła i nie pokazuje prawdziwych graczy (zasada
  anonimowości: to ozdoba).
- Link do `/` w logo. Host zalogowany na cudzym `/j/` przy pierwszej wizycie traci link w pasku. To rzadki przypadek, a
  logo nie staje się drugim przyciskiem.
- Zmiana karty podglądu linku (Open Graph), `<title>`, ikony gry i manifestu.
- Testy zrzutów (test-plan §7) i nowe wiersze `PAIRS`. Litery logo w `chart-*` na `background` są już sprawdzane na 3:1,
  a to próg dla dużego tekstu.

## Implementation Approach

Trzy nowe kawałki w `src/components/room/` (pliki płasko, bez podkatalogu, bo `ui-literals` czyta katalog bez rekurencji):

- `GameLogo.astro` to samo logo;
- `StartBackdrop.astro` to stała warstwa tła za treścią: pytajniki, karta, emotki;
- `StartBubble.astro` to dymek telefonu w przepływie strony, poniżej `lg`.

Pozycje, wielkości, kolory, opóźnienia i emoji leżą w jednym module danych `start-backdrop.ts` (wzór:
`reveal-motion.ts`), jako całe nazwy klas ze skali Tailwinda i tokenów. Keyframes to `--animate-*` w `@theme`
(`global.css`), jak `emote-rise`. Każdy ruch idzie przez `motion-safe:`, a stan stojący ustawia `motion-reduce:`.
Teksty tła są w nowym obszarze słownika `start`. Strony same wstawiają logo, tło i dymek. Pasek dostaje prop, który
chowa nazwę gry. Faza 1 daje logo i pasek (już widoczne na zrzutach), faza 2 tło, a faza 3 test, regułę i ostateczne
zrzuty.

## Critical Implementation Details

- **Cykl bez JS:** karta, dymek i emotki to po kilka egzemplarzy w DOM. Każdy ma tę samą animację o okresie
  `liczba egzemplarzy × odstęp` i własne opóźnienie `delay-*` (z `fill-mode-both`, więc przed swoją kolejką jest
  niewidoczny). Procenty keyframe'ów zależą od liczby egzemplarzy, więc oba miejsca nazywa jeden komentarz. Tempo jest
  jak w makiecie (`round2.js`): karta co około 6,4 s, widoczna około 4,6 s, zaznaczenie po około 1,4 s; dymek co około
  3,8 s; emotka co 3–5 s, lot około 10 s.
- **Tylko `transform` i `opacity`:** zaznaczenie osoby to obwódka w osobnym elemencie, która się pojawia. W makiecie
  był animowany `box-shadow`, ale wtedy telefon i laptop nie przerysowują warstwy w kółko.
- **Warstwa tła** stoi za `header` i `main` (np. `fixed inset-0 -z-10 pointer-events-none`). Nie przyjmuje kliknięć i
  nie wychodzi poza okno (`overflow-hidden`). Na `/auth/signin` znika `bg-background` z `main`, bo tło `body` i tak
  daje kolor.

## Faza 1: Logo i pasek

### Overview

Logo na czterech ekranach, pasek bez małego napisu tam, gdzie stoi logo, mniejszy tytuł pod logo i podgląd całego
okna `/dev/start-window`. Po tej fazie ekran ma już nowy kształt, jeszcze bez tła.

### Changes Required:

#### 1. Logo

**File**: `src/components/room/GameLogo.astro` (nowy), `src/styles/global.css`

**Intent**: Logo D z makiety. Trzy słowa nazwy gry, każde w innym kolorze gracza (jak w makiecie `--chart-2`,
`--chart-1`, `--chart-4`), z cieniem liter, lekko przechylone. Słowa bujają się z przesunięciem w czasie tylko pod
`motion-safe:`. Jedna wielkość na wszystkich czterech ekranach (osobna dla telefonu i od `lg`). Karol wybiera ją na
zrzutach z dwóch wariantów. Na laptopie logo może być szersze niż kolumna 512 px, wyśrodkowane nad nią, jak w makiecie.
Na telefonie mieści się w szerokości ekranu.

**Contract**:

- Tekst z `t.host.header.gameName`, dzielony na słowa w kodzie.
- `textContent` całego logo to „Most Likely To” z prawdziwymi spacjami. Logo nie jest nagłówkiem i nie jest
  `aria-hidden`.
- Nowe tokeny w `@theme`: `--animate-logo-bob` (keyframe przesunięcia o kilka px w pionie, `alternate infinite`),
  `--text-shadow-logo` i wielkość logo jako `--text-*`, jeśli skala Tailwinda nie trafia w wybraną.
- Klasy tylko ze skali i z tokenów (`-rotate-3`, `delay-*`), bez wartości dowolnych.

#### 2. Pasek bez napisu

**File**: `src/components/room/AppHeader.astro`

**Intent**: Gdy strona pokazuje duże logo, pasek pomija nazwę gry, a „Wyloguj” i przełącznik języka zostają z prawej.

**Contract**: Nowy prop `logo?: boolean` (domyślnie `false`), z komentarzem o decyzji Karola z 28.11. Przy `logo`
wiersz ma `justify-end`, a nazwy gry nie ma w DOM. Reszta propów i wyglądu bez zmian.

#### 3. Warunek pierwszej wizyty w jednym miejscu

**File**: `src/components/room/link-page.ts`, `src/components/room/LinkScreen.astro`

**Intent**: Strona `/j/`, jej podgląd i `LinkScreen` pytają o pierwszą wizytę tą samą funkcją.

**Contract**: `export function firstVisit(view: LinkView): boolean`, z tą samą logiką co dziś w
`LinkScreen.astro:34-35`. `LinkScreen` jej używa.

#### 4. Logo na ekranach

**File**: `src/components/room/Landing.astro`, `src/components/room/LinkScreen.astro`, `src/pages/index.astro`,
`src/pages/auth/signin.astro`, `src/pages/j/[token].astro`, `src/components/room/GameIntro.astro`

**Intent**: Logo stoi nad treścią każdego ekranu startowego, a pasek tych ekranów nie ma napisu.

**Contract**:

- `Landing` ma logo nad `GameIntro`.
- `LinkScreen` ma logo nad `GameIntro` tylko przy `firstVisit`.
- `index.astro` w gałęzi zalogowanej ma logo przed `OpenRoomNotice` i kartą i przekazuje `<AppHeader logo />` w obu
  gałęziach.
- `j/[token].astro` daje `<AppHeader logo={firstVisit(view)} …>`.
- `signin.astro`: `main` bez `bg-background`, w kolumnie logo nad `SignInCard`.
- Tytuł `GameIntro` jest mniejszy, jak w makiecie D: z `text-3xl` mniej więcej na `text-xl lg:text-2xl`.
- h1 każdej strony zostaje tym samym elementem co dziś („Nowa gra”, „Dołącz do gry”, tytuł karty logowania, tytuł
  `GameIntro` na `/`).

#### 5. Słownik

**File**: `src/lib/i18n/pl/*`, `src/lib/i18n/en/*`

**Intent**: Faza 1 nie dodaje tekstów (logo bierze istniejący `gameName`). Jeśli dojdzie jakiś tekst (np. komentarz dla
czytnika), to w obu słownikach.

**Contract**: Bez zmian albo te same klucze w PL i EN (`tests/unit/i18n.test.ts:198-200`).

#### 6. Podgląd całego okna

**File**: `src/pages/dev/start-window.astro` (nowy), `src/pages/dev/link-window.astro`,
`src/pages/dev/room-states.astro`, `scripts/ui-literals.mjs`

**Intent**: Całe okno ekranów startowych do zrzutów i do sprawdzenia `?lang=en|xx`. Kopie w `/dev/room-states`
odpowiadają prawdziwym ekranom.

**Contract**:

- `/dev/start-window?screen=home|new|signin` (wzór i strona z listą: `/dev/link-window`, poza dev 404) renderuje
  prawdziwy `Layout`, `AppHeader` (`signedIn` według ekranu, `logo`) i treść:
  - `home`: `Landing`;
  - `new`: `RoomCard` z `NewGameForm preview` i `HostGamesLink`, jak w `room-states.astro:1325-1335`;
  - `signin`: rama `signin.astro` z `SignInCard` i `SignInForm` w trybie podglądu, jak w ui-kitchen-sink.
- `/dev/link-window` daje `logo={firstVisit(sample.view)}`.
- Ręczne kopie karty `/j/` i „Nowej gry” w `room-states` dostają logo.
- `start-window.astro` trafia na listę `VIEWS` w `scripts/ui-literals.mjs`.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi (literały, polskie litery, kontrast): `npm run lint`
- Typy i słowniki przechodzą: `npx astro check`
- Testy jednostkowe przechodzą: `npm test`
- Build przechodzi, z kontrolą pytań w `dist/client` i fontów: `npm run build`

#### Manual Verification:

- Zrzuty dla Karola pokazują logo na czterech ekranach w dwóch wariantach wielkości, a Karol wybiera jeden (strona HTML
  „Co oceniasz” w jego Chrome; laptop jako całe okno 1:1, telefon w prawdziwej wielkości)
- Pasek na `/` i na `/j/` przy pierwszej wizycie nie ma napisu, a na ekranie czekania `/j/` i na `/gry` napis zostaje
  (na `/` u gościa i u hosta)
- `?lang=xx` na `/dev/start-window` i `/dev/link-window` nie pokazuje tekstu bez `⟦…⟧`, a `?lang=en` mieści się w
  układzie
- Przy wyłączonym ruchu w systemie (Chrome DevTools, „prefers-reduced-motion: reduce”) logo stoi

**Implementation Note**: Po zielonej bramce zatrzymaj się na zrzuty i wybór wielkości logo przez Karola, zanim zaczniesz
fazę 2.

---

## Faza 2: Żywe tło

### Overview

Tło za treścią na czterech ekranach i dymek pod treścią na telefonie, z tekstami w obu słownikach. Bez ruchu w systemie
wszystko stoi.

### Changes Required:

#### 1. Teksty tła

**File**: `src/lib/i18n/pl/start.ts`, `src/lib/i18n/en/start.ts` (nowe), `src/lib/i18n/pl/index.ts`,
`src/lib/i18n/en/index.ts`

**Intent**: Wszystko, co tło i dymek piszą, pochodzi ze słownika. Są to etykieta karty („Kto z nas
najprawdopodobniej…” / „Who’s most likely to…”), około 6 przykładowych pytań i około 6 imion przykładowych graczy (w
EN imiona angielskie).

**Contract**:

- Obszar `start` dopisany do obu indeksów według wzoru z `en/pages.ts:4`.
- Liście to napisy w obiektach z kluczami (np. `questions.q1…q6`, `nicks.n1…n6`), nie tablice.
- Każde pytanie jest całym zdaniem z „…” na początku i „?” na końcu, napisanym ręcznie, nigdy importem z `src/data/`.
- W EN bez `'`, `"` i `...` (używamy `’` i `…`).
- Komentarz w nagłówku pliku podaje powód (lessons.md: pytania tylko po stronie serwera, `check-client-questions.mjs`).

#### 2. Dane i ruch tła

**File**: `src/components/room/start-backdrop.ts` (nowy), `src/styles/global.css`

**Intent**: W jednym module stoi, gdzie co jest, jak duże, w jakim kolorze i kiedy wchodzi. Ruch to kilka keyframe'ów
w `@theme`.

**Contract**:

- Pozycje pytajników według makiety (`round2.js`: `RIGHT` i `LEFT_FREE` na laptopie po obu stronach, `PHONE` na
  telefonie), ze skali Tailwinda (ułamki `left-3/4`, `top-1/12`, odstępy, `text-6xl…9xl`, `opacity-*`).
- Kolory to całe klasy `text-chart-N` / `bg-chart-N`.
- 6 kart: pytanie, 4 imiona i jedno zaznaczone. Pozycje na zmianę `left-*`/`right-*`, różne `top-*` i lekki obrót.
- Około 8 emoji z makiety na zmianę z lewej i z prawej strony.
- 6 dymków.
- Opóźnienia jako `delay-*`.
- Tokeny w `@theme`: `--animate-start-float` (bujanie pytajników, 2–3 prędkości jako osobne tokeny, bo
  `tw-animate-css` nie ma `duration-*` dla animacji), `--animate-start-card`, `--animate-start-mark`,
  `--animate-start-emote` i `--animate-start-bubble`. Każdy ma komentarz z okresem i liczbą egzemplarzy.

#### 3. Warstwa tła

**File**: `src/components/room/StartBackdrop.astro` (nowy)

**Intent**: Stała warstwa za treścią. Od `lg` pytajniki po obu stronach i emotki od dołu po bokach. Od `xl` karta
pytania na zmianę z lewej i z prawej (R3). Poniżej `lg` same słabe pytajniki.

**Contract**:

- Jeden korzeń: `aria-hidden="true"`, `pointer-events-none`, `fixed inset-0 -z-10 overflow-hidden`.
- Karta zbudowana z powierzchni gry (`SURFACE` / `TILE` z `surfaces.ts`, kropki `SLICE_DOTS`). To nie jest kopia
  `RoundVoting` i nie ma pól formularza ani przycisków. Kółko wyboru to zwykły element.
- Pod `motion-reduce:` widać pierwszą kartę z lewej z zaznaczeniem na stałe, reszta kart i wszystkie emotki są
  `motion-reduce:hidden`, a pytajniki stoją.
- Ruch tylko w klasach `motion-safe:`.

#### 4. Dymek telefonu

**File**: `src/components/room/StartBubble.astro` (nowy)

**Intent**: Pod treścią strony (w przepływie, nie `fixed`) jeden dymek z kolorową kropką i przykładowym pytaniem
zmienia się co kilka sekund (P1). Tylko poniżej `lg`.

**Contract**:

- `lg:hidden` i `aria-hidden="true"`.
- 6 dymków w jednym miejscu, każdy z `--animate-start-bubble` i własnym `delay-*`.
- Pod `motion-reduce:` widać pierwszy, reszta jest `hidden`.

#### 5. Tło na ekranach

**File**: `src/pages/index.astro`, `src/pages/auth/signin.astro`, `src/pages/j/[token].astro`,
`src/components/room/LinkScreen.astro`, `src/components/room/Landing.astro`, `src/pages/dev/start-window.astro`,
`src/pages/dev/link-window.astro`

**Intent**: Tło i dymek stoją tam, gdzie logo, i nigdzie więcej.

**Contract**:

- `<StartBackdrop />` raz na stronę: w `index.astro` w obu gałęziach, w `signin.astro`, w `j/[token].astro` i w
  `link-window` tylko przy `firstVisit(view)`, w `start-window` na każdym ekranie.
- `<StartBubble />` na końcu treści: w `Landing` po slocie, w `LinkScreen` przy `firstVisit` po karcie, w `index.astro`
  po `HostGamesLink`/`HomeScreenHint`, w `signin.astro` pod kartą.
- `/dev/room-states` nie dostaje stałej warstwy.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi (literały, polskie litery, kontrast): `npm run lint`
- Typy i słowniki przechodzą: `npx astro check`
- Testy jednostkowe przechodzą, w tym te same klucze PL/EN: `npm test`
- Build przechodzi, a przykładowe pytania nie są trafieniem kontroli bazy: `npm run build`

#### Manual Verification:

- Zrzuty dla Karola pokazują R3 i P1 na czterech ekranach, a Karol akceptuje wygląd i tempo albo zgłasza poprawki
  (laptop 1:1 przy około 1280 i około 1536 px, telefon 390 px; poprawki w rodzaju „wolniej”, „rzadziej”)
- Przy 1024–1279 px karta się nie pokazuje, a pytajniki i emotki nie wchodzą na kolumnę 512 px
- Przy wyłączonym ruchu w systemie wszystko stoi: jedna karta z zaznaczeniem, jeden dymek, bez emotek
- Formularze działają, a kliknięcie w miejsce tła nie trafia w tło (logowanie, „Dołącz”, „Nowa gra”)
- Ekran czekania `/j/` i komunikaty linku nie mają ani logo, ani tła

**Implementation Note**: Po zielonej bramce zatrzymaj się na zrzuty i akceptację Karola, zanim zaczniesz fazę 3.

---

## Faza 3: Testy, reguła i zrzuty

### Overview

Test e2e pilnuje zasad ruchu i paska, reguła w `AGENTS.md` mówi następnemu agentowi, jak używać ramy, a ostateczne
zrzuty pokazują oba języki.

### Changes Required:

#### 1. Test e2e

**File**: `tests/e2e/start-screens.spec.ts` (nowy), `playwright.config.ts`

**Intent**: Pilnuje trzech rzeczy:

- przy `reducedMotion: "reduce"` w ramie nie gra żadna animacja, a bez tego gra co najmniej jedna;
- tło jest ukryte przed czytnikiem, a formularz da się wypełnić;
- pasek przy logo nie ma nazwy gry, a logo czyta się jako „Most Likely To”.

**Contract**:

- Przed napisaniem przeczytaj `context/foundation/test-plan.md` §6.4 i stosuj jego wzory.
- `/auth/signin` bez sesji (pusty `storageState`): `document.getAnimations()` w obrębie tła i logo, z
  `page.emulateMedia({ reducedMotion })`. Korzeń tła ma `aria-hidden="true"`, pole „E-mail” da się wypełnić.
- `/` z sesją: `getByRole("banner")` nie zawiera nazwy gry, a logo ma tekst „Most Likely To”.
- Ekran czekania dalej pilnuje `latecomer.spec.ts:92`.
- Dopisz `start-screens` do `testMatch` projektu `phone`.
- Próbny alarm: usunięcie `motion-safe:` z jednej klasy daje czerwony test. Zapisz to w osobnym commicie i cofnij go
  revertem, według wzoru z `live-regions-on-lang-switch`.

#### 2. Reguła i plan testów

**File**: `AGENTS.md` („## UI”), `context/foundation/test-plan.md` (jeśli §6.4 każe dopisać nowy spec)

**Intent**: Następny agent wie, że ekrany startowe mają wspólną ramę i skąd biorą się jej teksty.

**Contract**: Jeden punkt w „## UI” mówi:

- ekrany startowe (`/`, `/auth/signin`, `/j/` przy pierwszej wizycie) mają wspólną ramę: `GameLogo`, `StartBackdrop`
  i na telefonie `StartBubble`;
- pasek przy logo idzie bez nazwy gry (`AppHeader logo`);
- teksty tła są tylko w słowniku `start`, całymi zdaniami i nigdy z bazy;
- pozycje i tempo są w `start-backdrop.ts`;
- nie ma ramy na ekranie czekania i przy komunikatach.

#### 3. Ostateczne zrzuty

**File**: brak (zrzuty w scratchpadzie, strona „Co oceniasz” w Chrome Karola)

**Intent**: Karol widzi cztery ekrany po polsku i po angielsku na laptopie i telefonie i akceptuje całość przed PR.

**Contract**: Zrzuty w headless Chrome z `/dev/start-window` i `/dev/link-window` z `?lang=en`. Bez wpisywania czegokolwiek
w pola logowania.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi: `npm run lint`
- Typy przechodzą: `npx astro check`
- Testy jednostkowe przechodzą: `npm test`
- Build przechodzi: `npm run build`
- Lista testów e2e zawiera nowy spec w projektach `chromium` i `phone`: `npx playwright test --list`
- Próbny alarm: z usuniętym `motion-safe:` nowy test jest czerwony w CI, po revercie zielony
- CI na PR jest zielone (`ci`, `smoke`, `db`, `e2e`)

#### Manual Verification:

- Karol akceptuje zrzuty czterech ekranów po polsku i po angielsku (laptop 1:1, telefon w prawdziwej wielkości)
- Po scaleniu i wdrożeniu Karol widzi logo i tło na `/` i `/auth/signin` na produkcji na laptopie i telefonie

**Implementation Note**: Zmiana dotyka `src/pages/j/` i `tests/`, więc idzie tylko przez PR i jest scalana tylko na
zielonym CI (AGENTS.md). `git push` wymaga pytania.

---

## Testing Strategy

### Unit Tests:

- Bez nowych testów jednostkowych (Astro nie ma tu renderu w testach). `tests/unit/i18n.test.ts` sprawdza obszar
  `start`: te same klucze, niepuste angielskie teksty i angielską interpunkcję.

### Integration Tests:

- `tests/e2e/start-screens.spec.ts` (Desktop Chrome 1280 × 720 i telefon 390 × 844) sprawdza ruch i jego brak, ukrycie
  tła, działający formularz oraz pasek bez napisu przy logo.
- Istniejące e2e pilnują, że h1 kart się nie zmienił (`english.spec.ts:59, 77`, `support/room.ts`), a ekran
  czekania nie pokazuje nic z gry (`latecomer.spec.ts:92`).

### Manual Testing Steps:

1. `/dev/start-window?screen=home`, `?screen=new` i `?screen=signin` na laptopie (około 1280 i 1536 px) oraz na
   telefonie (390 px), także z `&lang=en` i `&lang=xx`.
2. `/dev/link-window?state=join`, `?state=request` i `?state=join-taken` (rama jest), a `?state=waiting`,
   `?state=closed` i `?state=unknown` (ramy nie ma, napis w pasku jest).
3. Każdy z nich z „prefers-reduced-motion: reduce” w DevTools: wszystko stoi.
4. Okno 1100 px: bez karty, a pytajniki nie wchodzą na kolumnę.

## Performance Considerations

Bez nowego JS. Ruch to animacje CSS samych `transform` i `opacity` na kilkudziesięciu elementach, więc idą na
kompozytorze. Przeglądarka dławi je w ukrytej karcie. Na telefonie warstwa ma tylko kilka pytajników i jeden dymek.
Słownik `start` dokłada do paczki słowników kilkanaście krótkich tekstów.

## Migration Notes

Bez migracji i bez zmian bazy. Wycofanie to revert PR.

## References

- Zmiana i wybory Karola: `context/changes/start-screens-ui/change.md`
- Makiety (scratchpad poprzedniej sesji, poza repo): `…\6ea3a882-…\scratchpad\gallery\round2.js` (R3, P1, logo, tempo),
  `variants.js` (logo D, tła 2, 7, 8)
- Wzór modułu ruchu: `src/components/room/reveal-motion.ts`, keyframe w `@theme`: `src/styles/global.css:190-211`
- Wzór podglądu całego okna: `src/pages/dev/link-window.astro:95-135`
- Pierwsza wizyta na `/j/`: `src/components/room/LinkScreen.astro:13-15, 34-39`
- Kontrola pytań w kliencie: `scripts/check-client-questions.mjs:21-70`; zdania wzorcowe: `src/lib/i18n/pl/link.ts:4-9`
- Archiwum podobnej zmiany UI z galerią: `context/archive/2026-11-15-reveal-ui/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Logo i pasek

#### Automated

- [x] 1.1 Lint przechodzi (literały, polskie litery, kontrast): `npm run lint` — 422bf4c
- [x] 1.2 Typy i słowniki przechodzą: `npx astro check` — 422bf4c
- [x] 1.3 Testy jednostkowe przechodzą: `npm test` — 422bf4c
- [x] 1.4 Build przechodzi, z kontrolą pytań w `dist/client` i fontów: `npm run build` — 422bf4c

#### Manual

- [x] 1.5 Zrzuty dla Karola pokazują logo na czterech ekranach w dwóch wariantach wielkości, a Karol wybiera jeden — 422bf4c
- [x] 1.6 Pasek na `/` i na `/j/` przy pierwszej wizycie nie ma napisu, a na ekranie czekania `/j/` i na `/gry` napis zostaje — 422bf4c
- [x] 1.7 `?lang=xx` na `/dev/start-window` i `/dev/link-window` nie pokazuje tekstu bez `⟦…⟧`, a `?lang=en` mieści się w układzie — 422bf4c
- [x] 1.8 Przy wyłączonym ruchu w systemie logo stoi — 422bf4c

### Phase 2: Żywe tło

#### Automated

- [x] 2.1 Lint przechodzi (literały, polskie litery, kontrast): `npm run lint` — b1ae48d
- [x] 2.2 Typy i słowniki przechodzą: `npx astro check` — b1ae48d
- [x] 2.3 Testy jednostkowe przechodzą, w tym te same klucze PL/EN: `npm test` — b1ae48d
- [x] 2.4 Build przechodzi, a przykładowe pytania nie są trafieniem kontroli bazy: `npm run build` — b1ae48d

#### Manual

- [x] 2.5 Zrzuty dla Karola pokazują R3 i P1 na czterech ekranach, a Karol akceptuje wygląd i tempo albo zgłasza poprawki — b1ae48d
- [x] 2.6 Przy 1024–1279 px karta się nie pokazuje, a pytajniki i emotki nie wchodzą na kolumnę 512 px — b1ae48d
- [x] 2.7 Przy wyłączonym ruchu w systemie wszystko stoi: jedna karta z zaznaczeniem, jeden dymek, bez emotek — b1ae48d
- [x] 2.8 Formularze działają, a kliknięcie w miejsce tła nie trafia w tło — b1ae48d
- [x] 2.9 Ekran czekania `/j/` i komunikaty linku nie mają ani logo, ani tła — b1ae48d

### Phase 3: Testy, reguła i zrzuty

#### Automated

- [x] 3.1 Lint przechodzi: `npm run lint` — 6d18f2f
- [x] 3.2 Typy przechodzą: `npx astro check` — 6d18f2f
- [x] 3.3 Testy jednostkowe przechodzą: `npm test` — 6d18f2f
- [x] 3.4 Build przechodzi: `npm run build` — 6d18f2f
- [x] 3.5 Lista testów e2e zawiera nowy spec w projektach `chromium` i `phone`: `npx playwright test --list` — 6d18f2f
- [x] 3.6 Próbny alarm: z usuniętym `motion-safe:` nowy test jest czerwony w CI, po revercie zielony — 0d3cf95, revert 8ead4c7, §6.4 5937ef8
- [x] 3.7 CI na PR jest zielone (`ci`, `smoke`, `db`, `e2e`) — 5937ef8

#### Manual

- [x] 3.8 Karol akceptuje zrzuty czterech ekranów po polsku i po angielsku — 6d18f2f
- [x] 3.9 Po scaleniu i wdrożeniu Karol widzi logo i tło na `/` i `/auth/signin` na produkcji na laptopie i telefonie — 27845d5 (Karol 2026-11-30: „nie mam uwag, jest ok”)
