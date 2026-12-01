# Głosowanie w dwóch kolumnach (T) — plan implementacji

## Overview

Gracze narzekają, że na telefonie ekran głosowania jest długi i trzeba przewijać do „Zagłosuj” (propozycja graczy, 01.12.2026). Obie listy nicków ekranu głosowania (wybór przed głosem i „Gracze” po głosie, także u spóźnionego) stają się kafelkami w dwóch kolumnach. Kafelki pokazują, kto zagłosował, niebieskim tłem zamiast napisu „zagłosował(a)”, a mój wybór ma ✓ w miejscu kółka radia i jasnoniebieską ramkę. Role „host”, „współhost” i „ty” są małym szarym podpisem pod nickiem. Przyciski prowadzącego stoją w drugim wierszu kafelka. Każdy gracz może u siebie przełączyć „Kafelki | Lista”: „Lista” to dzisiejszy widok bez zmian, a wybór pamięta przeglądarka.

Lżejszy cykl: same ekrany i teksty, bez bazy, bez `src/lib/rooms/` i `src/pages/api/rooms/`. Zmiana dotyka `tests/`, więc i tak idzie przez PR z zielonym CI.

**Zmiana wyglądu po zrzutach fazy 2 (Karol, 01.12.2026):** zielona obwódka z ✓ przy każdym, kto zagłosował (wybór 1 z galerii 1), okazała się „zbyt pstrokata”. Z niebieskiej galerii Karol wybrał **2, P1, D1**: kafelek zagłosowanego ma niebieskie tło (`bg-voted`, bez obwódki i bez ✓ po prawej), mój wybór w formie ma ✓ na jasnoniebieskim kółku w miejscu kółka radia i jasnoniebieską ramkę 2 px (`primary-text`), a „Gracze” po głosie nie oznaczają mojego głosu (stoi w „Twój głos: …”). Token `--voted` z fazy 1 zmienia wartość z zielonej na `oklch(0.3 0.06 277)`: odcień `--accent`, odrobinę ciemniejszy, bo na samym `--accent` cztery kolory graczy spadają poniżej 3:1 (2,73–3,00). Opisy wyglądu niżej są już według tego wyboru; zielone wartości i `VOTED_MARK` zostały tylko w historii (`c23ee46`).

## Current State Analysis

- Obie listy to jedna kolumna: `TILE_LIST` = `flex flex-col gap-2` (`src/components/room/surfaces.ts:13`), forma głosu (`src/components/room/RoundVoting.tsx:382`) i „Gracze” (`RoundVoting.tsx:263`). Przy 8 graczach forma ma 9 kafelków jeden pod drugim, a „Zagłosuj” spada pod ekran telefonu.
- Kto zagłosował: plakietka `Badge` z ikoną i słowem `t.round.badges.voted` (`RoundVoting.tsx:114-118`, `PlayerBadges`). Obok plakietki „host” (`:111`), `CohostBadge` (`:112`) i „ty” (`:113`).
- Wybrany kafelek formy to `has-[:checked]:bg-accent` (`surfaces.ts:22`, `CHOICE_TILE`), a fokus radia to `ring-3 ring-ring/50` na kafelku.
- Wiersz „Gracze” u prowadzącego: `COHOST_ROW` się zawija, a `CohostButton` („+ współhost”) i `RemovePlayerButton` („✕ usuń”, potem „Na pewno usunąć <nick>?” z „Anuluj” na całą szerokość) stoją po nicku (`RoundVoting.tsx:277`, `:308-324`). Paleta własnego koloru rozwija się pod własnym wierszem (`:325`, `ColorPalette`, `basis-full`).
- Przełącznik „Koło | Paski” odsłony: grupa `role="group"` z `aria-label`, dwie pigułki `Button` z `aria-pressed` w ramce pigułki (`src/components/room/RoundReveal.tsx:103-127`). Wybór trzyma `RoomScreen` (`src/components/room/RoomScreen.tsx:253`), więc przeżywa następne pytanie. Nigdzie nie jest zapisywany.
- `RoundVoting` jest montowany od nowa w każdej rundzie (`key={view.round.number}`, `RoomScreen.tsx:512`). Stan, który ma przeżyć rundę, musi więc mieszkać w `RoomScreen`.
- Wzór zapisu w przeglądarce: `src/lib/rooms/remembered-nick.ts` (`localStorage`). Odczyt dzieje się dopiero po zamontowaniu, żeby pierwszy render zgadzał się z HTML serwera. Odmowa magazynu daje linię `logEvent` z `op`, `step` i `errName`, nigdy wartość.
- Kolumny: gość głosuje w 512 px (`ROOM_NARROW`), prowadzący od `lg` w 768 px (`ROUND_COLUMN`, `src/components/room/room-frame.ts:40`).
- Podglądy: `/dev/room-states` ma stany głosowania `vote-*`, `cohost-host-error` (głosowanie, błąd przełącznika) i `color-vote` (głosowanie, otwarta paleta). Nie ma stanu z pytaniem o usunięcie w trakcie głosowania (`remove-host-confirm` to poczekalnia). `/dev/room-window` ma już stany z 8 graczami `vote-guest-eight`, `vote-guest-eight-after` i `vote-host-eight` (commit `5d884fc`). `/dev/ui-kitchen-sink` pokazuje radio i kafelek wyboru (`RADIO`, `CHOICE_LABEL`, `CHOICE_TILE`), ale nie ma przełącznika widoku.
- Testy: e2e wybiera radio po nazwie, którą jest sam nick (`tests/e2e/support/round.ts:33-34`, `english.spec.ts:90`, `latecomer.spec.ts:123`). Kto zagłosował, sprawdza `toContainText("zagłosował(a)")` na wierszu gracza (`tests/e2e/rejoin.spec.ts:123`, `:128`, `:338`). Prowadzący usuwa gracza przyciskiem o nazwie z `aria-label` (`texts.label(nick)`), nie z widocznego słowa.
- Kontrast (pomiar 01.12, kopia `scripts/contrast.mjs` w scratchpadzie z kolorem z galerii `oklch(0.8 0.14 158)`): `voted` na `card` 8,67, na `accent` 7,02, na `background` 9,92, `background` na `voted` 9,92 (próg 3). `muted-foreground` na `accent` 5,38 (próg 4,5). Wszystko przechodzi.

## Desired End State

Na telefonie (390 px) gość z 8 graczami widzi formę głosu w dwóch kolumnach: 4 rzędy kafelków, „Wstrzymuję się” na całą szerokość pod nimi, „Zagłosuj” bez długiego przewijania. Po głosie lista „Gracze” też ma dwie kolumny, a każdy gracz w niej ma swoją kolorową kropkę. Kafelek gracza, który zagłosował, ma niebieskie tło (`bg-voted`). Czytnik ekranu dalej słyszy przy nim „zagłosował(a)”. Mój wybór ma ✓ na jasnoniebieskim kółku w miejscu kółka radia i jasnoniebieską ramkę, więc wybrany i zagłosowany kafelek ma naraz niebieskie tło, ✓ i ramkę. Pod nickiem jest szary podpis ról („host · ty”, „współhost”, „od następnego pytania”). U prowadzącego po głosie drugi wiersz kafelka ma „+ współhost” i „✕” bez słowa. Kafelek rozciąga się na całą szerokość, gdy jest w nim otwarta paleta, pytanie o usunięcie albo błąd.

Nad listą przed głosem i nad „Gracze” po głosie stoi przełącznik „Kafelki | Lista” („Tiles | List”), jeden wybór dla obu list. Na start są kafelki. „Lista” to dzisiejszy widok co do piksela. Wybór zostaje po odświeżeniu, w następnych pytaniach i w następnych grach w tej przeglądarce. Inni gracze go nie widzą. Na laptopie są wszędzie dwie kolumny, także w szerszej kolumnie prowadzącego.

Sprawdzenie: bramka (`npm run lint`, `npx astro check`, `npm test`, `npm run build`), test e2e przełącznika z próbnym alarmem i zrzuty dla Karola (telefon 390 px, laptop 1:1, po polsku i `?lang=en`).

### Key Discoveries:

- Wybór widoku musi żyć w `RoomScreen` (jak `resultView`, `RoomScreen.tsx:253`), bo `RoundVoting` montuje się od nowa w każdej rundzie (`RoomScreen.tsx:512`).
- Nazwa radia ma zostać samym nickiem: trzy pliki e2e szukają `getByRole("radio", { name: nick, exact: true })`.
- `toContainText("zagłosował(a)")` liczy też tekst `sr-only`, więc `rejoin.spec.ts` przejdzie w obu widokach bez zmian.
- `ServerError` ma atrybut `data-server-error` (`src/components/auth/ServerError.tsx`), więc kafelek może się rozciągnąć klasą `has-[[data-server-error]]:col-span-2` bez nowego stanu w `RoundVoting`.
- `FieldLegend` to `<legend>` (`src/components/ui/field.tsx:28`). Musi zostać pierwszym dzieckiem `FieldSet`, bo daje nazwę grupie radiów.
- Ikona ✓ mojego wyboru ma kolor `background` na kółku `primary-text` (pomiar 7,99). Nowy token na ✓ nie jest potrzebny, a tło gry nie dostaje ósmego miejsca (AGENTS.md, `theme-color`).
- Pomiar niebieskiego (01.12, po zrzutach fazy 2): na `--accent` kropki graczy `chart-5`, `chart-8`, `chart-16`, `chart-19` mają 3,00, 2,78, 2,73, 2,74 (próg 3). `--voted` `oklch(0.3 0.06 277)`: najsłabsza `chart-16` 3,03, `input` 3,0+, `muted-foreground` i `primary-text` powyżej 4,5.

## What We're NOT Doing

- Lobby, odsłona, koniec wieczoru, historia gry i czat zostają bez zmian. Lista „Gracze” w poczekalni zostaje jedną kolumną.
- „Lista” nie dostaje nowego wyglądu: ten sam kod co dziś, plakietki ze słowem „zagłosował(a)” zostają.
- Bez 3 kolumn na laptopie (decyzja Karola 01.12: wszędzie 2 kolumny).
- Bez zapisu wyboru na serwerze, w ciasteczku czy w bazie. Kto wybrał „Listę”, po odświeżeniu strony przez chwilę widzi kafelki, aż wyspa wczyta wybór (znane ograniczenie, poniżej).
- Bez zmiany szerokości kolumn (`room-frame.ts`) i bez zmiany kolejności graczy.
- Bez zmian w `src/lib/rooms/` (nowy moduł zapisu stoi obok, w `src/lib/`).

## Implementation Approach

Najpierw klocki bez zmiany wyglądu ekranu: token, klasy kafelków, moduł zapisu z testem jednostkowym, wspólny przełącznik wyjęty z odsłony i teksty w słownikach. Potem sam ekran: kafelkowa wersja obu list w nowym pliku obok `RoundVoting`, wybór widoku w `RoomScreen`, przełącznik nad listami. Na końcu podglądy, reguła w AGENTS.md, test e2e z próbnym alarmem i zrzuty dla Karola.

## Critical Implementation Details

- **Znane mignięcie po odświeżeniu.** Serwer nie zna wyboru, więc zawsze rysuje kafelki. `RoomScreen` czyta `localStorage` dopiero po zamontowaniu, jak `useNickField`, bo inaczej wyspa nie zgodzi się z HTML serwera. Kto wybrał „Listę”, po przeładowaniu strony widzi ją dopiero po chwili. Gracz zwykle dochodzi do głosowania na żywo, bez przeładowania, więc to rzadkie. Podgląd (`preview`) nigdy nie dotyka magazynu.
- **Nazwa i opis radia.** W kafelku cały kafelek zaznacza radio dotknięciem, ale nazwą radia zostaje sam nick. Podpis ról i ukryte „zagłosował(a)” są jego opisem (`aria-describedby`), tak jak dziś plakietki (`RoundVoting.tsx:399`).

## Phase 1: Fundament

### Overview

Kolor „zagłosował”, klasy kafelków, zapamiętany wybór widoku z testem jednostkowym, wspólny przełącznik widoku i teksty w słownikach. Ekran głosowania wygląda po tej fazie tak jak dziś, a odsłona z „Koło | Paski” też bez zmian.

### Changes Required:

#### 1. Token koloru „zagłosował”

**File**: `src/styles/global.css`, `scripts/contrast.mjs`

**Intent**: Gra nie ma koloru „gotowe”, a podświetlenie „zagłosował” nie może wyglądać jak wybrany kafelek (`bg-accent`). Dochodzi zielony token z wybranej makiety 1.

**Contract**:

- `--voted` w `:root` i w `.dark`, w `.dark` wartość z galerii `oklch(0.8 0.14 158)`, w `:root` odpowiednik dla jasnego tła. Publikacja w `@theme inline` jako `--color-voted`, więc działają klasy `outline-voted`, `bg-voted`.
- Wiersze w `PAIRS` z komentarzem, gdzie para stoi na ekranie: `["voted", "card", UI]`, `["voted", "accent", UI]`, `["voted", "background", UI]` (obwódka kafelka), `["background", "voted", UI]` (✓ na zielonym kółku), `["muted-foreground", "accent", TEXT]` (podpis ról na wybranym kafelku).

#### 2. Klasy kafelków

**File**: `src/components/room/surfaces.ts`

**Intent**: Siatka dwóch kolumn i wygląd „zagłosował” mają jedno źródło, z którego korzystają ekran i `/dev/ui-kitchen-sink`.

**Contract**:

- `TILE_GRID`: lista dwóch kolumn z tym samym odstępem co `TILE_LIST` (`grid grid-cols-2 gap-2`). Lista dalej jest `<ul>` z `<li>`.
- `VOTED_TILE`: niebieskie tło `bg-voted` zamiast `bg-card` (po wyborze 2, P1, D1; `cn()` scala je z `TILE`). W fazie 1 była tu zielona linia i `VOTED_MARK`; faza 2 je zastąpiła.
- `CHOICE_GRID_TILE` (faza 2): kafelek opcji w siatce. Zaznaczony dostaje linię 2 px `primary-text` po wewnętrznej krawędzi (`outline`, nie `ring`), tło zostaje (`card` albo `voted`), fokus jak w `CHOICE_TILE` (`ring-3`).
- `TICK_BOX`, `TICK_RADIO`, `TICK_MARK` (faza 2): radio rysowane przez grę, puste kółko `border-input`, zaznaczone ✓ (`Check`, `text-background`) na kółku `primary-text`. Input zostaje prawdziwym radiem.
- `TILE_STRETCH`: rozciągnięcie kafelka na obie kolumny (`col-span-2`), także w wariantach `has-[[data-server-error]]:` i `has-[[data-asking]]:`.
- Komentarz w nagłówku pliku mówi, że kafelki głosowania mają dwie kolumny i skąd ta decyzja (Karol 01.12.2026, galeria 1, M1, A).

#### 3. Zapamiętany widok listy

**File**: `src/lib/vote-layout.ts` (nowy), `tests/unit/vote-layout.test.ts` (nowy)

**Intent**: Wybór „Kafelki | Lista” zostaje w tej przeglądarce. Nic nie idzie na serwer, zapis trzyma sam wygląd, nigdy nic o grze.

**Contract**:

- `type VoteLayout = "tiles" | "list"`, `DEFAULT_VOTE_LAYOUT = "tiles"`, klucz `VOTE_LAYOUT_KEY = "mlt-vote-layout"` w `localStorage`.
- `browserLayoutStorage(): Pick<Storage, "getItem" | "setItem"> | null`, `readVoteLayout(storage): VoteLayout` (brak wpisu, inna wartość albo odmowa magazynu dają `DEFAULT_VOTE_LAYOUT`), `rememberVoteLayout(storage, layout): void` (jeden zapis pod kluczem, odmowa nic nie rzuca).
- Odmowa magazynu: linia `logEvent("warn", { op: "vote_layout", step: "open" | "read" | "write", errName })`, wzór `src/lib/rooms/remembered-nick.ts`.
- Test jednostkowy z atrapą magazynu według `context/foundation/test-plan.md` §6.1. Przypadki: brak wpisu, każda z dwóch wartości, wartość obca (także `"constructor"`), magazyn rzucający przy odczycie i zapisie, zapis tylko pod jednym kluczem. Wyrocznia: decyzje z `change.md` (na start kafelki).

#### 4. Wspólny przełącznik widoku

**File**: `src/components/room/ViewToggle.tsx` (nowy), `src/components/room/RoundReveal.tsx`

**Intent**: „Koło | Paski” i „Kafelki | Lista” mają jeden komponent, więc wyglądają i zachowują się tak samo. Odsłona przechodzi na niego bez widocznej zmiany.

**Contract**: `ViewToggle<T extends string>({ label, options: readonly { value: T; Icon: LucideIcon; text: string }[], value, onChange })`. Ten sam DOM co dziś w `RoundReveal.tsx:105-126`: `role="group"` z `aria-label`, pigułki `Button size="sm"` z `aria-pressed`, `secondary`/`ghost`, ramka pigułki. Klasy ramki wyeksportowane dla `/dev/ui-kitchen-sink`. `RoundReveal` używa `ViewToggle` zamiast własnego bloku.

#### 5. Teksty

**File**: `src/lib/i18n/pl/round.ts`, `src/lib/i18n/en/round.ts`

**Intent**: Przełącznik i podpis ról mają teksty w obu słownikach.

**Contract**:

- `round.voting.layoutToggle`: nazwa grupy dla czytnika („Widok listy graczy” / „Player list view”).
- `round.voting.layouts: { tiles: "Kafelki", list: "Lista" }` / `{ tiles: "Tiles", list: "List" }`.
- Separator podpisu ról „ · ” bez osobnego klucza, jeśli `npm run lint` (`scripts/ui-text.mjs`) go przepuszcza. Słowa ról biorę z istniejących `t.round.badges.host`, `t.round.badges.me`, `t.room.cohost.badge` i `t.round.voting.fromNextQuestion`.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi z nowymi parami kontrastu: `npm run lint`
- Typy przechodzą: `npx astro check`
- Testy jednostkowe przechodzą, w tym nowy `tests/unit/vote-layout.test.ts`: `npm test`
- Build przechodzi: `npm run build`

#### Manual Verification:

- Odsłona w `/dev/room-states` wygląda tak samo jak przed zmianą („Koło | Paski” w tym samym miejscu i stanie)

**Implementation Note**: Po zielonej bramce zatrzymaj się na ręczne potwierdzenie, zanim ruszysz z fazą 2.

---

## Phase 2: Kafelki na ekranie głosowania

### Overview

Obie listy ekranu głosowania w dwóch kolumnach kafelków według wyboru Karola (1, M1, A), przełącznik „Kafelki | Lista” nad nimi, wybór w `RoomScreen` z zapisem w przeglądarce. „Lista” to dzisiejszy kod bez zmian.

### Changes Required:

#### 1. Wybór widoku w ekranie pokoju

**File**: `src/components/room/RoomScreen.tsx`

**Intent**: Jeden wybór dla obu list, który przeżywa następne pytania i odświeżenie strony.

**Contract**:

- Stan `voteLayout: VoteLayout`, na start `preview?.voteLayout ?? DEFAULT_VOTE_LAYOUT`. Po zamontowaniu i tylko poza podglądem jeden odczyt `readVoteLayout(browserLayoutStorage())`.
- Zmiana z przełącznika ustawia stan i woła `rememberVoteLayout`. W podglądzie tylko ustawia stan.
- `ScreenPreview` dostaje `voteLayout?: VoteLayout` obok `resultView`.
- `RoundVoting` dostaje `layout` i `onLayout`.

#### 2. Kafelki obu list

**File**: `src/components/room/VotingTiles.tsx` (nowy), `src/components/room/RoundVoting.tsx`

**Intent**: Kafelkowa wersja formy i listy „Gracze” w osobnym pliku. `RoundVoting` wybiera według `layout`, a dzisiejsze wiersze (`PlayerBadges`, `CHOICE_ROW`, `COHOST_ROW`) zostają jako „Lista” bez zmian.

**Contract**:

- **Forma przed głosem (`layout === "tiles"`):** `<ul>` z `TILE_GRID`, kafelek `CHOICE_GRID_TILE`. W kafelku radio z ✓ (`TICK_RADIO`), pod nickiem podpis ról w `text-muted-foreground text-xs`, a przy zagłosowanym graczu `VOTED_TILE` (niebieskie tło, bez znaku). Bez kolorowych kropek, jak dziś. Dotknięcie gdziekolwiek w kafelku zaznacza radio. Nazwa radia to sam nick. Podpis ról i tekst `sr-only` `t.round.badges.voted` są jego opisem (`aria-describedby`, jak `badgesId` dziś). „Wstrzymuję się” to ostatni kafelek z `TILE_STRETCH`, bez zmian w nazwie i zachowaniu.
- **„Gracze” po głosie i u spóźnionego:** `<ul>` z `TILE_GRID`, kafelek `TILE`. Pierwszy wiersz: kropka koloru (u siebie `ColorDotButton`), nick z podpisem ról; kto zagłosował, ma niebieskie tło (`VOTED_TILE`, `sr-only` „zagłosował(a)”; nigdy u spóźnionego wpuszczonego w tej rundzie). Mój głos nie ma tu znaku (D1). Podpis ról: „host”, „współhost” (tylko gdy nie stoi przełącznik hosta, jak dziś `cohost && !switchShown`), „ty”, „od następnego pytania”, złączone „ · ”.
- **Drugi wiersz u prowadzącego (wariant A):** pod nickiem `CohostButton` (bez zmian) i `RemovePlayerButton` w wersji samej ikony „✕”. `RemovePlayerButton` dostaje prop np. `iconOnly`: bez słowa „usuń” w spoczynku, `aria-label` `texts.label(nick)` bez zmian, ta sama szerokość pustego zastępnika przy pytaniu. Pytanie „Na pewno usunąć <nick>?” z „Anuluj” wygląda jak dziś. Opakowanie pytania dostaje `data-asking`. Wiersz znika, gdy nie ma w nim żadnego przycisku (host u siebie, współhost przy hoście).
- **Rozciąganie:** kafelek dostaje `TILE_STRETCH`, gdy ma otwartą paletę (`picker.open` przy własnym kafelku), pytanie o usunięcie (`data-asking`) albo błąd (`data-server-error` z `CohostButton`, `RemovePlayerButton` lub palety). Wtedy zajmuje obie kolumny, a reszta kafelków przesuwa się niżej.
- Kafelki w jednym rzędzie siatki mają równą wysokość (domyślne `stretch`), długi nick (20 znaków) łamie się w swojej połówce (`wrap-anywhere`).
- **Przełącznik:** `ViewToggle` z `t.round.voting.layoutToggle` i `layouts`, ikony np. `LayoutGrid` i `List` z `lucide-react`. Stoi w jednej linii z nagłówkiem listy („Twój głos” w formie, „Gracze (N)” po głosie), na jej prawym końcu, jak „Koło | Paski” przy „Wynik”. Gdy linia się nie mieści, zawija się pod nagłówek. `FieldLegend` zostaje pierwszym dzieckiem `FieldSet`. Kolejność w DOM: tytuł widoku dalej pierwszy (AGENTS.md, „## UI”).
- Lista dostaje atrybut `data-layout="tiles" | "list"` dla testu e2e.
- „Zagłosowało: X z Y”, podpowiedzi, „Zagłosuj”, alert „Głos oddany” i przyciski prowadzącego pod formą bez zmian.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi: `npm run lint`
- Typy przechodzą: `npx astro check`
- Testy jednostkowe przechodzą: `npm test`
- Build przechodzi: `npm run build`
- Lista testów e2e dalej się buduje: `npx playwright test --list`

#### Manual Verification:

- `/dev/room-window?state=vote-guest-eight` na telefonie (390 px): forma w dwóch kolumnach, „Zagłosuj” widać bez długiego przewijania
- `/dev/room-window?state=vote-host-eight`: „Gracze” w dwóch kolumnach z ✓, podpisem „host · ty” i drugim wierszem „+ współhost” „✕”
- Przełącznik „Kafelki | Lista” zmienia obie listy, a „Lista” wygląda jak dziś

**Implementation Note**: Po zielonej bramce zatrzymaj się na ręczne potwierdzenie, zanim ruszysz z fazą 3.

---

## Phase 3: Podglądy, test e2e i zrzuty

### Overview

Nowe stany w podglądach, reguła w AGENTS.md, test e2e przełącznika z próbnym alarmem i zrzuty do akceptacji Karola przed PR.

### Changes Required:

#### 1. Podglądy

**File**: `src/pages/dev/room-states.astro`, `src/pages/dev/ui-kitchen-sink.astro`

**Intent**: Każdy nowy stan i nowa kontrolka mają podgląd (AGENTS.md, „## UI”).

**Contract**:

- `/dev/room-states`: istniejące stany `vote-*`, `latecomer-*-vote`, `cohost-vote-*`, `cohost-host-error` i `color-vote` pokazują kafelki (to też sprawdzenie rozciągania przy błędzie i palecie). Nowe: `vote-guest-list` (gość przed głosem w „Liście”, `voteLayout: "list"`), `vote-host-voted-list` (host po głosie w „Liście”) i `vote-host-remove-confirm` (host po głosie w kafelkach, `removal: { nick, confirming: true }`, kafelek rozciągnięty).
- `/dev/ui-kitchen-sink`: wiersz `ViewToggle` (domyślny z jedną wciśniętą pigułką, najechanie, fokus; wyłączony, błąd, pusty i ładowanie jako „Nie dotyczy” z powodem) oraz kafelki opcji w siatce (`CHOICE_GRID_TILE` z `TICK_RADIO`): pusty, wybrany (✓ i ramka), zagłosowany (`VOTED_TILE`), wybrany i zagłosowany naraz, fokus. Klasy z ich modułów, nie przepisane.
- `/dev/room-window` bez nowych stanów: przełącznik nie zmienia okna. Zrzuty z 8 graczami biorę z istniejących `vote-guest-eight`, `vote-guest-eight-after` i `vote-host-eight`.

#### 2. Reguła dla następnego agenta

**File**: `AGENTS.md` („## UI”)

**Intent**: Następny agent wie, że listy głosowania stoją w dwóch kolumnach i jak gra pokazuje, kto zagłosował.

**Contract**: Jeden punkt w „## UI”: listy ekranu głosowania (forma i „Gracze” w trakcie pytania) to kafelki w dwóch kolumnach (`TILE_GRID`), chyba że gracz wybrał „Lista” (`ViewToggle`, zapis w `src/lib/vote-layout.ts`, tylko w przeglądarce). Kto zagłosował, pokazuje niebieskie tło `bg-voted` z tekstem `sr-only`, nigdy widoczna plakietka ze słowem ani drugi ✓ w kafelku: ✓ znaczy tylko „mój wybór” (w miejscu kółka radia, z jasnoniebieską ramką). Nazwa radia to sam nick. Przełącznik widoku gry to zawsze `ViewToggle`.

#### 3. Test e2e przełącznika

**File**: `tests/e2e/round.spec.ts` (albo osobny test w tym pliku, gdy przeładowanie zakłóca istniejące kroki), `context/foundation/test-plan.md` (§6.4, gdy każe dopisać)

**Intent**: Wybór widoku to ryzyko przeglądarki (zapis, odczyt po zamontowaniu, wyspa po przeładowaniu), więc sprawdza go przeglądarka.

**Contract**:

- Przed napisaniem przeczytaj `context/foundation/test-plan.md` §6.4 i stosuj jego wzory.
- Jeden gość przełącza na „Lista” przed głosem: jego lista ma `data-layout="list"`, a pigułka „Lista” `aria-pressed="true"`. Drugi gość dalej ma kafelki (wybór jest tylko w tej przeglądarce). Po głosie „Gracze” u pierwszego dalej w „Liście”. Po przeładowaniu strony u pierwszego „Lista” wraca.
- Istniejące testy (`rejoin.spec.ts`, `latecomer.spec.ts`, `english.spec.ts`, `support/round.ts`) przechodzą bez zmian. Zmiana w nich to sygnał, że zmieniła się nazwa radia albo tekst „zagłosował(a)”.
- Próbny alarm: `readVoteLayout` zawsze zwracające `"tiles"` daje czerwony nowy test. Zapisz to w osobnym commicie i cofnij go revertem, według wzoru z `start-screens-ui`.

#### 4. Zrzuty do oceny

**File**: brak (zrzuty w scratchpadzie, strona „Co oceniasz” w Chrome Karola)

**Intent**: Karol akceptuje wygląd przed PR.

**Contract**: Zrzuty w headless Chrome: telefon 390 px w prawdziwej wielkości i laptop jako całe okno 1:1. `vote-guest-eight` (przed głosem, także z wybranym i zagłosowanym kafelkiem), `vote-guest-eight-after`, `vote-host-eight`, „Lista”, rozciągnięty kafelek (pytanie o usunięcie, paleta). Każdy po polsku i z `?lang=en`.

### Success Criteria:

#### Automated Verification:

- Lint przechodzi: `npm run lint`
- Typy przechodzą: `npx astro check`
- Testy jednostkowe przechodzą: `npm test`
- Build przechodzi: `npm run build`
- Lista testów e2e zawiera nowy test: `npx playwright test --list`
- Próbny alarm: z `readVoteLayout` zawsze zwracającym `"tiles"` nowy test jest czerwony w CI, po revercie zielony
- CI na PR jest zielone (`ci`, `smoke`, `db`, `e2e`)

#### Manual Verification:

- Karol akceptuje zrzuty ekranu głosowania po polsku i po angielsku (telefon w prawdziwej wielkości, laptop 1:1)
- Po scaleniu i wdrożeniu Karol przełącza „Kafelki | Lista” na telefonie i laptopie na produkcji, a wybór zostaje po odświeżeniu

---

## Testing Strategy

### Unit Tests:

- `tests/unit/vote-layout.test.ts`: odczyt i zapis wyboru, wartość domyślna, wartości obce, odmowa magazynu bez rzucania.

### Integration Tests:

- E2E w `tests/e2e/round.spec.ts`: wybór „Lista” u jednego gracza, kafelki u drugiego, obie listy z jednym wyborem, wybór po przeładowaniu.
- Istniejące e2e pilnują nazwy radia (sam nick) i tekstu „zagłosował(a)” dla czytnika.

### Manual Testing Steps:

1. `/dev/room-window?state=vote-guest-eight` w oknie telefonu 390 px: dwie kolumny, „Wstrzymuję się” na całą szerokość, „Zagłosuj” blisko.
2. Wybierz kafelek zagłosowanego gracza: niebieskie tło, ✓ w miejscu kółka i jasnoniebieska ramka naraz.
3. Tab po radiach: pierścień fokusu widać wokół ramki wyboru.
4. `vote-host-remove-confirm` i `color-vote`: kafelek na całą szerokość.
5. Przełącz na „Lista”: dzisiejszy widok. Przełącz z powrotem na „Kafelki”.
6. Wszystko z `?lang=en`: „Tiles | List”, podpis „host · you”.

## Performance Considerations

Brak: jeden odczyt `localStorage` po zamontowaniu ekranu pokoju i jeden zapis przy przełączeniu.

## Migration Notes

Brak migracji. Nowy klucz `mlt-vote-layout` w `localStorage` powstaje dopiero przy pierwszym przełączeniu. Bez wpisu gracz ma kafelki.

## References

- Zmiana, audyt i decyzje Karola: `context/changes/voting-two-columns/change.md`
- Galeria (scratchpad sesji `89c06eae-…`, `gallery\inject.js`, `look1-before.png`, `lead-A.png`)
- Wzór przełącznika: `src/components/room/RoundReveal.tsx:103-127`, stan w `src/components/room/RoomScreen.tsx:253`
- Wzór zapisu w przeglądarce: `src/lib/rooms/remembered-nick.ts`
- Wzór fazy z testem e2e i próbnym alarmem: `context/archive/2026-11-28-start-screens-ui/plan.md` (faza 3)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Fundament

#### Automated

- [x] 1.1 Lint przechodzi z nowymi parami kontrastu: `npm run lint` — c23ee46
- [x] 1.2 Typy przechodzą: `npx astro check` — c23ee46
- [x] 1.3 Testy jednostkowe przechodzą, w tym nowy `tests/unit/vote-layout.test.ts`: `npm test` — c23ee46
- [x] 1.4 Build przechodzi: `npm run build` — c23ee46

#### Manual

- [x] 1.5 Odsłona w `/dev/room-states` wygląda tak samo jak przed zmianą („Koło | Paski” w tym samym miejscu i stanie) — c23ee46

### Phase 2: Kafelki na ekranie głosowania

#### Automated

- [x] 2.1 Lint przechodzi: `npm run lint` — 633528c
- [x] 2.2 Typy przechodzą: `npx astro check` — 633528c
- [x] 2.3 Testy jednostkowe przechodzą: `npm test` — 633528c
- [x] 2.4 Build przechodzi: `npm run build` — 633528c
- [x] 2.5 Lista testów e2e dalej się buduje: `npx playwright test --list` — 633528c

#### Manual

- [x] 2.6 `/dev/room-window?state=vote-guest-eight` na telefonie (390 px): forma w dwóch kolumnach, „Zagłosuj” widać bez długiego przewijania — 633528c
- [x] 2.7 `/dev/room-window?state=vote-host-eight`: „Gracze” w dwóch kolumnach z ✓, podpisem „host · ty” i drugim wierszem „+ współhost” „✕” — 633528c
- [x] 2.8 Przełącznik „Kafelki | Lista” zmienia obie listy, a „Lista” wygląda jak dziś — 633528c

### Phase 3: Podglądy, test e2e i zrzuty

#### Automated

- [x] 3.1 Lint przechodzi: `npm run lint` — 7231c93
- [x] 3.2 Typy przechodzą: `npx astro check` — 7231c93
- [x] 3.3 Testy jednostkowe przechodzą: `npm test` — 7231c93
- [x] 3.4 Build przechodzi: `npm run build` — 7231c93
- [x] 3.5 Lista testów e2e zawiera nowy test: `npx playwright test --list` — 7231c93
- [x] 3.6 Próbny alarm: z `readVoteLayout` zawsze zwracającym `"tiles"` nowy test jest czerwony w CI, po revercie zielony — e4261fc, revert 4d77c85, §6.4 d026829
- [ ] 3.7 CI na PR jest zielone (`ci`, `smoke`, `db`, `e2e`)

#### Manual

- [x] 3.8 Karol akceptuje zrzuty ekranu głosowania po polsku i po angielsku (telefon w prawdziwej wielkości, laptop 1:1) — 7231c93
- [ ] 3.9 Po scaleniu i wdrożeniu Karol przełącza „Kafelki | Lista” na telefonie i laptopie na produkcji, a wybór zostaje po odświeżeniu
