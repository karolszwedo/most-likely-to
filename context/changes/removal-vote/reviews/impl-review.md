<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Głosowanie pokoju nad usunięciem gracza (S-31)

- **Plan**: context/changes/removal-vote/plan.md
- **Scope**: Phases 1–3 of 4 (Faza 4 zrobiona do 4.5; 4.6, gra z ekipą, czeka, więc faza nie jest w pełni odhaczona)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-07
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 2 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Zakres sprawdzenia: `git diff f3544a8..HEAD` (58 plików). Podagent zgodności z planem przeszedł każdy punkt „Contract”
Faz 1–3: wszystkie MATCH, a funkcje odtworzone w migracji (`room_lobby`, `remove_player`, `open_next_round`,
`drop_round_state`, `close_stale_games`) mają w środku ciało ostatniej wcześniejszej wersji tylko z dopiskami. Dodatki
spoza planu są nieszkodliwe: indeksy `player_id`, warunki `check`, komentarze w `json-route.ts`,
`playwright.config.ts` (budżet 43) i literały `RoomView` w testach. Podagent bezpieczeństwa potwierdził, że wiersze
„Za” znikają na każdej drodze końca, odmowy padają przed pierwszym zapisem, blokada pokoju porządkuje wyścigi, a
rekurencja usunięcia się kończy (najwyżej dwa usunięcia w jednej transakcji).

Kryteria sukcesu (07.12.2026, lokalnie na `e34524a`):

- `npm run lint`: kod wyjścia 0 (contrast: 117 par, ui-literals: 0 w 86 plikach, ui-text: 0 w 174 plikach).
- `npx astro check`: 0 błędów, 0 ostrzeżeń, 0 podpowiedzi (332 pliki).
- `npm test`: 39 plików, 3010 przypadków zielonych, 1 pominięty.
- `npm run build`: zielony; jedyne ostrzeżenie to wcześniejsze `@astrojs/sitemap` (brak `site`), żadnego o
  `observability`.
- `npx prettier --check` na zmienionych `.md`: zielony.
- CI PR #105: `ci`, `db`, `e2e`, `smoke` i `review` zielone; CI na `main` (`f395ff4`) zielone.
- 4.1 `npx supabase migration list`: nie uruchomione ponownie (każde polecenie `supabase` pyta,
  `.claude/settings.json`); wynik 27/27 zapisany w `context/deployment/deploy-plan.md:100`.
- Ręczne: 1.5, 3.4, 3.5 i 4.2–4.5 mają ślad (`change.md` z wyborem galerii, wpis w `deploy-plan.md`, smoke 164/164,
  linia logu). 4.6 czeka na grę z ekipą.

## Findings

### F1 — Odświeżenie po własnym „Za” niesie sesję gościa z kontem

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/room/RoomScreen.tsx:457, src/pages/api/rooms/[id]/lobby.ts:30, src/middleware.ts
- **Detail**: Decyzja 6 i NFR w PRD obiecują, że gość zalogowany na własne konto nie zostawia go w logu bramki
  Supabase obok głosu. Sam ruch idzie bez sesji (przegląd planu, F1), ale `act` w `RoomScreen.tsx` zaraz po odpowiedzi
  woła `refresh()`. To jest `GET /api/rooms/<id>/lobby`: middleware woła `readUser` (`GET /auth/v1/user` z JWT), a
  trasa woła `room_lobby` klientem z sesją (`createClient`). Dzwonek do pozostałych ekranów idzie przez `waitUntil`
  (`src/lib/rooms/server.ts:1005-1007`), więc odświeżenie głosującego jest w logu bramki pierwsze po anonimowym
  `rpc/vote_to_remove`. Log trzyma to przez około dzień, a cel host widzi na swoim pasku. Twórca gry odczyta z tego
  „konto X zagłosowało za usunięciem Bartka”. Dotyczy to tylko gościa zalogowanego w tej przeglądarce na własne konto
  (np. kolegi, który sam prowadzi gry), także przy „Cofnij” i przy odmowie.
- **Fix A ⭐ Recommended**: `GET /api/rooms/<id>/lobby` od gościa pokoju (ważne ciasteczko `mlt_player_<id>`) też
  idzie bez sesji, jak oba ruchy. Middleware pomija `readUser` dla tego GET, trasa bierze `createSessionlessClient`, a
  `middleware-session.test.ts` dostaje przypadki.
  - Strength: zamyka dziurę u źródła, dla każdego odświeżenia, nie tylko tego po głosie. Ekran działa bez zmian, a
    mechanizm jest ten sam co przy ruchach (`removalMoveByToken`). `room_lobby` rozpoznaje gościa po tokenie, a sesji
    potrzebuje tylko host.
  - Tradeoff: zmiana dotyka najczęstszego wejścia gry (każdy ekran co 8 s i po każdym dzwonku). Host z ciasteczkiem
    gościa własnego pokoju (wszedł niezalogowany, potem się zalogował) dostawałby przy odświeżeniu widok tego gościa.
    To przypadek sztuczny, bo `/j/` wpuszcza zalogowanego hosta od razu do środka.
  - Confidence: MED — gościa baza rozpoznaje po tokenie, ale nie sprawdziłem, czy coś jeszcze w `lobby.ts` albo w
    middleware potrzebuje `locals.user` u gościa.
  - Blind spot: czy połączenie Realtime w przeglądarce niesie JWT konta. Byłoby długie i niezwiązane z jednym głosem,
    ale tego nie sprawdzono.
- **Fix B**: Przyjąć jako granicę: zdanie w wyjątku `AGENTS.md`, w NFR w PRD i decyzja 15 w `change.md`.
  - Strength: zero kodu, zero ryzyka dla produkcji.
  - Tradeoff: obietnica „gość z kontem tego śladu nie zostawia” (decyzja 6) przestaje być prawdą. Twórca gry przez
    dzień może odtworzyć parę dla gości zalogowanych na własne konto.
  - Confidence: HIGH — tylko dokumenty.
  - Blind spot: ilu graczy z ekipy gra zalogowanych na własne konto.
- **Decision**: FIXED (Fix A). `src/middleware.ts` (`guestWithoutSession`: także GET `/api/rooms/<id>/lobby` z
  ciasteczkiem gościa tego pokoju), `src/pages/api/rooms/[id]/lobby.ts` (`createSessionlessClient` przy ciasteczku w
  formie tokenu), testy `tests/unit/middleware-session.test.ts` (wyrocznia odwrócona dla stanu pokoju, nowe przypadki
  przeciwne) i nowy `tests/unit/sessionless-routes.test.ts`. Próbny alarm: trasa z `createClient` zamiast
  `createSessionlessClient` zapala tylko 2 przypadki gościa z 5.

### F2 — W małym pokoju wiadomo, kto otworzył głosowanie

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/room/RemovalVoteButton.tsx:30-32,
  supabase/migrations/20261204105451_removal_vote.sql:969-976
- **Detail**: Otwarcie jest głosem „Za”, a pasek pokazuje wszystkim „Za: 1 z m”. Od decyzji 14 ekran daje otwarcie
  tylko gościom bez roli (`opensRemoval`), więc otworzyć mógł tylko gość bez roli inny niż cel. Gdy jest jeden taki
  gość, wszyscy, także cel, wiedzą, kto otworzył. Tak jest zawsze w pokoju trzyosobowym (host, Ania, Bartek), a także
  na przykład przy hoście, współhoście, Ani i Bartku. Decyzja 3 mówi „kto głosował za, nie dowie się nigdy”, a NFR w
  PRD (`prd.md:171`) mówi „nikt … nie widzi ani nie odzyska”. Decyzja 9 przyjęła tylko łatwiejsze zgadywanie
  („nazwisk nie zna”). Tego przypadku nie zapisano nigdzie.
- **Fix A ⭐ Recommended**: Przyjąć i zapisać: decyzja 15 w `change.md` i zdanie w NFR (oraz FR-032) w PRD, że w
  pokoju, w którym otworzyć mógł tylko jeden gracz, wszyscy wiedzą, kto otworzył.
  - Strength: w pokoju trzyosobowym host i tak usuwa jednym „Usuń”, a głosowanie ma sens dopiero w większym gronie.
    Zero kodu.
  - Tradeoff: w małym pokoju otwarcie głosowania nie jest anonimowe, a cel może mieć żal do otwierającego.
  - Confidence: HIGH — tylko dokumenty.
  - Blind spot: jak często ekipa gra w trzy albo cztery osoby.
- **Fix B**: Ukryć wejście, gdy otwierający byłby pewny (poza celem został jeden gość bez roli), z odmową w bazie dla
  spójności.
  - Strength: obietnica z decyzji 3 zostaje dosłownie.
  - Tradeoff: w pokoju trzyosobowym nikt nie otworzy głosowania. To nowa reguła w bazie, na ekranach, w podglądach i
    w e2e, a brak wejścia trzeba graczom wyjaśnić.
  - Confidence: MED — reguła jest prosta, ale dotyka bazy (nowa migracja) i ekranów.
  - Blind spot: czy brak wejścia nie zmyli graczy.
- **Decision**: ACCEPTED (Fix A, Karol: „Przyjmij A”). Decyzja 15 w `change.md` i zdanie w NFR w PRD (`prd.md:171`);
  gra bez zmian.

### F3 — PRD i słownik mówią, że głosowanie otwiera każdy gracz

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/foundation/prd.md:160, context/foundation/prd.md:200, context/domain/glossary.md:61
- **Detail**: Po decyzji 14 (07.12, już po planie) ekran daje otwarcie tylko gościom bez roli, a prowadzący mają
  „Usuń”. FR-032 dalej mówi „Any player can open a vote…”, dodatek v1 (`prd.md:200`) „otwiera i głosuje w nim każdy
  gracz, także host, współhost”, a słownik (`glossary.md:61`) „każdy gracz poza usuwanym może je otworzyć”. Baza
  rzeczywiście przyjmuje otwarcie od każdego, ale ekrany nie. Następny agent, który czyta PRD albo słownik, zbuduje na
  złym założeniu.
- **Fix**: Dopisać decyzję 14 w trzech miejscach: na ekranie otwiera tylko gość bez roli, prowadzący usuwa „Usuń”, a
  głosuje „Za” na pasku; baza przyjmuje otwarcie od każdego gracza.
- **Decision**: FIXED. FR-032 i dodatek v1 w „Access Control” w `prd.md`, wiersz „głosowanie nad usunięciem” w
  `glossary.md` (Prettier wyrównał przy tym szerokość kolumn tabeli).

### F4 — Straż „bez sesji” nie ma testu na trasach i nie zna ukośnika na końcu

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/rooms/[id]/removal-vote.ts:37-39, src/pages/api/rooms/[id]/removal-withdraw.ts:33-35,
  src/middleware.ts:14
- **Detail**: `middleware-session.test.ts` podmienia `@/lib/supabase` i sprawdza tylko middleware, a `room-rpc-gate`
  sprawdza tylko argumenty RPC. Gdyby trasa wróciła do `createClient`, sesja gościa z kontem poszłaby z głosem, a CI
  zostałoby zielone. Do tego `REMOVAL_MOVE` kończy się na `$`, a Astro przy domyślnym `trailingSlash: "ignore"`
  przepuszcza `…/removal-vote/` do trasy: middleware wtedy czyta użytkownika (nie sprawdzone w działaniu). Adres
  wybiera tylko przeglądarka samego gościa, a `sendRoomAction` nie dokleja ukośnika, więc to nie jest atak na innego
  gracza.
- **Fix**: `\/?$` w `REMOVAL_MOVE` i test jednostkowy obu tras: z ważnym ciasteczkiem gościa wołają
  `createSessionlessClient`, bez niego `createClient`.
- **Decision**: FIXED. `\/?$` w `REMOVAL_MOVE` i `ROOM_STATE` (`src/middleware.ts`), przypadki ukośnika i dłuższej
  ścieżki w `middleware-session.test.ts`, obie trasy w `tests/unit/sessionless-routes.test.ts` (gość bez sesji; host i
  ciasteczko w innej formie z sesją). Próbne alarmy: trasy z samym `createClient` zapalają tylko 2 przypadki gościa,
  wyrażenia bez `\/?` tylko 2 przypadki z ukośnikiem.

### F5 — Nieaktualny komentarz w podglądzie okna

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/pages/dev/room-window.astro:53-54
- **Detail**: Komentarz przy `NO_REMOVAL` mówi „until Faza 3 gives the vote its own previews”, a Faza 3 dodała te
  podglądy w tym samym pliku.
- **Fix**: Zmienić komentarz na „stan bez głosowania i bez przerwy, domyślny dla stanów okna, które nie pokazują
  głosowania nad usunięciem”.
- **Decision**: FIXED. Komentarz przy `NO_REMOVAL` mówi, że to widok każdego gracza w oknie, a stany głosowania rysują
  pasek, informację i wejścia z pól `removalBar`, `removalNotice`, `removalEntry` i `removalPicker` próbki.
