# Głosowanie pokoju nad usunięciem gracza (S-31) Implementation Plan

## Overview

Każdy gracz może otworzyć głosowanie nad usunięciem innego gracza: gościa bez roli albo współhosta, nigdy hosta.
Otwarcie jest jego głosem „Za”. Gdy „Za” zagłosuje ponad połowa pozostałych graczy, pokój usuwa tego gracza tak, jak
robi to prowadzący (S-09): pokój dostaje nowy link i nowy klucz kanału. Głosowania nikt nie zatrzyma, a nikt nie widzi,
kto głosował. Głos „Za” można cofnąć. W pokoju trwa najwyżej jedno głosowanie. Ekrany pokazują „Za: n z m”. Głosowanie
przepada przy drugim następnym pytaniu, a nad tą samą osobą jest potem przerwa na dwa pytania. Gdy pasek znika, otwarte
ekrany mówią jednym zdaniem, jak się skończyło. Źródła: roadmapa S-31, PRD FR-032 i NFR „anonimowe głosowanie nad
usunięciem”; decyzje Karola 1–13 w `change.md`; research `research.md`, z uzupełnieniem z 2026-12-04.

## Current State Analysis

- Usuwa dziś tylko prowadzący: `public.remove_player` (`supabase/migrations/20261114101656_players_channel_key.sql:63-162`).
  Po sprawdzeniu prowadzącego wykonuje cztery kroki:
  - (a) runda w głosowaniu przestaje czekać na usuwanego i może się odsłonić (`:116-142`);
  - (b) kasuje jego kciuk (`:144-147`);
  - (c) kasuje wiersz gracza (`:150`);
  - (d) zmienia link i klucz kanału (`:155-158`).

  Ekran usuniętego, zmiana kanału i linia „Link dla graczy się zmienił” u prowadzących (`src/components/room/PlayerLink.tsx:39-52`)
  działają już dla usunięcia, którego nie kliknął żaden prowadzący (research, Summary 4).

- Głos w rundzie nie zostawia pary w bazie. `private.round_voters` trzyma, kto zagłosował, bez celu. `private.ballot_boxes`
  trzyma, ile głosów dostał każdy, bez głosującego. Obie tabele są nielogowane, bez grantów i bez kolumn czasu
  (`20261014101922_first_live_round.sql:4-16`, `:141-161`). Głosowanie nad usunięciem ma jeden cel i tylko „Za”, więc
  wpis „P zagłosował” jest już parą P → X. Research odrzucił trzy obejścia, ten wpis musi więc istnieć przez czas
  głosowania (research, „Jak pilnować jednego głosu”).
- Każde pytanie po pierwszym otwiera `private.open_next_round` (`20261107091322_game_length.sql:109-160`), wołane z
  „Następne pytanie”, „Pomiń pytanie” i „Jeszcze 5 pytań”. Pominięte pytanie też zużywa numer. Koniec gry, „Nowa gra” i
  godzinne sprzątanie idą przez `private.drop_round_state` (`20261104095452_guest_question_proposals.sql:384-406`).
  Sprzątanie `private.close_stale_games` (`:413-441`) ma osobną gałąź dla poczekalni starszej niż 12 h.
- `room_lobby` (`players_channel_key.sql:202-472`) rozpoznaje ekran sesją hosta albo tokenem gracza (`:249-266`) i zwraca
  część pól tylko niektórym ekranom: `me_voted` i `own_proposals` samemu graczowi, `link_token` prowadzącym. Parser
  Workera wymaga obecności każdego klucza (`src/lib/rooms/shared.ts:506-540`). Testy bazy pilnują dokładnego zestawu
  kluczy (`tests/db/support/rounds.ts:288-304`).
- Każda trasa ruchu działa tak samo (`src/pages/api/rooms/[id]/remove.ts:16-43`):
  - `refuseForeignPost` sprawdza typ treści i pochodzenie żądania (`src/lib/rooms/json-route.ts:47-58`);
  - limit treści to 4 KB (`:128`), nick czyta `bodyNick` (`:181-187`);
  - token gracza bierze z ciasteczka `mlt_player_<roomId>`;
  - klient bazy zawsze niesie sesję z ciasteczek (`src/lib/supabase.ts:8-30`); żadna trasa nie woła bazy bez sesji;
  - jeszcze przed trasą middleware (`src/middleware.ts:24-25`) woła `readUser` → `auth.getUser()`
    (`src/lib/auth-user.ts:14`), czyli `GET /auth/v1/user` z sesją zalogowanego; log bramki Supabase trzyma ścieżkę i
    podmiot JWT przez około dzień (research, „Logi bramki”), więc samo wołanie bazy bez sesji w trasie nie ukrywa konta;
  - po sukcesie dzwoni do ekranów (`ringLobby`);
  - zapisuje jedną linię logu `{op, outcome, roomId[, status]}` (`json-route.ts:239-247`).
- `wrangler.jsonc:12-14`: `"observability": { "enabled": true }`. Cloudflare zapisuje każde wejście razem z nagłówkami
  (`cf-connecting-ip`, `user-agent`) i trzyma je 7 dni. Graczy da się ułożyć w kolejności wejścia (`players.seat`,
  `20261116172906_security_hardening.sql:242`, `:503`), a log ma pierwsze wejście każdego telefonu na stronę pokoju.
  Z tych dwóch rzeczy wychodzi nick (decyzja 12).

## Desired End State

Przykład: pokój z hostem i trzema gośćmi (Ania, Bartek, Celina) ma 4 graczy, więc potrzeba 2 głosów „Za”.

- Ania otwiera głosowanie nad Bartkiem, a jej otwarcie liczy się jako pierwszy głos „Za”. Wszyscy widzą pasek „Trwa
  głosowanie nad Bartkiem · Za: 1 z 2 potrzebnych”. Ania ma przy nim „Cofnij”, host i Celina „Za”, a Bartek nie ma
  żadnego przycisku.
- Host daje „Za”, więc próg jest osiągnięty i Bartek zostaje usunięty w tej samej transakcji:
  - Bartek widzi „Usunięto cię z pokoju…” (decyzja 10);
  - na otwartych ekranach pozostałych jest jedno zdanie, że Bartka nie ma już w pokoju (decyzja 13);
  - host i współhost widzą nowy link z linią „Link dla graczy się zmienił” (decyzja 5).
- Gdyby zamiast tego Ania cofnęła swoje „Za” (ostatnie), głosowanie kończy się bez usunięcia:
  - ekrany mówią, że Bartek zostaje;
  - nad Bartkiem nie da się otworzyć nowego głosowania przez dwa pytania (decyzja 11).
- Głosowanie otwarte przy pytaniu 5 przepada, gdy prowadzący otworzy pytanie 7. Nad tym samym graczem można je potem
  otworzyć dopiero od pytania 9. Głosowanie otwarte w poczekalni przepada przy pytaniu 2. Koniec gry kończy każde
  głosowanie.
- Próg wynosi `floor((liczba graczy − 1) / 2) + 1` i liczy się na nowo przy każdej zmianie listy „Gracze”. Gdy
  prowadzący usunie kogoś innego, próg może spaść do liczby zebranych głosów, a wtedy cel znika od razu. Gdy prowadzący
  usunie ostatniego głosującego „Za”, głosowanie kończy się bez usunięcia i cel dostaje przerwę.
- Nikt nie dostaje listy głosujących. Tylko sam głosujący dostaje z serwera informację, że dał „Za” (do „Cofnij”).
  Logi nie łączą głosu z osobą: linia gry nie ma celu ani wołającego, a Cloudflare nie zapisuje wejść.
- Weryfikacja:
  - testy bazy `removal-vote.test.ts` i pgTAP;
  - testy jednostkowe i smoke;
  - e2e `removal-vote.spec.ts`;
  - smoke na produkcji, jedna linia logu w panelu Cloudflare i gra z ekipą.

### Key Discoveries:

- Wzór funkcji głosu z tożsamością hosta albo gościa: `cast_vote`
  (`20261020205751_round_number_required.sql:87-221`). Najpierw jest blokada pokoju. Host jest rozpoznawany po
  `auth.uid() = rooms.host_id` (`:123`), w każdym innym przypadku decyduje token (`:127-131`). Token w złym formacie
  daje 22023 (`:111-113`). Odmowy idą jako dane i są sprawdzane przed pierwszym zapisem. Odpowiedź to tylko `{ok:true}`.
- Cel szuka się jak w `remove_player`: `p.user_id is null and p.nick_key = private.nick_key(p_nick)`, a nick dłuższy
  niż 100 znaków nie trafia do porównania (`players_channel_key.sql:100-110`). Hosta nie da się więc wskazać jako celu.
- Wzór informacji, którą karta składa sama i która stoi do zmiany widoku: `roleNotice`
  (`src/components/room/RoomScreen.tsx:298-314`, `:601-607`). Informacja jest kluczowana widokiem (`key`), a obok stoi
  region na żywo `roleAnnounced`.
- Pasek nad widokiem leży poza `contentRef`, więc odpowiedź na niego nie przenosi fokusu na nagłówek widoku
  (`RoomScreen.tsx:600-657`; w zamkniętym pokoju go nie ma). Na telefonie dół ekranu zajmują emotki i pigułka czatu.
- Listy „Gracze” nie ma na odsłonie ani przy pominiętym pytaniu. W głosowaniu widać ją dopiero po własnym głosie
  (`src/components/room/RoundVoting.tsx:396-422`). Otwieranie głosowania musi więc mieć wejście także tam, gdzie listy
  nie ma (galeria w Fazie 3).
- Nowa odmowa zmienia cztery miejsca: `src/lib/rooms/errors.ts:21-49`, `PLANNED_ROUND_REFUSALS` w
  `tests/unit/room-errors.test.ts:56-84` oraz `src/lib/i18n/{pl,en}/room-errors.ts`. Każda odmowa to HTTP 409
  (`json-route.ts:227-233`).
- Nowa funkcja bazy wymaga wiersza w `SQL_SIGNATURES` i wierszy w `CASES` w `tests/unit/room-rpc-gate.test.ts:45-217`,
  `:276-583` (wzór `remove_player` `:161-166`, `:484-495`).
- Smoke zakłada pokój z hostem, Elą i Zosią, a potem host usuwa Zosię (`scripts/smoke.mjs:1070-1141`). Przed tym
  usunięciem jest miejsce na kroki głosowania. Nowe kroki nie zmieniają kroków S-09.
- Schemat wranglera zna `observability.logs.invocation_logs` (`node_modules/wrangler/config-schema.json`). Astro pisze
  błędy przez `console.error`, a własne linie gry idą przez `logEvent` (`src/lib/log.ts`). Po wyłączeniu zapisu wejść
  oba rodzaje zostają (decyzja 12; czy Cloudflare dokleja do nich nagłówki, sprawdza Karol po wdrożeniu).
- Budżety testów:
  - rejestracje w testach bazy: 27 z 30 na 5 minut (`context/foundation/test-plan.md:242`), nowy plik z jednym hostem
    daje 28;
  - e2e: 42 gry na przebieg wobec 60 na godzinę (`test-plan.md:428`), jedna nowa gra daje 43.

## What We're NOT Doing

- Prowadzący nie zatrzymuje głosowania (FR-032). Hosta nie da się usunąć głosowaniem (decyzja 1).
- Nie ma kilku głosowań naraz (decyzja 8) ani limitu otwarć na jednego gracza (decyzja 11, zasada anonimowości).
- Nie ma osobnego tekstu dla usuniętego głosowaniem (decyzja 10) ani śladu po usunięciu w bazie.
- Nie ma timerów. Głosowanie mierzy się pytaniami (decyzja 4).
- Informacji o końcu głosowania nie ma po przeładowaniu ani u spóźnionego (decyzja 13). Gra nie ogłasza otwarcia ani
  końca głosowania na czacie.
- Bez zmian w `cast_vote`, `finish_round`, `reveal_round`, `start_game`, `join_room`, `admit_latecomer` i `set_cohost`.
  Próg liczy się przy odczycie i przy ruchach, które zmniejszają listę graczy. Wzrost listy nigdy nie wywołuje usunięcia.
- Host nie dostaje osobnego tokenu gracza. Jego konto w logu bramki Supabase przez około dzień jest przyjętą granicą
  (decyzja 6).
- Gra nie buduje własnego zamiennika rekordu każdego wejścia, który znika z Cloudflare (decyzja 12).
- Usunięty dalej zna publiczny temat `live-sync:<roomId>` aż do końca gry (S-09, przegląd implementacji F2, Parked).
  Po usunięciu nie ma minimum graczy (S-09 F3).
- Gra nie rozpoznaje usuniętego pod innym nickiem. Host, który da mu nowy link, wpuszcza go z powrotem (decyzja 5).

## Implementation Approach

Droga A z researchu: przez czas głosowania nielogowana tabela w `private` pamięta, kto dał „Za”. Tabela nie ma grantów,
kolumny czasu, kolejności ani klucza obcego do `players`. Znika przy każdym końcu głosowania: przy usunięciu,
przepadnięciu, cofnięciu ostatniego „Za”, końcu gry i godzinnym sprzątaniu.

Kroki (a)–(d) z `remove_player` przechodzą do prywatnego pomocnika. Wołają go oba ruchy: usunięcie przez prowadzącego
i głos, który przekroczył próg. Pomocnik po każdym usunięciu sprawdza trwające głosowanie na nowo, więc spadek progu
albo zniknięcie ostatniego głosującego rozstrzyga się w tej samej transakcji.

Stan pokoju dostaje jeden nowy klucz `removal`. Klucz mówi, nad kim trwa głosowanie, podaje liczbę „Za”, próg, flagę
„ja dałem Za” (tylko dla tego ekranu) i listę graczy na przerwie.

Worker dostaje dwie trasy na wzór `remove.ts`. Gość z kontem przechodzi przez nie bez swojej sesji: middleware jej nie
czyta, a trasa woła bazę i dzwonek bez niej. W Cloudflare wyłączamy zapis wejść. Ekrany powstają po galerii wariantów
do wyboru Karola, jak w S-09. Kolejność wdrożenia:
najpierw baza, potem kod.

## Critical Implementation Details

- **Kopiuj najnowsze definicje.**
  - `room_lobby` i `remove_player`: `players_channel_key.sql`;
  - `open_next_round`: `game_length.sql`;
  - `drop_round_state` i `close_stale_games`: `guest_question_proposals.sql`.

  Przed kopiowaniem sprawdź jeszcze raz `grep -ln "function public.room_lobby(" supabase/migrations/*.sql`, i tak samo
  dla każdej z tych funkcji. Starsza kopia cofnęłaby po cichu kolor, współhosta, klucz kanału albo propozycje.

- **Kolejność w pomocniku usunięcia.** Jego kroki:
  - Najpierw kroki (a)–(b) z S-09.
  - Potem jawne skasowanie wiersza usuwanego w `removal_backers`. Tabela nie ma klucza obcego do `players`, więc nic
    nie skasuje go kaskadą.
  - Potem skasowanie wiersza gracza (c). Kaskada zabiera głosowanie, w którym był celem, razem z głosami „Za”, oraz
    jego przerwę.
  - Potem nowy link i nowy klucz kanału (d).
  - Na końcu sprawdzenie trwającego głosowania na nowo:
    - zero „Za”: koniec bez usunięcia i przerwa dla celu;
    - „Za” ≥ próg: usunięcie celu tym samym pomocnikiem.

  Drugie wywołanie zawsze się kończy, bo kaskada skasowała już głosowanie. Link zmienia się wtedy dwa razy w jednej
  transakcji, co niczemu nie szkodzi.

- **Odmowy jako dane, przed pierwszym zapisem; odpowiedź tylko `{ok:true}`.** Żaden DETAIL wyjątku nie może wypisać
  wiersza z parą. Odpowiedź ruchu nie mówi, czy ktoś został usunięty: ekrany dowiadują się tego z odświeżonego stanu
  (niezmienniki `first_live_round.sql:4-16`).
- **Wejście na pytanie N kończy wcześniejsze głosowanie w tej samej transakcji.** `open_next_round` przy rundzie
  o numerze N kasuje głosowanie z `opened_round + 2 <= N`. Celowi daje przerwę `free_from = N + 2` i kasuje przerwy
  z `free_from <= N`. Robi to tylko wtedy, gdy runda naprawdę się otworzyła. Gdy funkcja zwraca `false`, bo zabrakło
  pytań, nic się nie zmienia.
  - Przyjęty brzeg (przegląd planu, F6): w grze, której skończyły się pytania, nie ma pytania N + 2. `next_round`
    odpowiada wtedy `no_questions`, a pominięcie ostatniego pytania nic nie otwiera (`co_host_role.sql:256-258`,
    `:272-273`). Głosowanie i wiersze „Za” trwają więc do „Zakończ grę”, do „Jeszcze 5 pytań” (wtedy przepada przy
    właściwym numerze) albo do godzinnego sprzątania gier starszych niż 12 h. To dłużej niż dwa pytania z decyzji 4,
    ale twarda zasada dalej obowiązuje: wiersze znikają przy końcu gry i przy sprzątaniu. Bez kodu.
- **Kolejność wdrożenia: `db push` przed scaleniem kodu.** Stary Worker pomija nowy klucz `removal` i nie zna nowych
  funkcji. Nowy parser odrzuca stan bez `removal`.
- **Informacja o końcu stoi w nowym widoku.** Przepadnięcie przychodzi razem z ruchem prowadzącego, który zmienia
  widok, dlatego informacja należy do widoku, w którym karta zauważyła koniec (wzór `roleNotice`), i stoi do
  następnego takiego ruchu. Gdy jedno odświeżenie przynosi koniec głosowania nad X i otwarcie nad Y, karta pokazuje
  oba: informację o X i pasek Y. Drugi koniec w tym samym widoku (np. na jednej odsłonie najpierw „B zostaje”, potem
  „C nie ma już w pokoju”) zastępuje wcześniejszą informację: na ekranie stoi zawsze jedna, najnowsza (F5).

## Faza 1: Baza z dokumentami

### Overview

Faza dodaje tabele głosowania, ruchy „Za” i „Cofnij”, wspólny pomocnik usunięcia, przepadanie, przerwę, sprzątanie i
nowy klucz stanu pokoju. Do tego testy bazy, pgTAP, dokumenty z nazwami i próbny alarm na draft PR.

### Changes Required:

#### 1. Migracja

**File**: `supabase/migrations/<timestamp>_removal_vote.sql` (przez `npx supabase migration new removal_vote`)

**Intent**: Pokój głosuje nad usunięciem gracza, a gra przez czas głosowania pamięta tylko to, czego potrzebuje, żeby
nikt nie zagłosował dwa razy. Usunięcie idzie wspólną drogą S-09, a każdy koniec głosowania kasuje głosy „Za”.

**Contract**:

- Tabele: wszystkie `unlogged`, w `private`, z RLS, `revoke all … from public, anon, authenticated`, bez grantów i bez
  polityk. Żadna nie ma kolumny czasu ani kolejności.
  - `private.removal_votes`: `room_id uuid primary key references public.rooms on delete cascade` (jedno głosowanie
    na pokój, decyzja 8), `player_id uuid not null references public.players on delete cascade` (cel),
    `opened_round integer not null` (numer ostatniej rundy przy otwarciu, 0 w poczekalni).
  - `private.removal_backers`: `room_id uuid not null references private.removal_votes on delete cascade`,
    `player_id uuid not null` **bez** klucza obcego do `players` (wzór `round_voters`), `primary key (room_id, player_id)`.
    Celu tu nie ma, bo wynika z wiersza głosowania.
  - `private.removal_pauses`: `room_id uuid not null references public.rooms on delete cascade`,
    `player_id uuid not null references public.players on delete cascade` (cel; bez głosujących),
    `free_from integer not null` (numer pytania, od którego wolno znów głosować), `primary key (room_id, player_id)`.
- Pomocnicy w `private`, bez grantów, właściciel `postgres`, `set search_path = ''`:
  - `private.removal_needed(p_room_id uuid) returns integer`: `floor((count(players) − 1) / 2) + 1` (decyzja 2:
    3 graczy → 2, 5 → 3, 8 → 4, 12 → 6; 2 → 1).
  - `private.current_round_number(p_room_id uuid) returns integer`: numer ostatniej rundy, 0 gdy nie ma żadnej.
  - `private.settle_removal_vote(p_room_id uuid)`: rozstrzyga trwające głosowanie. Zero „Za”: kasuje głosowanie i daje
    przerwę `free_from = current_round_number + 2` (upsert). „Za” ≥ `removal_needed`: woła `remove_from_room` z celem.
    W pozostałych przypadkach nic nie zmienia.
  - `private.remove_from_room(p_room_id uuid, p_player_id uuid)`: kroki (a)–(d) z `remove_player` w obecnym brzmieniu,
    z jawnym skasowaniem wiersza usuwanego w `removal_backers` przed (c). Na końcu woła `settle_removal_vote`.
    Wołający trzyma blokadę wiersza pokoju.
- `public.remove_player` (`create or replace`, sygnatura bez zmian): te same odmowy i kolejność. Zamiast wpisanych kroków
  (a)–(d) woła `private.remove_from_room`. Odpowiedź dalej `{ok: true}`.
- `public.vote_to_remove(p_room_id uuid, p_nick text, p_player_token text default null) returns jsonb`,
  `security definer`, `set search_path = ''`, właściciel `postgres`. Najpierw `revoke execute … from public, anon,
authenticated`, potem `grant execute … to anon, authenticated`. To publiczny punkt wejścia, więc wszystkie kontrole są
  w środku. Kroki po kolei, a wszystkie odmowy przed pierwszym zapisem:
  - blokada wiersza pokoju `for update`;
  - wołający: host po `auth.uid() = rooms.host_id`, w każdym innym przypadku gracz po tokenie (jak `cast_vote`); token
    w złym formacie daje 22023; brak pokoju albo wołający spoza niego daje `room_unknown`;
  - pokój `closed` daje `room_closed`;
  - cel szuka się jak w `remove_player`; brak, host albo nick dłuższy niż 100 znaków daje `player_unknown`;
  - cel jest wołającym: `removal_self`;
  - trwa głosowanie nad kimś innym: `removal_busy`;
  - nie trwa żadne głosowanie, a cel ma przerwę z `free_from > current_round_number`: `removal_paused`;
  - wołający ma już „Za” w tym głosowaniu: `removal_already_for`;
  - zapisy: gdy głosowania nie ma, wstawia je z `opened_round = current_round_number`; przerwa z
    `free_from <= current_round_number` nie blokuje otwarcia. Potem wstawia wołającego do `removal_backers` i woła
    `settle_removal_vote`;
  - odpowiedź dokładnie `{ok: true}`.
- `public.withdraw_removal_vote(p_room_id uuid, p_nick text, p_player_token text default null) returns jsonb`: ta sama
  tożsamość, blokada i odmowy `room_unknown` i `room_closed`. Gdy nie trwa głosowanie nad tym nickiem albo wołający nie
  ma w nim „Za”, odpowiada `removal_not_for`. Inaczej kasuje wiersz wołającego i woła `settle_removal_vote`, więc
  ostatnie „Za” kończy głosowanie i daje przerwę (decyzje 7 i 11). Odpowiedź `{ok: true}`. Granty jak wyżej.
- `private.open_next_round` (`create or replace`): po wstawieniu rundy o numerze `p_number` kasuje głosowanie pokoju
  z `opened_round + 2 <= p_number` i daje celowi przerwę `free_from = p_number + 2` (decyzje 4 i 11). Kasuje też
  przerwy pokoju z `free_from <= p_number`.
- `private.drop_round_state`: kasuje głosowanie (kaskada zabiera głosy „Za”) i przerwy pokoju.
- `private.close_stale_games`: w gałęzi poczekalni starszej niż 12 h kasuje głosowanie i przerwy razem z propozycjami.
  Gałąź gier w toku robi to przez `drop_round_state`.
- `public.room_lobby` (`create or replace`, sygnatura bez zmian): nowy klucz `removal`, obecny u każdego gracza pokoju,
  także u celu:
  `{ vote: null | { nick, votes_for, needed, me_for }, paused: [{ nick, free_from }] }`.
  - `votes_for` to `count(removal_backers)`, a `needed` to `removal_needed`.
  - `me_for` to `true` tylko wtedy, gdy wołający ma „Za”. Nikt nie dostaje cudzej flagi ani listy głosujących.
  - `paused` zawiera tylko przerwy z `free_from > current_round_number`, uporządkowane po `seat`.
  - Pozostałe klucze bez zmian, granty powtórzone jak w poprzednich migracjach.
- Nagłówek migracji opisuje, kogo wolno usunąć i kto głosuje (decyzje 1–2), cykl życia głosowania (4, 7, 8, 11),
  granicę anonimowości (6, research Summary 1), kolejność wdrożenia (najpierw baza, potem kod) i przyjęty brzeg gry bez
  pytań (głosowanie trwa do końca gry albo sprzątania, F6).

#### 2. Testy bazy

**File**: `tests/db/removal-vote.test.ts` (nowy), `tests/db/support/rounds.ts`, `tests/db/round-anonymity.test.ts`

**Intent**: Dowieść decyzji 1–11 z wyroczni PRD i `change.md`, nie z kodu. Przed pisaniem przeczytaj
`context/foundation/test-plan.md` §6.

**Contract**:

- `removal-vote.test.ts` ma jednego hosta na plik. Kolejne pokoje zakłada przez `seedRoom(host, { confirmClose: true })`.
  Przypadki:
  - Kontrola pozytywna: w poczekalni z hostem, A i B gość A otwiera głosowanie nad B i dostaje dokładnie `{ok: true}`.
    Każdy ekran widzi `removal.vote = { nick: B, votes_for: 1, needed: 2 }`, przy czym `me_for` jest `true` tylko u A,
    a u B jest `false`.
  - Usunięcie: host daje „Za” i B zostaje usunięty. Token B przy `room_lobby` daje `null`. `link_token` i `channel_key`
    są nowe, `removal.vote` jest `null`, B nie ma w `paused`. Ten sam nick wchodzi nowym kodem.
  - Progi z decyzji 2 na co najmniej dwóch pokojach:
    - 5 graczy: dwa „Za” nie usuwają, trzecie usuwa;
    - 2 graczy: otwarcie przez hosta usuwa od razu.
  - Kto może być celem: współhost tak, host nie (`player_unknown`). Współhost i host głosują jak każdy.
  - Cofnięcie: A cofa przy dwóch „Za” i licznik spada z 2 do 1. Cofnięcie bez własnego „Za” daje `removal_not_for`.
    Ostatnie cofnięcie kończy głosowanie i daje przerwę z `free_from = numer + 2`. Otwarcie nad tym celem przed tym
    numerem daje `removal_paused`, a od tego numeru działa.
  - Przepadnięcie w grze: otwarte przy pytaniu 1 trwa przez pytanie 2, przy wejściu na pytanie 3 (przez pominięcia)
    znika z przerwą `free_from = 5`.
  - Przepadnięcie w poczekalni: otwarte w poczekalni trwa przez pytanie 1 i znika przy pytaniu 2.
  - `end_game` kończy głosowanie bez przerwy, a „Nowa gra” zostawia pustą `removal`.
  - Prowadzący usuwa (`remove_player`):
    - gracza, który nie głosował, i próg spada do zebranych głosów: cel znika w tym samym ruchu;
    - ostatniego głosującego „Za”: głosowanie się kończy, cel dostaje przerwę;
    - głosującego „Za”, który nie był ostatni: 5 graczy, „Za” od A i hosta (`votes_for` 2, `needed` 3); host usuwa A,
      więc zostaje 4 graczy z progiem 2, a `votes_for` spada do 1 i cel zostaje (bez jawnego skasowania wiersz A
      liczyłby się dalej i cel wyleciałby przy jednym prawdziwym głosie);
    - sam cel: głosowanie znika bez przerwy.
  - Runda w toku: usunięcie głosowaniem gracza, który nie zagłosował w rundzie, odsłania rundę, gdy reszta już
    zagłosowała (krok (a)).
  - Spóźniony po „Wpuść” podnosi `needed` i może dać „Za”. Powrót z innego urządzenia (S-04) zostawia `me_for` na
    `true`.
  - Odmowy z argumentami, które przepuszczone coś by zmieniły (głosowanie, licznik albo gracz bez zmian):
    `removal_self`, `removal_busy`, `removal_already_for`, `removal_paused`, `player_unknown` (nick hosta, nieznany
    nick, 101 znaków, już usunięty), `room_closed`, `room_unknown` (`anon` bez tokenu, token z innego pokoju, token
    usuniętego), token w złym formacie 22023.
- `support/rounds.ts`: `removal` w `LOBBY_KEYS`, z komentarzem w stylu pozostałych (`:275-287`). Tytuły testów, które
  wypisują klucze, też dostają `removal`.
- `round-anonymity.test.ts`: trzy nowe tabele na liście tabel nieosiągalnych przez REST (`:69-78`).

#### 3. Widok twórcy (pgTAP)

**File**: `supabase/tests/round_creator_view.test.sql`

**Intent**: Przypiąć to, czego klucz publishable nie widzi: tabele bez śladu poza głosowaniem i właściwe uprawnienia
funkcji.

**Contract**:

- Każda z trzech tabel jest nielogowana (`relpersistence = 'u'`) i nie ma uprawnień dla `public`, `anon` i
  `authenticated` (wzór `question_proposals`, `:1865`, `:1870`). Ogólne asercje (`:479-540`, `:1296-1304`) obejmują
  nowe tabele same.
- `removal_backers` ma dokładnie kolumny `room_id` i `player_id`, bez klucza obcego do `players`.
- Fakty funkcji:
  - `vote_to_remove` i `withdraw_removal_vote`: jedna wersja, `security definer`, `search_path=''`, właściciel
    `postgres`, `execute` dla `anon` i `authenticated`;
  - pomocnicy: bez `execute` dla `public`, `anon` i `authenticated`;
  - `remove_player` i `room_lobby`: nadal w jednej wersji z tymi samymi grantami.
- Pozostałe wiersze: po usunięciu głosowaniem, przepadnięciu, ostatnim cofnięciu, `end_game`, „Nowej grze” i obu
  gałęziach `close_stale_games` (wzór `:2245-2370`, `:2491-2575`) tabele `removal_votes` i `removal_backers` pokoju są
  puste. `removal_pauses` ma wiersz tylko po przepadnięciu i ostatnim cofnięciu.
- Usunięcie głosującego przez prowadzącego (`remove_player`), gdy głosowanie trwa dalej: `removal_backers` nie ma
  żadnego wiersza z `player_id` usuniętego, a wiersze pozostałych głosujących zostają. To jedyna droga, na której
  jawne skasowanie w `remove_from_room` coś zmienia (usuwany głosowaniem cel nie ma wiersza „Za”, a głosy znikają
  kaskadą z `removal_votes`).
- `plan(N)` podniesiony o liczbę nowych asercji (dziś 512, `:92`).

#### 4. Dokumenty z nazwami

**File**: `context/foundation/prd.md`, `AGENTS.md`, `context/domain/glossary.md`, `context/foundation/test-plan.md`

**Intent**: Decyzje Karola 1–13 i nazwy z kodu zapisane przed Workerem i ekranami. Wyjątek w twardej zasadzie
anonimowości trafia do `AGENTS.md` razem z kodem, który go potrzebuje.

**Contract**:

- PRD:
  - FR-032 (`prd.md:160`): zdanie „once it has lapsed, anyone can open it again” zastępuje przerwa dla tej samej osoby
    (decyzja 11). Dochodzą „Cofnij”, jedno głosowanie naraz, liczba „Za” i ten sam ekran usuniętego (decyzje 7–10).
  - Pod FR-032 dopisek „Uzupełnienie 2026-12-04” z decyzjami 7–13.
  - NFR (`:170`): przez czas głosowania tylko ekran samego głosującego dostaje wiadomość, że dał „Za”. Konto hosta jest
    w logu bramki Supabase przez około dzień (decyzja 6). Zapis wejść w Cloudflare jest wyłączony (decyzja 12).
  - Open Question 9 (`:244`) rozstrzygnięte decyzjami 7–11.
- `AGENTS.md:7`: drugi nazwany wyjątek, w języku pliku, mniej więcej tak:
  „The other exception is a removal vote (FR-032): who voted for it lives in the unlogged `private.removal_backers`
  (no grants, no time or order column, no foreign key to `players`) only while the vote runs, and is deleted at the
  removal, the lapse, the withdrawal of the last vote for it, the voter's removal, the game's end and the hourly sweep;
  only the voter's own screen gets back that it voted for it (`room_lobby`, `removal.vote.me_for`), and no answer, log
  line or other screen says who voted. Accepted boundary, as for rounds: the game's creator watching the database live,
  and the host's account in Supabase's gateway log for about a day when the host votes
  (context/changes/removal-vote/change.md, decision 6).”
- Słownik:
  - nowe wiersze „głosowanie nad usunięciem” (`vote_to_remove`, `removal_votes`, `removal` w stanie pokoju; unikać
    „vote kick”, „kick” i samego „głos”), „głos »Za«” (`removal_backers`, `me_for`, `withdraw_removal_vote`; unikać
    „głos” bez dopowiedzenia) i „przerwa” (`removal_pauses`, `free_from`);
  - wiersz „usunięcie gracza” (`:60`) mówi o obu drogach;
  - wiersz „głos” (`:16`) zostaje dla rundy.

  Angielskie słowa dochodzą w Fazie 3, z gotowymi tekstami.

- `test-plan.md` §6.2: `removal-vote` 1 na liście kont i 28 kont na przebieg (`:242`). §6.3: `removal` w zestawie
  kluczy. Po próbnym alarmie wpis w „Break-check”.

### Success Criteria:

#### Automated Verification:

- Bramka lokalna przechodzi: `npm run lint`, `npx astro check`, `npm test`, `npm run build`
- `npx prettier --check` dla nowych i zmienionych plików `.md` przechodzi
- Draft PR do `main` (push za zgodą Karola): CI zielone we wszystkich jobach, w `db` nowe testy `removal-vote.test.ts` i nowe asercje pgTAP przechodzą
- Próbny alarm: tymczasowy commit zapala tylko przewidziane testy; po `git revert` CI zielone

#### Manual Verification:

- Karol czyta streszczenie migracji po ludzku (kto głosuje, kiedy pokój usuwa, kiedy głosowanie przepada, przerwa, co dostaje każdy ekran, co leży w bazie i jak długo) i je akceptuje

**Implementation Note**: Próbny alarm według `test-plan.md` §6.2 „Break-check”. Jeden tymczasowy commit ma dwa
uszkodzenia, bo każde zapala inne testy:

- (a) `open_next_round` nie kasuje głosowania;
- (b) `remove_from_room` nie kasuje wiersza usuwanego w `removal_backers`.

Przewidywania zapisz przed pushem, a opis commita wymienia z nazwy każdy test, który ma zaświecić:

- (a): oba przypadki przepadnięcia w `removal-vote.test.ts` i pgTAP „pozostałe wiersze po przepadnięciu”;
- (b): w `removal-vote.test.ts` oba przypadki usunięcia głosującego przez prowadzącego (ostatni i nie ostatni) oraz
  pgTAP „usunięcie głosującego przez prowadzącego”. pgTAP „pozostałe wiersze po usunięciu głosowaniem” zostaje
  zielony, bo cel nie ma wiersza „Za”.

Tymczasowej migracji nigdy nie wgrywamy. Na końcu `git diff main...HEAD -- supabase/migrations` pokazuje tylko
migrację zmiany. Po fazie pauza na akceptację Karola.

---

## Faza 2: Serwer gry

### Overview

Faza dodaje trasy ruchów „Za” i „Cofnij”, odmowy z tekstami, nowy klucz w stanie pokoju i wołanie bazy bez sesji dla
gościa z kontem. Wyłącza też zapis wejść w Cloudflare oraz dokłada testy jednostkowe i kroki smoke.

### Changes Required:

#### 1. Zapis wejść w Cloudflare

**File**: `wrangler.jsonc`, `AGENTS.md`, `context/foundation/infrastructure.md`

**Intent**: Cloudflare nie trzyma już rekordu każdego wejścia z adresem IP (decyzja 12).

**Contract**:

- `wrangler.jsonc`: `"observability": { "enabled": true, "logs": { "invocation_logs": false } }`, z komentarzem, który
  podaje powód i wskazuje decyzję 12.
- `AGENTS.md:7`: do wyjątku z Fazy 1 dochodzi zdanie, mniej więcej: „Workers invocation logs stay off (`wrangler.jsonc`,
  `observability.logs.invocation_logs: false`): they would keep every request with the player's IP for 7 days, and the
  order of a room's first requests gives the nick (decision 12).”
- `infrastructure.md:191`: Workers Logs bez zapisu wejść. Zostają linie `logEvent`, błędy i `wrangler tail`.

#### 2. Klient bazy bez sesji

**File**: `src/lib/supabase.ts`, `src/middleware.ts`, test jednostkowy middleware (nowy, np.
`tests/unit/middleware-session.test.ts`)

**Intent**: Gość zalogowany na swoje konto nie zostawia go w logu bramki Supabase przy głosie nad usunięciem.
Baza i tak rozpoznaje go po tokenie (research, Summary 2). Żadne wywołanie Supabase w tym żądaniu nie niesie jego sesji:
ani trasa, ani middleware (przegląd planu, F1).

**Contract**:

- Nowa funkcja obok `createClient`, z tą samą strażą klucza `sb_publishable_` (`:9`). Klient nie czyta ciasteczek i nie
  zapisuje sesji (`getAll: () => []` i pusty `setAll`, albo `persistSession: false`). Używają jej tylko nowe trasy, gdy
  ciasteczko gracza pasuje do `PLAYER_TOKEN_PATTERN`, do wywołania bazy i do `ringLobby`. W każdym innym przypadku trasa
  bierze `createClient`, bo host głosuje sesją (decyzja 6).
- `src/middleware.ts`: dla POST na `/api/rooms/<id>/removal-vote` i `/api/rooms/<id>/removal-withdraw`, gdy ciasteczko
  `mlt_player_<id>` tego pokoju pasuje do `PLAYER_TOKEN_PATTERN`, middleware nie woła `readUser` i ustawia
  `locals.user = null`. Bez takiego ciasteczka czyta użytkownika jak dziś (host). Komentarz wskazuje F1 i decyzję 6.
- Test middleware: z ważnym ciasteczkiem gracza `auth.getUser` nie jest wołane ani razu; bez ciasteczka, przy innej
  trasie i przy GET jest wołane raz.

#### 3. Trasy ruchów

**File**: `src/pages/api/rooms/[id]/removal-vote.ts`, `src/pages/api/rooms/[id]/removal-withdraw.ts` (nowe),
`src/lib/rooms/server.ts`, `src/components/room/room-actions.ts`

**Intent**: Ekran gracza otwiera głosowanie, daje „Za” albo je cofa, a pozostałe ekrany dowiadują się o tym dzwonkiem.

**Contract**:

- Obie trasy mają kształt `remove.ts`:
  - `refuseForeignPost`, potem `UUID_PATTERN`, `readJsonBody` i `bodyNick` (`{ nick }`);
  - ciasteczko gracza, a bez sesji i bez tokenu odpowiedź `OUTSIDE_ROOM`;
  - klient bazy według #2;
  - wywołanie bazy, `ringLobby` po sukcesie i `actionAnswer`.

  `OP` to `"removal-vote"` i `"removal-withdraw"`. Trasa nie loguje `hasUser`, `hasPlayerCookie` ani niczego o
  wołającym. Jedyna linia logu to `{op, outcome, roomId[, status]}`.

- `server.ts`: `voteToRemove(supabase, roomId, nick, playerToken)` i `withdrawRemovalVote(…)` przez `callRpc` z
  argumentami `{p_room_id, p_nick, p_player_token}` i `actionResult` (wzór `removePlayer`, `:646-659`).
- `room-actions.ts`: `"removal-vote"` i `"removal-withdraw"` w unii `RoomAction` (`:32-56`).

#### 4. Stan pokoju w kodzie

**File**: `src/lib/rooms/shared.ts` i miejsce, które składa `RoomView` z `LobbyState` (wzór `own_proposals` i `me_voted`)

**Intent**: Ekrany znają trwające głosowanie, liczbę „Za”, próg, własne „Za” i listę graczy na przerwie.

**Contract**:

- `LobbyState.removal` to `{ vote: { nick: string; votes_for: number; needed: number; me_for: boolean } | null;
paused: { nick: string; free_from: number }[] }`. Nazwy jak w `room_lobby`, w snake_case, tak jak `me_voted` i
  `own_proposals` (`shared.ts:36-45`, `:158-172`); smoke (#7) czyta je w tej postaci z `/api/rooms/<id>/lobby`.
- `parseLobbyState` odrzuca stan bez klucza `removal` (`fail("removal")`), a komentarz `:506-513` dostaje
  `*_removal_vote.sql`. Parser odrzuca też zły kształt: liczbę ujemną albo niecałkowitą, `needed < 1` i nick, którego
  nie ma na liście graczy.
- `RoomView.removal` ma ten sam kształt. Ekran wylicza z `me`, czy sam jest celem.

#### 5. Odmowy i ich teksty

**File**: `src/lib/rooms/errors.ts`, `tests/unit/room-errors.test.ts`, `src/lib/i18n/pl/room-errors.ts`,
`src/lib/i18n/en/room-errors.ts`

**Intent**: Każda nowa odmowa ma własne, prawdziwe zdanie w obu językach.

**Contract**: kody `removal_self`, `removal_busy`, `removal_paused`, `removal_already_for` i `removal_not_for` trafiają
do `ROUND_REFUSALS`, z komentarzem (`:7-20`), oraz do `PLANNED_ROUND_REFUSALS`, z cytatem z planu (`:36-55`). Teksty PL
i EN są robocze. Ostateczne słowa ustala galeria w Fazie 3 (np. `removal_paused` może podać numer pytania z `paused`).

#### 6. Testy jednostkowe

**File**: `tests/unit/room-rpc-gate.test.ts`, `tests/unit/room-state.test.ts`, `tests/unit/room-errors.test.ts`, test
middleware z #2

**Intent**: Trasy wołają właściwe funkcje bazy z właściwymi argumentami, a parser przepuszcza tylko poprawny stan.

**Contract**:

- `room-rpc-gate`: `vote_to_remove` i `withdraw_removal_vote` w `SQL_SIGNATURES`, z komentarzem `migracja:linia`. W
  `CASES` każda funkcja ma dwa wiersze: hosta z tokenem `null` i gościa z `PLAYER_TOKEN`.
- `room-state`: poprawny `removal` bez głosowania i z głosowaniem, brak klucza daje `fail("removal")`, a złe kształty
  są odrzucane. Literały `RoomView` w innych testach jednostkowych dostają `removal`.

#### 7. Smoke

**File**: `scripts/smoke.mjs`

**Intent**: Prawdziwe trasy na produkcji po wdrożeniu dowodzą otwarcia, liczby, cofnięcia i przerwy, bez zmiany kroków
S-09.

**Contract**: w `removeSteps` (`:1078`), przed „host removes Zosia”, dochodzą kroki:

1. Ela otwiera głosowanie nad Zosią i dostaje 200.
2. Stan pokoju Eli ma `removal.vote = { nick: "Zosia", votes_for: 1, needed: 2, me_for: true }`.
3. Stan pokoju Zosi ma to samo głosowanie z `me_for: false`.
4. Ponowne „Za” Eli daje 409 `removal_already_for`.
5. „Za” Zosi nad sobą daje 409 `removal_self`.
6. Ela cofa i dostaje 200.
7. Ponowne otwarcie przez Elę daje 409 `removal_paused`.

Potem dzisiejsze kroki S-09: host usuwa Zosię, a kaskada zabiera jej przerwę. Kroki są pomijane razem z listą przy
`SMOKE_LIST=0`. Komentarz z listą tras (`:537`) dostaje dwie nowe.

### Success Criteria:

#### Automated Verification:

- Bramka lokalna przechodzi: `npm run lint`, `npx astro check`, `npm test`, `npm run build`
- CI na PR zielone, w tym `smoke` z nowymi krokami głosowania nad usunięciem
- `npm run build` nie zgłasza ostrzeżenia wranglera o nieznanym polu w `observability`

**Implementation Note**: Serwer deweloperski łączy się z bazą produkcyjną (`.dev.vars`), więc nowych tras nie da się
przeklikać przed `db push`. Robi to krok 4.2. Po fazie pauza na akceptację Karola.

---

## Faza 3: Ekrany

### Overview

Najpierw warianty i wybór Karola. Dopiero potem ekrany: otwarcie głosowania, pasek z „Za” i „Cofnij”, widok usuwanego,
informacja o końcu i odmowy. Do tego podglądy, fokus, zdania dla czytnika ekranu i e2e.

### Changes Required:

#### 1. Warianty do wyboru

**File**: `/dev/room-states` (tymczasowe stany wariantów) i strona HTML w scratchpadzie z „Co oceniasz”

**Intent**: Karol wybiera wygląd na zrzutach, zanim powstaną ekrany. To jego decyzja, nawet w trybie samodzielnym.

**Contract**: galeria na wzór S-09 (`context/changes/remove-player-new-link/plan.md:223-233`):

- laptop jako całe okno gry 1:1 i telefon w prawdziwej wielkości;
- headless Chrome przez Playwright z `channel: "chrome"` i ukrytym `astro-dev-toolbar`;
- strona otwarta w Chrome Karola, z numerami do odpowiedzi jednym słowem.

Do wyboru:

- (1) gdzie gracz otwiera głosowanie: przy nicku na liście „Gracze” w poczekalni i w głosowaniu po własnym głosie oraz
  wejście tam, gdzie listy nie ma (odsłona, pominięte pytanie, głosowanie przed własnym głosem);
- (2) potwierdzenie otwarcia, także w pokoju dwuosobowym, gdzie otwarcie usuwa od razu;
- (3) pasek nad widokiem: „Trwa głosowanie nad X”, „Za: n z m potrzebnych”, „Za” albo „Cofnij”; laptop i telefon;
  poczekalnia, głosowanie, odsłona;
- (4) widok usuwanego (pasek bez przycisku);
- (5) informacja o końcu w obu przypadkach, także u celu, który zostaje;
- (6) gracz na przerwie na liście i w wejściu bez listy (ukryty przycisk albo wyłączony z „od pytania N”) i odmowy
  `removal_busy` i `removal_paused`;
- (7) to samo po angielsku (`?lang=en`).

Wybór Karola trafia do Progress (3.4). Tymczasowe stany wariantów znikają z `/dev/room-states` po wyborze.

#### 2. Ekrany pokoju

**File**: `src/components/room/RoomScreen.tsx` i nowe komponenty w `src/components/room/` (nazwy według wybranych
wariantów, np. `RemovalVoteBar.tsx`, `RemovalVoteButton.tsx`), `src/components/room/RoomLobby.tsx`,
`src/components/room/RoundVoting.tsx`, `src/components/room/VotingTiles.tsx` i widoki odsłony i pominięcia według
wyboru, `scripts/ui-literals.mjs`

**Intent**: Wybrane warianty na tokenach i wspólnych powierzchniach. Pasek widzi każdy gracz w każdym stanie oprócz
zamkniętego pokoju.

**Contract**:

- Pasek stoi nad widokiem, poza `contentRef`, w miejscu z `RoomScreen.tsx:600-657`. W wariancie listy pasek i lista
  biorą wzór z `TILE_LIST` i `LEADER_LINE` (`VotingTiles.tsx:45`).
- Przycisk otwarcia z potwierdzeniem bierze wzór z `RemovePlayerButton.tsx:48-176`: `aria-disabled` w trakcie
  i czekanie na odświeżony stan przed ponownym włączeniem (S-09 F1, `refreshes`).
- Informacja o końcu ma wzór `roleNotice`: karta porównuje poprzedni i nowy `removal.vote` oraz listę graczy.
  - „X nie ma już w pokoju”, gdy X zniknął z listy;
  - „…X zostaje”, gdy X dalej na niej jest.

  Informacja jest kluczowana widokiem, w którym karta zauważyła koniec, i nie pokazuje się po przeładowaniu. Nowszy
  koniec w tym samym widoku zastępuje starszą informację. Stany porównuje czysta funkcja z #3, a karta tylko trzyma
  jej wynik.

- Nowe pliki na tokenach trafiają na listę w `scripts/ui-literals.mjs`. Nowa para tekstu na powierzchni dostaje wiersz
  w `scripts/contrast.mjs`.

#### 3. Fokus i czytnik ekranu

**File**: `src/components/room/focus.ts` (jeśli trzeba), `src/lib/rooms/announce.ts`, `tests/unit/announce.test.ts`,
`src/lib/rooms/removal-notice.ts` i `tests/unit/removal-notice.test.ts` (nowe)

**Intent**: Własny ruch nie gubi fokusu, a czytnik mówi o otwarciu i końcu głosowania raz, bez powtórek przy
przełączeniu języka.

**Contract**:

- Fokus:
  - „Za” zamienione w „Cofnij”, i odwrotnie, przez własny ruch: fokus zostaje na przycisku w tym samym miejscu
    (`focus.ts:69-129`);
  - przycisk otwarcia, który własny ruch zabrał: fokus wraca do paska;
  - „Anuluj” w potwierdzeniu: fokus wraca na przycisk otwarcia;
  - cudzy ruch nigdy nie przenosi fokusu.
- Czytnik:
  - zdania o otwarciu (u celu w drugiej osobie) i o końcu idą przez `useSpoken` (`src/lib/i18n/react.tsx`);
  - zmiany liczby „Za” czytnik nie ogłasza, bo są w treści paska;
  - zdania powstają w `announce.ts` z testami jak `roleAnnouncement` (`:53-57`).
- Informacja o końcu (F5): `removal-notice.ts` ma czystą funkcję, która z poprzedniego i nowego stanu pokoju (`removal`
  i lista graczy) zwraca `null`, „X nie ma już w pokoju” albo „X zostaje” (rodzaj i nick, bez tekstu). Testy
  jednostkowe obejmują:
  - usunięcie głosowaniem;
  - cofnięcie ostatniego „Za”;
  - przepadnięcie razem z ruchem prowadzącego, który zmienia widok;
  - usunięcie celu przez prowadzącego;
  - koniec nad X i otwarcie nad Y w jednym odświeżeniu (informacja o X);
  - drugi koniec w tym samym widoku (zastępuje pierwszy);
  - brak głosowania przed i po (`null`), także przy zmianie listy bez głosowania.
- Ruch w pasku dostaje tylko `motion-safe:` z `tw-animate-css` i nie odlicza czasu.

#### 4. Teksty i słownik

**File**: `src/lib/i18n/pl/room.ts`, `src/lib/i18n/en/room.ts`, `src/lib/i18n/{pl,en}/room-errors.ts`,
`context/domain/glossary.md`

**Intent**: Każde zdanie ekranu jest w obu słownikach, w słowach wybranych na galerii.

**Contract**:

- Nowy obszar słownika `removalVote`: pasek, przyciski, potwierdzenie, informacja o końcu, zdania czytnika, etykiety
  `aria-label` z nickiem i ostateczne teksty odmów.
- Słownik domeny dostaje wiersz w tabeli „Angielskie słowa ekranów” dla głosowania nad usunięciem, „Za” i „Cofnij”.
- Ekran sprawdzony z `?lang=xx` (bez tekstu poza słownikiem).

#### 5. Podglądy i stany kontrolek

**File**: `src/pages/dev/room-states.astro`, `src/pages/dev/room-window.astro`, `src/pages/dev/ui-kitchen-sink.astro`

**Intent**: Każdy nowy stan da się obejrzeć bez gry, w obu językach.

**Contract**:

- `/dev/room-states`: grupa „Gra: głosowanie nad usunięciem”, obok grupy S-09 (`:3629`). Stany:
  - poczekalnia: głosujący „Za”, gracz bez głosu, cel;
  - głosowanie przed własnym głosem i po nim;
  - odsłona z paskiem;
  - gracz na przerwie;
  - informacja „nie ma już w pokoju” i informacja „zostaje”;
  - odmowa.
- `/dev/room-window`: pasek na odsłonie u hosta i u gościa (pasek zmienia okno), z nowymi polami `Sample`
  (`:326-356`, mapowanie `:1348-1363`).
- `/dev/ui-kitchen-sink`: wiersz nowych przycisków (otwarcie, „Za”, „Cofnij”) we wszystkich stanach albo „nie
  dotyczy” z powodem.

#### 6. E2E

**File**: `tests/e2e/removal-vote.spec.ts` (nowy), `context/foundation/test-plan.md`

**Intent**: Prawdziwa przeglądarka z czterema graczami dowodzi tego, czego testy bazy nie widzą: paska u wszystkich,
braku „Za” u celu, informacji o końcu i ekranu usuniętego.

**Contract**:

- Projekt `chromium`, jedna gra (`openRoom`): host, A, B i C, czyli próg 2.
- Kroki:
  1. Gra startuje, a A na odsłonie pytania 1 otwiera głosowanie nad B wejściem bez listy.
  2. Wszystkie cztery ekrany widzą „Za: 1 z 2”. B nie ma przycisku „Za” ani „Cofnij”.
  3. A cofa, więc B zostaje. Host, B i C widzą informację, że B zostaje. Wejście dla B jest ukryte albo wyłączone
     według wyboru Karola.
  4. A otwiera głosowanie nad C, host daje „Za” i C zostaje usunięty.
  5. Na karcie C jest „Usunięto cię z pokoju”. Pozostali widzą informację, że C nie ma już w pokoju. Host widzi „Link
     dla graczy się zmienił”.
- Wyrocznia to decyzje 2, 3, 7, 9, 10, 11 i 13. Elementy szuka się po roli i nazwie (nazwa radia to sam nick).
- `test-plan.md`: plik na liście §6, a w budżecie gier 43 gry na przebieg (`:428`).

### Success Criteria:

#### Automated Verification:

- Bramka lokalna przechodzi: `npm run lint` (w tym `scripts/ui-literals.mjs` z nowymi plikami i `scripts/contrast.mjs`), `npx astro check`, `npm test`, `npm run build`
- CI na PR zielone, w `e2e` nowa `removal-vote.spec.ts` przechodzi, a e2e otwiera 43 gry na przebieg
- Próbny alarm e2e: tymczasowy commit zapala tylko przewidziane kroki; po `git revert` CI zielone

#### Manual Verification:

- Karol wybiera warianty (gdzie otwiera się głosowanie, potwierdzenie, pasek, widok usuwanego, informacja o końcu, przerwa i odmowy) na zrzutach
- Karol ocenia zrzuty gotowych stanów (głosujący, gracz bez głosu, cel, przerwa, oba końce, odmowa; poczekalnia, głosowanie i odsłona) na laptopie i telefonie, po polsku i po angielsku

**Implementation Note**: Najpierw warianty i wybór Karola (3.4), dopiero potem ekrany. Próbny alarm e2e: tymczasowy
commit ukrywa informację o końcu. Przewidywanie: czerwone są tylko kroki informacji w `removal-vote.spec.ts`. Po fazie
pauza na akceptację Karola.

---

## Faza 4: Wdrożenie

### Overview

Faza wgrywa bazę przed kodem, potem Karol scala PR. Na koniec smoke na produkcji, sprawdzenie jednej linii logu
w panelu Cloudflare i gra z ekipą.

### Changes Required:

#### 1. Baza na produkcji

**Intent**: Nowe funkcje i klucz `removal` są w bazie produkcyjnej, zanim wejdzie kod, który ich wymaga.

**Contract**:

- PR nie jest szkicem i ma zielone CI.
- `npx supabase db push --dry-run`, potem `npx supabase db push`, potem `npx supabase migration list`. Każde polecenie
  za zgodą Karola i nie z eduroam.
- Ostrzeżenie Advisors o grancie dla `anon` przy nowych funkcjach jest zamierzone.
- Wpis w `context/deployment/deploy-plan.md`, „Wgrane migracje”.

#### 2. Przeklikanie na serwerze dev

**Intent**: Zmieniony kod uruchomiony choć raz przed scaleniem (`context/foundation/lessons.md`, „Po poprawkach…”).

**Contract**: na serwerze dev, który po `db push` łączy się z bazą produkcyjną, sesja otwiera pokój z trzema kartami.
Przeklikuje otwarcie, „Za”, „Cofnij”, przerwę, usunięcie i oba warianty informacji o końcu. Potem zamyka grę.

#### 3. Scalenie i smoke

**Intent**: Kod na produkcji, a prawdziwe trasy sprawdzone smoke'iem.

**Contract**:

- Karol scala PR przez `! gh pr merge <n> --merge`.
- Potem jeden przebieg `BASE_URL=https://most-likely-to.charlesonthewave.workers.dev npm run smoke`, za zgodą. Liczbę
  kroków bierz z pierwszego wyjścia.

#### 4. Linia logu w panelu

**Intent**: Potwierdzić, że po wyłączeniu zapisu wejść żadna przechowana linia nie łączy adresu IP z ruchem (decyzja 12).

**Contract**:

- Karol, przed pierwszą grą z ekipą, otwiera w panelu Cloudflare (Workers Logs) jedną linię `logEvent` z przebiegu
  smoke, np. `op: "removal-vote"`, i sprawdza, czy ma nagłówki żądania albo `cf-connecting-ip`.
- Gdy ich nie ma: zapis w Progress.
- Gdy są: osobny mały PR z `"observability": { "enabled": true, "logs": { "enabled": false } }`, czyli bez
  przechowywania logów (część decyzji 12), wdrożony przed pierwszą grą z ekipą, z dopiskiem w `change.md` i
  `infrastructure.md`.

### Success Criteria:

#### Automated Verification:

- `npx supabase migration list` pokazuje nową migrację lokalnie i zdalnie

#### Manual Verification:

- Sesja przeklikuje na serwerze dev (baza produkcyjna po `db push`) otwarcie, „Za”, „Cofnij”, przerwę, usunięcie i oba warianty informacji o końcu w trzech kartach
- Karol scala PR
- Smoke na produkcji zielony (po scaleniu, jeden przebieg za zgodą Karola)
- Karol sprawdza w panelu Cloudflare jedną linię logu z przebiegu smoke: bez adresu IP i nagłówków żądania (gdy są, mały PR bez przechowywania logów przed pierwszą grą z ekipą)
- Karol z ekipą: ktoś otwiera głosowanie, pasek i „Za: n z m” widać u wszystkich, „Cofnij” działa, po usunięciu usunięty widzi „Usunięto cię z pokoju”, reszta informację o końcu, a nowy link z ekranu hosta wklejony na Discorda działa

**Implementation Note**: Kolejność wdrożenia jest kolejnością w Progress (przegląd planu, F4):

1. `db push` (4.1 w Progress).
2. Przeklikanie na serwerze dev (4.2).
3. Scalenie (4.3).
4. Smoke na produkcji (4.4), nigdy przed scaleniem: stary Worker nie zna nowych tras.
5. Linia logu (4.5).
6. Gra z ekipą (4.6), w terminie, który poda Karol.

---

## Testing Strategy

### Unit Tests:

- Trasy wołają `vote_to_remove` i `withdraw_removal_vote` z dokładnymi argumentami, zawsze POST-em
  (`room-rpc-gate`).
- Parser stanu pokoju: `removal` jest wymagany, a złe kształty są odrzucane (`room-state`).
- Każda nowa odmowa ma własny tekst PL i EN (`room-errors`). Zdania czytnika ekranu sprawdza `announce`.
- Middleware nie pyta Supabase o użytkownika przy dwóch nowych trasach z ważnym ciasteczkiem gracza (F1).
- Porównanie stanów dla informacji o końcu (`removal-notice`, F5): każdy rodzaj końca i dwa końce w jednym widoku.

### Integration Tests:

- Testy bazy `removal-vote.test.ts` (CI `db`):
  - progi z decyzji 2, kto może być celem, cofnięcie, przerwa i przepadnięcie w grze i w poczekalni;
  - usunięcie głosowaniem z nowym linkiem i kluczem kanału oraz odsłona rundy przez usunięcie;
  - spadek progu, ostatni głosujący i głosujący, który nie był ostatni, przy `remove_player`, spóźniony i powrót z
    innego urządzenia;
  - każda odmowa z argumentami, które przepuszczone coś by zmieniły.
- pgTAP (CI `db`): tabele nielogowane, bez grantów i bez śladu po każdym końcu głosowania; fakty funkcji.
- Smoke (CI i produkcja): otwarcie, liczba, `me_for`, cofnięcie, przerwa i odmowy przez prawdziwe trasy.
- E2E `removal-vote.spec.ts` (CI `e2e`): cztery karty, pasek, brak przycisku u celu, informacja o końcu w obu wersjach,
  ekran usuniętego i nowy link u hosta.

### Manual Testing Steps:

1. Galeria wariantów: wybór Karola (3.4).
2. Zrzuty gotowych stanów na laptopie i telefonie, PL i EN (3.5).
3. Przeklikanie na serwerze dev po `db push` (4.2).
4. Smoke na produkcji po scaleniu (4.4).
5. Linia logu w panelu Cloudflare (4.5).
6. Gra z ekipą (4.6).

## Performance Considerations

`room_lobby` dostaje dwa małe zapytania na pokój (głosowanie z licznikiem i przerwy). Głos jest jednym ruchem pod
blokadą pokoju, jak każdy inny. Wyłączenie zapisu wejść zmniejsza ilość danych w Cloudflare.

## Migration Notes

Migracja tylko dodaje. Stary Worker pomija klucz `removal`, a `remove_player` i `open_next_round` zachowują się dla niego
tak samo jak dziś. Dlatego `db push` może iść przed scaleniem. Poprawka po wgraniu to nowa migracja, nigdy edycja
wgranej. Wyłączenie zapisu wejść cofa się jedną linią w `wrangler.jsonc`, ale tylko za decyzją Karola (to część
zasady w `AGENTS.md`).

## References

- Decyzje: `context/changes/removal-vote/change.md` (1–13)
- Research: `context/changes/removal-vote/research.md` (z „Uzupełnieniem 2026-12-04”)
- PRD: FR-032 i NFR (`context/foundation/prd.md:160-170`), Open Question 9 (`:244`); roadmapa S-31
- Wzór usunięcia: `context/changes/remove-player-new-link/plan.md`, `supabase/migrations/20261114101656_players_channel_key.sql:63-162`
- Wzór głosu: `supabase/migrations/20261020205751_round_number_required.sql:87-221`
- Niezmienniki urny i granica D1: `supabase/migrations/20261014101922_first_live_round.sql:4-16`,
  `context/archive/2026-10-13-first-live-round/research.md:277-303`
- Wzór trasy: `src/pages/api/rooms/[id]/remove.ts`, `src/lib/rooms/json-route.ts:47-58`, `:227-247`
- Wzór informacji z karty: `src/components/room/RoomScreen.tsx:298-314`, `:601-607`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Baza z dokumentami

#### Automated

- [x] 1.1 Bramka lokalna przechodzi: `npm run lint`, `npx astro check`, `npm test`, `npm run build` — e9ac459
- [x] 1.2 `npx prettier --check` dla nowych i zmienionych plików `.md` przechodzi — e9ac459
- [x] 1.3 Draft PR do `main` (push za zgodą Karola): CI zielone we wszystkich jobach, w `db` nowe testy `removal-vote.test.ts` i nowe asercje pgTAP przechodzą — e9ac459
- [x] 1.4 Próbny alarm: tymczasowy commit zapala tylko przewidziane testy; po `git revert` CI zielone — 89622a4

#### Manual

- [x] 1.5 Karol czyta streszczenie migracji po ludzku (kto głosuje, kiedy pokój usuwa, kiedy głosowanie przepada, przerwa, co dostaje każdy ekran, co leży w bazie i jak długo) i je akceptuje — e9ac459

### Phase 2: Serwer gry

#### Automated

- [x] 2.1 Bramka lokalna przechodzi: `npm run lint`, `npx astro check`, `npm test`, `npm run build` — 06f151e
- [x] 2.2 CI na PR zielone, w tym `smoke` z nowymi krokami głosowania nad usunięciem — 06f151e
- [x] 2.3 `npm run build` nie zgłasza ostrzeżenia wranglera o nieznanym polu w `observability` — 06f151e

### Phase 3: Ekrany

#### Automated

- [x] 3.1 Bramka lokalna przechodzi: `npm run lint` (w tym `scripts/ui-literals.mjs` z nowymi plikami i `scripts/contrast.mjs`), `npx astro check`, `npm test`, `npm run build` — a02bcf2
- [x] 3.2 CI na PR zielone, w `e2e` nowa `removal-vote.spec.ts` przechodzi, a e2e otwiera 43 gry na przebieg — 8850e99
- [x] 3.3 Próbny alarm e2e: tymczasowy commit zapala tylko przewidziane kroki; po `git revert` CI zielone — 49421e7

#### Manual

- [x] 3.4 Karol wybiera warianty (gdzie otwiera się głosowanie, potwierdzenie, pasek, widok usuwanego, informacja o końcu, przerwa i odmowy) na zrzutach — a02bcf2
- [x] 3.5 Karol ocenia zrzuty gotowych stanów (głosujący, gracz bez głosu, cel, przerwa, oba końce, odmowa; poczekalnia, głosowanie i odsłona) na laptopie i telefonie, po polsku i po angielsku — a02bcf2

### Phase 4: Wdrożenie

#### Automated

- [ ] 4.1 `npx supabase migration list` pokazuje nową migrację lokalnie i zdalnie

#### Manual

- [ ] 4.2 Sesja przeklikuje na serwerze dev (baza produkcyjna po `db push`) otwarcie, „Za”, „Cofnij”, przerwę, usunięcie i oba warianty informacji o końcu w trzech kartach
- [ ] 4.3 Karol scala PR
- [ ] 4.4 Smoke na produkcji zielony (po scaleniu, jeden przebieg za zgodą Karola)
- [ ] 4.5 Karol sprawdza w panelu Cloudflare jedną linię logu z przebiegu smoke: bez adresu IP i nagłówków żądania (gdy są, mały PR bez przechowywania logów przed pierwszą grą z ekipą)
- [ ] 4.6 Karol z ekipą: ktoś otwiera głosowanie, pasek i „Za: n z m” widać u wszystkich, „Cofnij” działa, po usunięciu usunięty widzi „Usunięto cię z pokoju”, reszta informację o końcu, a nowy link z ekranu hosta wklejony na Discorda działa
