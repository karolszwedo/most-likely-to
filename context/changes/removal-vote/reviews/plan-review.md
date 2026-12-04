<!-- PLAN-REVIEW-REPORT -->

# Plan Review: Głosowanie pokoju nad usunięciem gracza (S-31)

- **Plan**: `context/changes/removal-vote/plan.md`
- **Mode**: Deep (jeden podagent sprawdził w kodzie 6 najbardziej ryzykownych twierdzeń)
- **Date**: 2026-12-04
- **Verdict**: REVISE
- **Findings**: 1 critical, 2 warnings, 3 observations
- **Triage**: 04.12.2026, Karol wybrał „Popraw w planie” dla wszystkich sześciu; poprawki wpisane do `plan.md` (F1–F6)
  i `plan-brief.md` (F1). Werdykt po poprawkach: SOUND

## Verdicts

| Dimension             | Verdict |
| --------------------- | ------- |
| End-State Alignment   | PASS    |
| Lean Execution        | PASS    |
| Architectural Fitness | WARNING |
| Blind Spots           | FAIL    |
| Plan Completeness     | WARNING |

## Grounding

29/29 ścieżek ✓, 12/12 symboli ✓ (`roleNotice`, `roleAnnounced`, `ROUND_REFUSALS`, `PLANNED_ROUND_REFUSALS`,
`SQL_SIGNATURES`, `LOBBY_KEYS`, `LEADER_LINE`, `useSpoken`, `roleAnnouncement`, `removeSteps`, `SMOKE_LIST`,
`observability.logs.invocation_logs` w schemacie wranglera), najnowsze definicje pięciu funkcji SQL ✓ (żadna nie jest
zdefiniowana później niż w pliku z planu), brief↔plan ✓, Progress↔Fazy ✓ (4/4 fazy, 16/16 kryteriów, bez checkboxów poza
Progress).

Potwierdzone w kodzie:

- Pojedynczego gracza kasuje tylko `remove_player` (`players_channel_key.sql:150`); `delete_game` kasuje cały zamknięty
  pokój kaskadą. Żadna droga nie zmienia `id` gracza: powrót z innego urządzenia (S-04) zmienia tylko `player_secrets`
  (`security_hardening.sql:486-488`), więc `me_for` przetrwa. Brak klucza obcego w `removal_backers` jest bezpieczny i
  zgodny z `round_voters` (`first_live_round.sql:147-153`).
- Czekający spóźniony żyje w `join_requests`, nie w `players`: nie liczy się do progu, a `room_lobby` daje mu `null`.
- `rooms.status` to tylko `lobby`, `playing`, `closed`; `end_game` zamyka pokój (`co_host_role.sql:462-463`), więc
  odmowa `room_closed` obejmuje czas po grze. „Nowa gra” zakłada nowy pokój. `drop_round_state` wołają `end_game`,
  „Nowa gra” i sprzątanie gier w toku.
- Pytanie 1 wstawia `start_game` bez `open_next_round` (`security_hardening.sql:629-633`), więc głosowanie z
  poczekalni przepada przy pytaniu 2. `open_next_round` wołają `next_round`, `skip_round` i `more_questions`;
  pominięcie zużywa numer.
- Parser Workera pomija nieznane klucze (`shared.ts:481-492`), więc `db push` przed scaleniem jest bezpieczny.
  `removal` musi być kluczem najwyższego poziomu (runda pominięta odrzuca obce klucze, `:313-315`).
- Joby `smoke`, `db` i `e2e` w CI biegną na lokalnym Supabase z migracjami z gałęzi (`ci.yml:49-80`, `:101-114`,
  `:135-162`).
- Kroki (a)–(d) `remove_player` nie zależą od wołającego; `finish_round` nie sprawdza prowadzącego. Pomocnik potrzebuje
  statusu pokoju czytanego pod blokadą.

## Findings

### F1 — Middleware i tak wysyła sesję gościa z kontem do Supabase

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Faza 2 #2 „Klient bazy bez sesji”; Faza 1 #4 (AGENTS.md, NFR); decyzja 6
- **Detail**: `src/middleware.ts:24-25` przy każdym żądaniu woła `readUser` → `auth.getUser()`
  (`src/lib/auth-user.ts:14`), czyli `GET /auth/v1/user` z JWT zalogowanego, także przed nowymi trasami. Log bramki
  Supabase trzyma ścieżkę i podmiot JWT przez około dzień (`research.md:169-173`), więc „konto U: /auth/v1/user” i kilka
  ms później anonimowe `rpc/vote_to_remove` łączą się po czasie. Klient bez sesji w samej trasie tego nie ukrywa, a
  zdanie w AGENTS.md („the host's account … when the host votes”) byłoby nieprawdziwe.
- **Fix**: middleware nie woła `readUser` dla POST na dwie nowe trasy, gdy jest ważne ciasteczko gracza tego pokoju;
  trasa używa klienta bez sesji także do `ringLobby`; test jednostkowy middleware.
  - Strength: jedna gałąź; trasa z tokenem nie potrzebuje `locals.user`.
  - Tradeoff: wyjątek w middleware (sesja nie odświeży się przy tym jednym żądaniu).
  - Confidence: HIGH, że `getUser` idzie do sieci; MED co do dokładnej treści edge_logs (badanie S-02).
  - Blind spot: nie sprawdzone na żywym logu Supabase.
- **Decision**: FIXED (Fix in plan: Faza 2 #2, #6, Current State, Implementation Approach, Testing Strategy; skrót)

### F2 — Nazwy pól stanu pokoju: camelCase w planie, snake_case w kodzie i w smoke

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Faza 2 #4 i #7
- **Detail**: `LobbyState` odwzorowuje `room_lobby` 1:1 w snake_case (`me_voted`, `after_skip`, `own_proposals`), a
  `/api/rooms/<id>/lobby` zwraca `RoomView`, które go rozszerza. Plan dawał `votesFor`, `meFor`, `freeFrom`, a smoke
  sprawdza w tej samej odpowiedzi `votes_for` i `me_for`.
- **Fix**: snake_case (`votes_for`, `needed`, `me_for`, `free_from`).
- **Decision**: FIXED (Fix in plan: Faza 2 #4)

### F3 — Próbny alarm (b) nie zapali pgTAP i brakuje przypadku, który go łapie

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Faza 1 #2, #3, Implementation Note
- **Detail**: jawne skasowanie w `removal_backers` działa tylko, gdy prowadzący usuwa głosującego; przy usunięciu
  głosowaniem cel nie ma wiersza „Za”, a głosy znikają kaskadą, więc pgTAP „po usunięciu” zostałby zielony. Bez testu:
  5 graczy, „Za” od A i hosta; host usuwa A → próg 2, wiszący wiersz A + host = 2 → cel wylatuje przy jednym
  prawdziwym głosie.
- **Fix**: test bazy z tym przykładem, asercja pgTAP „po `remove_player` głosującego brak jego wiersza”, nowe
  przewidywanie (b).
- **Decision**: FIXED (Fix in plan: Faza 1 #2, #3, Implementation Note, Testing Strategy)

### F4 — Kolejność w Progress Fazy 4 inna niż kolejność wdrożenia

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Faza 4, Progress
- **Detail**: smoke na produkcji (4.2) stał przed przeklikaniem i scaleniem; agent idący po Progress puściłby go na
  starym Workerze (404 na nowych krokach), a zgoda Karola to jeden przebieg.
- **Fix**: smoke do Manual tuż po „Karol scala PR”, przenumerowanie 4.2–4.4.
- **Decision**: FIXED (Fix in plan: Faza 4, Progress, Implementation Note Fazy 2 i 4, Manual Testing Steps)

### F5 — Informacja o końcu sprawdzona tylko w dwóch przypadkach

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Faza 3 #2, #3, #6
- **Detail**: e2e sprawdza tylko „B zostaje” i „C nie ma”. Bez testu: przepadnięcie (informacja w nowym widoku),
  usunięcie celu przez prowadzącego, koniec X z otwarciem Y w jednym odświeżeniu. Nieopisany drugi koniec w tym samym
  widoku.
- **Fix**: czysta funkcja `removal-notice.ts` z testami jednostkowymi; nowsza informacja zastępuje starszą.
- **Decision**: FIXED (Fix in plan: Critical Implementation Details, Faza 3 #2, #3, Testing Strategy)

### F6 — W grze bez pytań głosowanie nie przepada

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details, „Wejście na pytanie N…”
- **Detail**: po `no_questions` i po pominięciu ostatniego pytania `open_next_round` nic nie otwiera
  (`co_host_role.sql:256-258`, `:272-273`), więc głosowanie trwa do końca gry, „Jeszcze 5 pytań” albo sprzątania po
  12 h, dłużej niż dwa pytania z decyzji 4. Twarda zasada dalej obowiązuje.
- **Fix**: zapisać jako przyjęty brzeg w planie i w nagłówku migracji, bez kodu.
- **Decision**: FIXED (Fix in plan: Critical Implementation Details, Faza 1 #1 nagłówek migracji)
