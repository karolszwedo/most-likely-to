---
date: 2026-12-02T16:13:50+01:00
researcher: Claude (Opus 5.5) z Karolem
git_commit: fc91bed
branch: removal-vote
repository: most-likely-to
topic: "S-31 głosowanie pokoju nad usunięciem gracza: jak pilnować jednego głosu na gracza bez trwałej pary „kto chce usunąć kogo”, gdzie głosowanie powstaje, przepada i kończy się w kodzie, jak usuwa gracza drogą S-09 i co dotyka ekranów i testów"
tags:
  [
    research,
    removal-vote,
    remove_player,
    round_voters,
    ballot_boxes,
    open_next_round,
    drop_round_state,
    room_lobby,
    anonymity,
    logs,
  ]
status: complete
last_updated: 2026-12-04
last_updated_by: Claude (Opus 5.5)
last_updated_note: "Uzupełnienie 04.12 przed planem: Workers Logs a IP (K2 do wywiadu), budżety testów, mapa ekranów, wnioski techniczne"
---

# Research: S-31 głosowanie pokoju nad usunięciem gracza

**Date**: 2026-12-02T16:13:50+01:00
**Researcher**: Claude (Opus 5.5) z Karolem
**Git Commit**: fc91bed
**Branch**: removal-vote
**Repository**: most-likely-to

## Research Question

Jak zbudować FR-032 (decyzje Karola 1–5 w `change.md`, PRD FR-032 i NFR „anonimowe głosowanie nad usunięciem”, roadmapa
S-31) w obecnym kodzie? Główne pytanie z roadmapy: jak gra pilnuje, żeby nikt nie zagłosował dwa razy, i czy da się przy
tym nie trzymać w bazie pary „kto chce usunąć kogo”, choćby na czas głosowania. Obok: gdzie w kodzie głosowanie powstaje,
przepada i kończy się, jak usunięcie głosowaniem idzie drogą S-09, co liczy próg, co widzi każdy ekran, które ekrany,
słowniki, podglądy i testy się zmienią, i co z Open Question 9 wymaga decyzji Karola.

## Summary

1. **Para musi istnieć w bazie przez czas głosowania; nie da się jej rozbić tak jak w rundzie.** Runda pilnuje jednego
   głosu tabelą `private.round_voters` (kto zagłosował, bez celu) i liczy głosy w `private.ballot_boxes` (ile na kogo,
   bez głosującego), obie nielogowane (`supabase/migrations/20261014101922_first_live_round.sql:141`, `:149`). To
   rozdzielenie działa, bo w rundzie głos może paść na każdego albo być wstrzymaniem się. Głosowanie nad usunięciem ma
   jeden cel i tylko „za”, więc wpis „gracz P zagłosował w głosowaniu nad X” jest już parą P → X. Z trzech sprawdzonych
   dróg obejścia (głos pilnowany tylko w przeglądarce, skrót z solą w bazie, ślepe podpisy) żadna nie daje lepszej
   gwarancji za rozsądny koszt (szczegóły w „Jak pilnować jednego głosu”). Wniosek: tabela nielogowana w `private`, bez
   grantów, bez kolumn czasu i kolejności, bez FK do `players`, kasowana przy usunięciu, przepadnięciu i końcu gry oraz
   przez godzinne sprzątanie. To mieści się w granicy, którą przyjął PRD (NFR: „To, co gra musi wiedzieć, żeby nikt nie
   zagłosował dwa razy, żyje tylko do końca głosowania… twórca gry, który w trakcie głosowania podgląda bazę… technicznie
   mógłby zobaczyć, kto głosował za”). Twarda zasada w `AGENTS.md:7` dziś tego nie dopuszcza („in any form”), więc plan
   dopisuje do niej nazwany wyjątek, jak przy kciukach.

2. **Jedna rzecz wychodzi poza granicę z PRD: log bramki Supabase przy głosie hosta.** Według badania z S-02 logi bramki
   Supabase (`edge_logs`, 1 dzień) trzymają ścieżkę wywołania i podmiot JWT, czyli konto hosta, bez treści żądania
   (`context/archive/2026-10-13-first-live-round/research.md:95`). Host głosuje sesją konta (`auth.uid()`), a nie
   tokenem gracza: `create_room` nie daje hostowi tokenu (`supabase/migrations/20261116172906_security_hardening.sql:144-162`,
   zapis gracza bez `player_secrets`). Przy głosie w rundzie zostaje „host zagłosował o T”, bez celu. Przy głosowaniu
   nad usunięciem nazwa funkcji sama mówi „za”, a cel da się odczytać z tego, nad kim trwało głosowanie, więc w logu na
   dzień zostaje para „host chce usunąć X”. To samo dotyczy gościa zalogowanego na swoje konto w tej przeglądarce, bo
   trasy pokoju wołają bazę klientem z ciasteczkami sesji (`src/pages/api/rooms/[id]/vote.ts:44`,
   `src/lib/supabase.ts:8-12`); u gościa da się to tanio wyłączyć, bo baza rozpoznaje go po tokenie, więc nowa trasa może
   wołać ją bez sesji, gdy jest ciasteczko gracza. Gość bez konta woła jako `anon` z tokenem w treści i tej pary w logu
   bramki nie zostawia (na tej sprawdzonej ścieżce). Decyzja Karola K1 w Open Questions.

3. **Przepadanie „do drugiego następnego pytania” ma jedno miejsce w kodzie.** Każde kolejne pytanie po pierwszym
   otwiera `private.open_next_round` (`supabase/migrations/20261107091322_game_length.sql:109`), wołane z `next_round`
   (`supabase/migrations/20261027121442_co_host_role.sql:257`), `skip_round` (`:350`) i „Jeszcze 5 pytań”
   (`game_length.sql:259`). Numer rundy rośnie o 1 przy każdym otwarciu i pominięte pytania też zużywają numer
   (`game_length.sql:13-15`, `:157`). Głosowanie zapisuje numer rundy, przy której je otwarto (0 w poczekalni), i
   przepada, gdy `open_next_round` otwiera rundę o numerze ≥ otwarcie + 2. Sprawdzone na przykładach z decyzji 4:
   otwarte przy 5 przepada przy 7, otwarte w poczekalni przepada przy 2. Koniec gry, „Nowa gra” i godzinne sprzątanie
   przechodzą przez `private.drop_round_state` (`supabase/migrations/20261104095452_guest_question_proposals.sql:384`),
   więc tam należy kasowanie nowej tabeli; skasowanie gry zabiera resztę kaskadą.

4. **Usunięcie głosowaniem może iść dokładnie drogą S-09.** `remove_player`
   (`supabase/migrations/20261114101656_players_channel_key.sql:63-162`) po sprawdzeniu prowadzącego robi cztery kroki:
   (a) runda w głosowaniu przestaje czekać na usuwanego, jeśli nie zagłosował, i może się odsłonić (`:116-142`),
   (b) kasuje jego kciuk (`:144-147`), (c) kasuje wiersz gracza, a kaskada resztę (`:150`), (d) zmienia link i klucz
   kanału (`:155-158`). Plan wyjmuje (a)–(d) do prywatnego pomocnika bez grantów; wołają go `remove_player` i nowa
   funkcja głosowania. Ekran usuniętego, zmiana kanału czatu i szara linia „Link dla graczy się zmienił” u prowadzących
   (`src/components/room/PlayerLink.tsx:39-52`) działają już dla usunięcia, którego nikt z prowadzących nie kliknął.

5. **Próg trzeba liczyć na nowo, gdy zmienia się lista graczy.** „Ponad połowa pozostałych” to `2 × za > liczba graczy − 1`
   (sprawdzone na przykładach z decyzji 2: 3 → 2, 5 → 3, 8 → 4, 12 → 6). Lista rośnie przy wejściu w poczekalni i przy
   „Wpuść” w trakcie gry, maleje przy usunięciu; sam gracz z niej nie wychodzi (badanie S-09 i `security_hardening.sql`,
   szczegóły niżej). Każda z tych funkcji najpierw blokuje wiersz pokoju, więc próg liczony pod tą blokadą jest spójny.
   Usunięcie innego gracza przez prowadzącego może obniżyć próg poniżej zebranych głosów, więc `remove_player` musi wtedy
   sprawdzić głosowanie, tak jak dziś sprawdza próg rundy.

6. **Ekrany: na odsłonie i przy pominiętym pytaniu nie ma listy „Gracze”**, a w trakcie głosowania widać ją dopiero po
   własnym głosie (`src/components/room/RoundVoting.tsx:397-422`; `RoundReveal.tsx` i `RoundSkipped.tsx` mają tylko
   „Wynik”). Decyzja 4 pozwala otwierać głosowanie także na odsłonie, więc sam przycisk przy nicku na liście „Gracze” nie
   wystarczy. Wygląd rozstrzyga Karol na zrzutach przy planie.

Otwarte: K1 (log hosta), pięć szczegółów z Open Question 9 (każdy z kosztem technicznym niżej) i jedna luka: czy Workers
Logs trzymają adres IP gracza (nie sprawdzono ani przy S-02, ani teraz).

## Detailed Findings

### Jak runda pilnuje jednego głosu (stan dziś)

- Tabele rundy: `private.rounds` (logowana, jedna na rundę, `eligible uuid[]`), `private.round_results` (logowana, wyniki
  po odsłonie, bez głosującego), `private.ballot_boxes` (nielogowana, `tally jsonb {cel: liczba}`, bez głosującego) i
  `private.round_voters` (nielogowana, `(round_id, player_id)`, bez celu, celowo bez FK do `players`)
  (`supabase/migrations/20261014101922_first_live_round.sql:112`, `:130`, `:141`, `:149`). RLS bez polityk i bez grantów
  dla `public, anon, authenticated` (`:155-161`).
- Niezmienniki z nagłówka tej migracji (`:4-16`): żadna tabela prywatna nie ma kolumny czasu ani kolejności; wszystkie
  sprawdzenia przed pierwszym zapisem; odmowa jako dane, nigdy jako wyjątek (DETAIL wyjątku może nieść wartości wiersza);
  najpierw blokada wiersza pokoju, nigdy wiersza gracza; żadna funkcja nie zwraca celu. pgTAP pilnuje grantów, publikacji
  i kolumn czasu dla każdej tabeli w `private`, także przyszłych (`supabase/tests/round_creator_view.test.sql:504-540`),
  ale nie pilnuje, czy tabela jest nielogowana: to osobne asercje na tabelę (`:1212-1221`).
- `cast_vote` (ostatnia definicja `supabase/migrations/20261020205751_round_number_required.sql:87`): blokuje pokój,
  rozpoznaje głosującego (host po `auth.uid()`, gość po sha256 tokenu), sprawdza numer rundy i `eligible`, odmawia
  `already_voted`, gdy wiersz w `round_voters` istnieje (`:183`), dopisuje głosującego i podbija licznik, a gdy zagłosowali
  wszyscy z `eligible`, woła `private.finish_round`. Odpowiada tylko `{ok:true}`.
- Odsłona: `private.finish_round` (`supabase/migrations/20261026074427_question_play_data.sql:160`) zapisuje wyniki i
  kasuje urnę rundy (`:234-235`). Pominięcie kasuje urnę w `skip_round` (`co_host_role.sql:336-350`), koniec gry w
  `drop_round_state`.
- Granica D1 (przyjęta przy S-02): w trakcie rundy wiersz „zagłosował” i licznik zmienione w jednej transakcji mają ten sam
  `xmin`, więc kto podgląda tabele na żywo, może głosy sparować; dlatego oba są nielogowane i znikają przy końcu rundy, a
  godzinne sprzątanie zamyka porzucone gry po 12 h (`context/archive/2026-10-13-first-live-round/research.md:277-297`,
  `reviews/plan-review.md:30-47`).
- Własny głos gracza w rundzie zna tylko jego karta: `sessionStorage` `mlt-my-vote:<roomId>`
  (`src/lib/rooms/my-vote.ts`), nigdy wysyłany do serwera; serwer zwraca tylko `me_voted` (czy ja zagłosowałem, bez celu,
  `players_channel_key.sql:368`).

### Jak pilnować jednego głosu w głosowaniu nad usunięciem

Ocenione drogi (wniosek z kodu i z granicy D1, bez prototypu):

| Droga                                                                               | Co trzyma baza                                                                        | Jeden głos na gracza                                                                       | Ocena                                                                                 |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| A. Tabela głosujących „za” na czas głosowania (wzór `round_voters`)                 | parę P → X, dopóki głosowanie trwa                                                    | tak, pod blokadą pokoju                                                                    | **rekomendacja**; mieści się w NFR PRD                                                |
| B. Głos pilnowany tylko w karcie gracza (`sessionStorage`), baza trzyma sam licznik | tylko liczbę                                                                          | nie: po wyczyszczeniu karty gracz głosuje znowu, więc jeden gracz mógłby usunąć innego sam | odrzucona: łamie „każdy ma jeden głos” z FR-032                                       |
| C. Skrót z solą zamiast `player_id`                                                 | skrót, który baza umie policzyć dla każdego gracza (sól i hashe tokenów leżą w bazie) | tak                                                                                        | nic nie daje: para odtwarzalna jednym zapytaniem                                      |
| D. Ślepe podpisy (każdy ekran bierze żeton przy otwarciu, głos oddaje anonimowo)    | żeton bez gracza                                                                      | tak                                                                                        | nieproporcjonalna: nowa kryptografia w Workerze i w bazie; zostaje korelacja w czasie |

Szczegóły drogi A, które wynikają z niezmienników rundy:

- Otwarcie i głos „za” to jedna funkcja: otwarcie jest pierwszym głosem „za” (FR-032), więc otwierający nie różni się w
  zapisie od reszty głosujących i nigdzie nie zostaje jako „ten, kto otworzył”.
- Kolumna głosującego bez FK do `players` (jak `round_voters`, `first_live_round.sql:145-150`, i `round_reactions`,
  `question_play_data.sql:88-91`): sprawdzenie FK blokuje wiersz gracza i zapisuje przy nim numer transakcji. Sprzątanie
  przy usunięciu gracza jest wtedy jawne, jak krok (b) `remove_player`.
- Numer rundy otwarcia leży przy samym głosowaniu (jednym wierszu na cel), nie przy głosujących; tabela głosujących nie
  ma kolumny czasu ani kolejności.
- Odmowy jako dane, przed pierwszym zapisem (np. „już zagłosowałeś”, „nie możesz głosować nad sobą”, „hosta nie można
  usunąć”), żeby żaden DETAIL nie wypisał wiersza z parą.
- Zwracanie „czy ja już zagłosowałem”: dla rundy serwer zwraca `me_voted`, bo to nie zdradza celu. Tu ta sama flaga jest
  parą (ja → X), więc dosłowna zasada „never return” jej zabrania. Dwie drogi dla planu: flaga tylko w odpowiedzi
  `room_lobby` dla samego głosującego (wzór `own_proposals`, `players_channel_key.sql:460-467`) z dopiskiem w zasadzie,
  albo wzór `my-vote.ts` (karta pamięta, serwer przy drugim naciśnięciu odmawia). To decyzja techniczna planu; obie
  mieszczą się w NFR, bo nikt poza samym głosującym tej flagi nie dostaje.

### Kanały poza bazą (logi)

- Logi Workera: jedna linia na ruch z `{op, outcome, roomId[, status]}`, bez celu i nadawcy
  (`src/lib/rooms/json-route.ts:235-247`); pola spoza listy dozwolonych są odrzucane (`src/lib/log.ts:13-50`). Pole
  `hasUser` logują dziś dwie ścieżki odczytu (`src/pages/api/rooms/[id]/lobby.ts:46`, `src/pages/r/[id].astro:55`);
  nowa trasa głosowania nie może go logować, bo „wołał host” plus nazwa ruchu to para.
- Workers Logs (platforma, 3 dni na planie darmowym według badania S-02) zapisują metodę, adres i status, bez treści;
  `cookie` jest maskowane (`context/archive/2026-10-13-first-live-round/research.md:94`). Cel głosu musi iść w treści
  POST, nie w adresie. Czy zapisują adres IP gracza, nie sprawdzono ani wtedy, ani teraz (luka niżej).
- Logi bramki Supabase (`edge_logs`, 1 dzień według badania S-02): ścieżka, podmiot JWT, bez treści
  (`research.md:95`). Zgodnie z tym `rpc()` idzie tylko jako POST (`src/lib/rooms/server.ts:123-141`). Klient bazy w
  trasach pokoju niesie sesję z ciasteczek (`src/lib/supabase.ts:8-12`, użycie w `vote.ts:44`), więc podmiot JWT trafia
  do logu przy każdym wywołaniu zalogowanego gracza: hosta i gościa z kontem. Skutek: punkt 2 Summary i K1; dla gościa z
  kontem plan woła bazę bez sesji, gdy jest ciasteczko gracza.
- Logi Postgresa: domyślnie bez wartości (`research.md:96`); szersze logowanie włączone przez twórcę należy do granicy D1.

### Cykl życia głosowania w kodzie

| Moment                                          | Funkcja (ostatnia definicja)                                                                                                                                                                                                                               | Co zrobić z głosowaniem                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Otwarcie w poczekalni                           | nowa funkcja                                                                                                                                                                                                                                               | numer otwarcia 0 (w poczekalni nie ma wierszy `rounds`)                                  |
| Otwarcie w grze                                 | nowa funkcja                                                                                                                                                                                                                                               | numer otwarcia = numer ostatniej rundy (`order by number desc limit 1`, jak `cast_vote`) |
| Start gry                                       | `start_game` (`security_hardening.sql:536`), runda 1 wpisana w miejscu (`:629-635`)                                                                                                                                                                        | nic: 0 + 2 > 1                                                                           |
| Następne pytanie, pominięcie, „Jeszcze 5 pytań” | `private.open_next_round` (`game_length.sql:109`)                                                                                                                                                                                                          | skasować głosowania z numerem otwarcia + 2 ≤ nowy numer                                  |
| Pominięcie ostatniego pytania bez nowej rundy   | `skip_round` odpowiada ok, numer stoi (`co_host_role.sql:275`)                                                                                                                                                                                             | nic: głosowanie trwa do końca gry albo „Jeszcze 5 pytań”                                 |
| Odsłona                                         | `reveal_round` (`co_host_role.sql:365`)                                                                                                                                                                                                                    | nic: odsłona nie zmienia numeru                                                          |
| Koniec gry, „Nowa gra”, sprzątanie po 12 h      | `private.drop_round_state` (`guest_question_proposals.sql:384`) z `end_game` (`co_host_role.sql:463`), `create_room` (`security_hardening.sql:137-139`), `close_stale_games` (`guest_question_proposals.sql:413`, `for update skip locked` `:426`, `:436`) | skasować wszystkie głosowania pokoju                                                     |
| Skasowanie gry                                  | `delete_game` (`host_game_history.sql:81`), tylko gry zamknięte                                                                                                                                                                                            | nic ponad kaskadę (głosowania już skasowane przy zamknięciu)                             |
| Usunięcie celu przez prowadzącego               | `remove_player`                                                                                                                                                                                                                                            | skasować głosowanie nad nim                                                              |
| Usunięcie głosującego                           | `remove_player` albo usunięcie głosowaniem                                                                                                                                                                                                                 | skasować jego głos; próg spada razem z liczbą graczy                                     |
| Usunięcie innego gracza                         | `remove_player`                                                                                                                                                                                                                                            | sprawdzić próg każdego otwartego głosowania i usunąć, gdy osiągnięty                     |
| Awaria bazy                                     | —                                                                                                                                                                                                                                                          | tabela nielogowana pustoszeje sama; głosowanie przepada                                  |

Uwaga do sprzątania: `close_stale_games` zamyka tylko gry rozpoczęte ponad 12 h temu i kasuje propozycje poczekalni
starszej niż 12 h (`guest_question_proposals.sql:422-439`). Głosowanie otwarte w poczekalni, która nigdy nie wystartuje,
zostałoby dłużej, więc plan dopisuje je do gałęzi poczekalni w tym sprzątaniu (wzór: propozycje).

### Próg i zmiany listy graczy

- Lista „Gracze” to wszystkie wiersze `public.players` pokoju, z hostem (`players_channel_key.sql:434-444`). Spóźniony
  czekający na wpuszczenie jest tylko w `join_requests` i graczem nie jest (zgodnie z decyzją 2).
- Zmiany listy: wejście w poczekalni przez `join_room` (+1, sufit 50, `security_hardening.sql:172-260`); w trakcie gry
  `request_join` nie zmienia listy, dopiero „Wpuść” (`admit_latecomer`, +1, `:405-523`); powrót z innego urządzenia
  przenosi token na ten sam `players.id`, więc głos zapisany po `player_id` przetrwa zmianę urządzenia (`:454-491`);
  `remove_player` −1; `set_cohost` nie zmienia listy. Funkcji „wyjdź z pokoju” w migracjach nie znaleziono (przegląd
  wszystkich `create function` w `supabase/migrations/`).
- Wszystkie wymienione funkcje zaczynają od blokady wiersza pokoju (`for update`); nowa funkcja głosowania robi to samo,
  więc liczy próg na spójnej liście.
- Wpuszczony spóźniony podnosi próg i, jako gracz, może zagłosować w trwającym głosowaniu (FR-032: „every player except
  the one to be removed has one vote”). W rundzie głosuje dopiero od następnej, bo `eligible` to zdjęcie z chwili
  otwarcia rundy (`game_length.sql:153-155`); głosowanie nad usunięciem takiego zdjęcia nie potrzebuje.
- Pokój dwuosobowy: próg 1 z 1, więc jeden gracz usuwa drugiego, a hosta usunąć się nie da. Host i tak może usunąć gościa
  sam (FR-004), więc to nie daje nikomu nowej władzy (wniosek).

### Usunięcie głosowaniem drogą S-09

- Kto może być celem: `remove_player` szuka celu wśród graczy z `user_id is null` (`players_channel_key.sql:104`), więc
  host nigdy nie jest celem; to zgadza się z decyzją 1. Reguła `cohost_protected` (współhost nie usuwa współhosta,
  `:112-114`) dotyczy prowadzących i do głosowania pokoju nie należy.
- Kroki (a)–(d) są dziś wpisane w `remove_player` po sprawdzeniu prowadzącego (`:116-158`). Nowa migracja przenosi je do
  prywatnego pomocnika (bez grantów, właściciel `postgres`) i podmienia `remove_player` na wersję, która go woła. Funkcja
  głosowania woła go w transakcji głosu, który przekroczył próg.
- Runda w toku: krok (a) może odsłonić rundę (`:136-141`), więc głos za usunięciem może skończyć głosowanie w rundzie;
  trasa i tak dzwoni (`ringLobby`), więc ekrany pobiorą stan.
- Ekrany: dzwonek jest pusty (`{seq}` na publicznym temacie `live-sync:<roomId>`, `src/lib/live-sync/shared.ts:7-16`,
  `src/lib/live-sync/server.ts:79-81`), każdy ekran pobiera `GET /api/rooms/[id]/lobby`; zapas to odpytywanie co 8 s
  (`src/lib/live-sync/shared.ts:42`). Usunięty dostaje 404, przeładowuje raz i trafia na „Usunięto cię z pokoju”
  (`src/components/room/useRoomState.ts:75-78`, `:309-311`; `src/pages/r/[id].astro:57-71`, `:128-129`). Strona nie
  odróżnia usunięcia głosowaniem od usunięcia przez prowadzącego, bo po usunięciu nie zostaje żaden ślad
  (`join_request_state` = `none`); inny tekst wymagałby nowego śladu, jak stan `moved` z S-04.
- Nowy link i klucz kanału: `room_lobby` daje `link_token` tylko prowadzącym (`players_channel_key.sql:452`), a
  `PlayerLink` pokazuje „Link dla graczy się zmienił. Stary już nie działa. Wyślij graczom nowy.” przy każdej zmianie
  linku, aż prowadzący go skopiuje (`src/components/room/PlayerLink.tsx:39-52`, `src/lib/i18n/pl/room.ts:168`). Decyzję
  5 („krótka informacja, że link zmienił się bez ich kliknięcia”) to już pokrywa; powód („pokój zagłosował”) byłby nowym
  tekstem. Pozostałe ekrany przechodzą na nowy temat graczy przy następnym pobraniu i chowają wiadomości usuniętego
  (`useRoomState.ts:484-509`, `src/components/room/RoomScreen.tsx:242-251`).
- S-09 świadomie nie ogłaszał usunięcia innym graczom (`context/changes/remove-player-new-link/plan.md:39`); zdanie dla
  czytnika ekranu „Usunięto X.” słyszy dziś tylko prowadzący, który kliknął (`RoomScreen.tsx:325-362`).

### Widok każdego ekranu (`room_lobby`)

- Ostatnia definicja `players_channel_key.sql:202-472`. Ekran rozpoznaje się sesją hosta albo sha256 tokenu z ciasteczka
  `mlt_player_<roomId>` (`:249-266`, `src/lib/rooms/tokens.ts:183-197`); spoza pokoju dostaje `null`.
- Pola różne dla widzów już są: prośby i propozycje dla prowadzących, lista pytań dla hosta, `me_voted` i
  `own_proposals` dla samego gracza, `channel_key` dla graczy (`:272-332`, `:368`, `:452-467`). Nowe pole „trwa
  głosowanie nad X” (i ewentualnie liczba głosów, „czy ja już”, „czy to ja jestem celem”) dopisuje się do końcowego
  `jsonb_build_object` (`:430-470`).
- Po stronie Workera `parseLobbyState` wymaga każdego klucza (`src/lib/rooms/shared.ts:514`), więc migracja idzie na
  produkcję przed scaleniem kodu, jak przy S-09 i S-10. Dokładne zestawy kluczy w testach bazy
  (`tests/db/support/rounds.ts:288-337`) zaczerwienią się, dopóki nowy klucz nie dostanie uzasadnienia.

### Ekrany i słowniki

- Lista „Gracze”: poczekalnia `src/components/room/RoomLobby.tsx:203-277` (przyciski prowadzących `:249-265`),
  głosowanie `RoundVoting.tsx:280-384` (kafelki `src/components/room/VotingTiles.tsx:197-282`, druga linia przycisków
  `LEADER_LINE` `:45`, `:254-275`), widoczna dopiero po własnym głosie albo dla spóźnionego (`RoundVoting.tsx:397-422`).
  Odsłona i pominięte pytanie listy nie mają.
- Wzorce do skopiowania: `RemovePlayerButton.tsx:48-176` (potwierdzenie w tym samym przycisku, `aria-disabled` w trakcie,
  zdanie dla czytnika przez `useSpoken`, odmowy przez `ServerError`), przekazanie fokusu `src/components/room/focus.ts:69-129`,
  pasek nad widokiem poza `contentRef` w `RoomScreen.tsx:608-657` (tam stoją prośby spóźnionych, propozycje, link i
  informacja o pominięciu; najbliższy wzór „pozycji z przyciskami” to `JoinRequests.tsx:159-230`).
- Teksty: `src/lib/i18n/{pl,en}/room.ts` (`removePlayer` `:154-160`, `screen` `:101-109`, `page.removed` `:236-239`,
  `playerLink` `:162-169`), odmowy w `room-errors.ts`, zdania czytnika w `announce.ts` (wzór `roleAnnouncement`,
  `src/lib/rooms/announce.ts:53-57`, z testem `tests/unit/announce.test.ts`).
- Słownik (`context/domain/glossary.md`): „usunięcie gracza” (`:60`, nie „kick” ani „ban”), „prowadzący” (`:40`, kod
  `leader`), „głos” (`:16`) zarezerwowany dla rundy i opisany jako coś, co „nigdzie nie istnieje jako rekord”. Głosowanie
  nad usunięciem potrzebuje nowego wiersza i własnych nazw w kodzie, żeby nie mylić się z `cast_vote` i `round_voters`;
  po angielsku „remove” (`:118`).
- Podglądy: grupa „Gra: usunięcie gracza i link” w `src/pages/dev/room-states.astro:3629` (stany 115–121), stan okna
  `reveal-host-link-changed` w `src/pages/dev/room-window.astro:867-872`; nowe stany okna wymagają nowych pól `Sample`
  (`:326`, mapowanie `:1345-1365`). `/dev/ui-kitchen-sink` nie ma dziś wiersza `RemovePlayerButton`; nowy przycisk „Za”
  dostaje swój wiersz (AGENTS.md, UI).

### Testy i budżety

- Baza (`tests/db/`): `remove-player.test.ts` (poczekalnia `:126`, gra `:342`, odsłona przez usunięcie `:493`),
  `round-anonymity.test.ts` (lista tabel nieosiągalnych przez REST `:69-78`; nowa tabela trafia na listę),
  `channel-key.test.ts:196-272`, pomocnik `removePlayer` (`support/rounds.ts:605`).
- pgTAP (`supabase/tests/round_creator_view.test.sql`): kolumny bez głosującego/celu (`:1282-1289`), `relpersistence`
  na tabelę (`:1212-1221`), granty (`:1224-1252`), pozostałe wiersze po odsłonie, „Nowej grze”, pominięciu i końcu
  (`:2245-2370`), usunięcie (`:2373-2408`), sprzątanie (`:2491-2575`), fakty funkcji `remove_player` (`:1801-1816`).
  Wyrocznia anonimowości dla nowej tabeli: nielogowana, bez grantów, poza publikacją, pusta po każdym końcu głosowania.
- E2E: `tests/e2e/remove-player.spec.ts` (`:41`, `:109`), pomocniki `tests/e2e/support/room.ts:101-135`.
- Jednostkowe: `tests/unit/room-rpc-gate.test.ts` (sygnatury `:162-166`), `room-state.test.ts`, `announce.test.ts`,
  `room-errors.test.ts`.
- Budżety: e2e otwierało 42 gry na przebieg przy limicie 60 nowych gier na konto na godzinę
  (`context/foundation/test-plan.md:428`, stan z security-hardening; liczby po T i R nie przeliczono), a testy bazy mają
  limit około 30 rejestracji na 5 minut (test-plan §6). Nowe pliki testów muszą się w tym zmieścić.
- `context/foundation/test-plan.md` §6: wyrocznia z PRD i decyzji, nie z kodu; odmowy jako dokładny wynik; kontrola
  pozytywna w każdym pliku; znane dziury jako `it.fails` „znana dziura…”; próbny alarm osobnym commitem.

## Code References

- `supabase/migrations/20261014101922_first_live_round.sql:4-16` — niezmienniki tabel prywatnych
- `supabase/migrations/20261014101922_first_live_round.sql:141-161` — `ballot_boxes`, `round_voters`, RLS, brak grantów
- `supabase/migrations/20261020205751_round_number_required.sql:87-221` — `cast_vote` (wzór funkcji głosu)
- `supabase/migrations/20261026074427_question_play_data.sql:160-235` — `finish_round` i kasowanie urny
- `supabase/migrations/20261107091322_game_length.sql:109-160` — `open_next_round`, numer rundy, `eligible`
- `supabase/migrations/20261027121442_co_host_role.sql:59` — `private.leader_refusal`
- `supabase/migrations/20261027121442_co_host_role.sql:201`, `:275`, `:365`, `:431` — `next_round`, `skip_round`, `reveal_round`, `end_game`
- `supabase/migrations/20261104095452_guest_question_proposals.sql:384-441` — `drop_round_state`, `close_stale_games`
- `supabase/migrations/20261114101656_players_channel_key.sql:63-162` — `remove_player` (kroki a–d)
- `supabase/migrations/20261114101656_players_channel_key.sql:202-472` — `room_lobby`
- `supabase/migrations/20261116172906_security_hardening.sql:53-162` — `create_room` (host bez tokenu gracza)
- `src/pages/api/rooms/[id]/vote.ts:24-50`, `remove.ts:16-43` — wzory tras
- `src/lib/rooms/server.ts:123-141`, `:646-659`, `:967` — `callRpc` (POST), `removePlayer`, `ringLobby`
- `src/lib/rooms/json-route.ts:235-247` — jedna linia logu na ruch
- `src/components/room/PlayerLink.tsx:39-52` — „Link dla graczy się zmienił”
- `src/components/room/RoundVoting.tsx:397-422` — kiedy widać „Gracze” w głosowaniu
- `src/components/room/RoomScreen.tsx:608-657` — pasek nad widokiem

## Architecture Insights

- Gra trzyma stan „w toku” w nielogowanych tabelach `private` bez grantów. Kciuki składa i kasuje tylko ruch
  prowadzącego albo sprzątanie, nie transakcja gracza (`fold_reactions`, `question_play_data.sql:131`), a urnę rundy
  kasuje także transakcja ostatniego głosu (`cast_vote` → `finish_round`, `round_number_required.sql:215-221`).
  Głosowanie nad usunięciem idzie tym drugim wzorem: usunięcie i skasowanie głosowania dzieją się w transakcji głosu,
  który przekroczył próg. Nie zostawia to pary w tabeli logowanej, o ile głosujący nie trafiają do `rooms` ani `players`
  (wniosek; plan sprawdza to testem pgTAP na pozostałe wiersze).
- Każda zmiana listy graczy i każdy głos idą pod blokadą wiersza pokoju, więc próg i usunięcie nie mają wyścigów.
- Nowy klucz w `room_lobby` wymusza kolejność: baza (`db push`) przed scaleniem kodu.

## Historical Context (from prior changes)

- `context/archive/2026-10-13-first-live-round/research.md:277-303` — D1 („urna, która znika”), D2 (głos ostateczny, bo
  urna nie zna pary), D3 (odsłona bez progu); wszystkie trzy nadal opisują kod rundy (sprawdzone na `cast_vote` i
  `finish_round` wyżej).
- `context/archive/2026-10-13-first-live-round/research.md:90-99` — tabela kanałów wycieku (logi Workera, bramki,
  Postgresa, `xmin`, WAL). Retencje (3 dni, 1 dzień) pochodzą z dokumentacji z 2026-10; teraz nie sprawdzane.
- `context/archive/2026-10-13-first-live-round/reviews/plan-review.md:30-47` — F1: sprzątanie po 12 h ogranicza granicę
  do około 13 h.
- `context/changes/remove-player-new-link/research.md:151-170`, `plan.md:33-54` — decyzje S-09, w tym „kto zagłosował,
  zostaje w eligible”, brak ogłaszania usunięcia innym i brak minimum graczy po usunięciu (F3 przyjęte).
- `context/changes/remove-player-new-link/reviews/impl-review.md:112-120` — F6: strona „usunięty” zakłada, że graczy
  kasuje tylko `remove_player`; pomocnik wspólny dla obu dróg to zachowuje.

## Related Research

- `context/archive/2026-10-13-first-live-round/research.md`
- `context/changes/remove-player-new-link/research.md`
- `context/changes/co-host-role/research.md`

## Open Questions

**K1: rozstrzygnięte 2026-12-02, przyjęte** (decyzja 6 w `change.md`; Karol: „luz”). Treść pytania: gdy głosuje host, log bramki Supabase przez około dzień trzyma
„konto hosta wywołało głosowanie nad usunięciem o T”, a z tego, nad kim wtedy trwało głosowanie, da się odczytać cel.
Widzi to tylko twórca gry, który i tak w trakcie głosowania może podejrzeć bazę (granica z PRD). Rekomendacja: przyjąć
i dopisać do zasady w `AGENTS.md` (koszt zero). Alternatywa: host dostaje osobny token gracza w każdym pokoju, a jego głos
za usunięciem idzie jak głos gościa (zmiana `create_room`, ciasteczek i ścieżek hosta, przynajmniej jedna faza więcej).

**Open Question 9 z PRD (Karol, pojedynczo w planie), z kosztem technicznym:**

1. Cofanie głosu „za”: technicznie proste (głosujący jest zapisany, w odróżnieniu od urny rundy).
2. Kilka głosowań naraz: jedno na pokój to jeden wiersz i brak reakcji łańcuchowej; kilka naraz to wiersz na cel i
   ponowne sprawdzanie pozostałych głosowań po każdym usunięciu (usunięty głosujący, niższy próg).
3. Liczba głosów na ekranach („2 z 3”): nowe pole w `room_lobby`; nie zdradza, kto.
4. Ekran usuniętego głosowaniem: dziś ten sam tekst co po usunięciu przez prowadzącego; inny tekst wymaga nowego śladu
   po usunięciu (wzór `moved`), czyli zapisu o osobie dłużej niż trwa głosowanie. Rekomendacja techniczna: ten sam tekst.
5. Dokuczanie ponawianiem: otwierający jest anonimowy, więc prowadzący nie wie, kogo usunąć. Możliwe: przerwa liczona
   w pytaniach dla tego samego celu (zapis tylko o celu, bez głosujących) albo nic poza decyzją 4. Limit na otwierającego
   wymagałby trzymania „kto otwierał” dłużej niż głosowanie i odpada przez zasadę anonimowości.

**Wygląd (Karol na zrzutach):** gdzie gracz otwiera głosowanie (odsłona nie ma listy „Gracze”), jak wygląda pasek
„trwa głosowanie nad X” i „Za”, co widzi usuwany.

**Luka:** czy Workers Logs zapisują adres IP gracza. Gdyby tak, linia „POST …/<trasa głosowania> o T” z IP łączy osobę
z głosem „za” przez 3 dni. Ta sama luka dotyczy głosu w rundzie (tam bez celu). Do sprawdzenia w planie: dokumentacja
Workers Logs albo jedno wywołanie w panelu Cloudflare.

**Do planu (technika, bez decyzji Karola):** brzmienie wyjątku w twardej zasadzie `AGENTS.md:7`; nowy wiersz słownika i
nazwy w kodzie; „czy ja już zagłosowałem” z serwera tylko dla siebie albo z karty; ponowne sprawdzanie progu w
`remove_player`; głosowanie w poczekalni w sprzątaniu po 12 h; kolejność `db push` przed scaleniem.

## Uzupełnienie 2026-12-04 (przed planem)

Decyzje Karola 7–11 (`change.md`) rozstrzygnęły całe Open Question 9. Przed wywiadem planu sesja sprawdziła trzy luki
(trzech podagentów, kod bez zmian od `fc91bed`).

**Workers Logs a adres IP (luka wyżej): prawdopodobnie zapisują.** Dokumentacja Cloudflare nie wymienia pól, ale log
wywołania trzyma żądanie z nagłówkami („request metadata, and headers are automatically captured”,
https://developers.cloudflare.com/changelog/2025-04-07-increase-trace-events-limit), a maskuje tylko `cookie`,
`set-cookie` i nazwy z „auth”, „key”, „secret”, „token”, „jwt”
(https://developers.cloudflare.com/workers/runtime-apis/handlers/tail/), więc `cf-connecting-ip` zostaje jawny.
Przechowywanie od 2026-12-01: 7 dni, nie 3 (https://developers.cloudflare.com/observability/pricing/). `wrangler.jsonc`
ma tylko `"observability": { "enabled": true }` (logi wywołań włączone, każde żądanie). Potwierdzenie: jeden zapisany
log w panelu Cloudflare (`$workers.event.request.headers.cf-connecting-ip`). Cel głosu idzie w treści POST, więc w logu
jest „ten adres IP zagłosował za usunięciem w pokoju R o T”, bez celu i bez nicku; to samo dziś dotyczy głosu w rundzie.
Tańsze wyłączenie: `"logs": { "invocation_logs": false }` (zostają linie `logEvent` i metryki panelu; znika
przeszukiwalna linia na każde żądanie, a czy zostają niezłapane wyjątki, dokumentacja nie mówi).
**K2 do wywiadu planu (Karol, pojedynczo):** A. przyjąć jako granicę jak K1 i dopisać do wyjątku w `AGENTS.md` (koszt
zero; rekomendacja sesji: twórcą gry jest Karol, log nie ma celu ani nicku, a powiązanie IP z osobą wymaga wiedzy
spoza gry); B. wyłączyć logi wywołań (gorzej szukać błędu 500, potrzebny własny `logEvent` przy każdym błędzie).

**Budżety testów (stan 04.12):** e2e otwiera 42 gry na przebieg (33 `chromium` + 9 `phone`; liczone wywołania `openRoom`
w `tests/e2e/support/room.ts:32` i `createGame` w `english.spec.ts`), limit 60 na godzinę w `create_room`
(`security_hardening.sql:116-118`; komentarze `:22`, `:111` mówią nieaktualnie „37”). Testy bazy: 27 rejestracji
(`newHost`, `tests/db/support/clients.ts:33`) na limit 30 na 5 minut (`supabase/config.toml:194`): nowy plik testów bazy
z jednym hostem daje 28. Ostatnie definicje funkcji jak w „Code References” (bez zmian); `close_stale_games` jest w
schemacie `private`, cron `20261014101925_close_stale_games.sql:42`. Nowe migracje od researchu tylko
`20261120174140_game_history_details.sql` i `20261123125426_question_base_snapshot.sql` (żadna nie dotyka tych funkcji).

**Klucze i pgTAP:** nowy klucz `room_lobby` wchodzi do posortowanego `LOBBY_KEYS` (`tests/db/support/rounds.ts:288-302`) z
uzasadnieniem w komentarzu (`:275-287`), do `LobbyState` i `parseRoomState` (`src/lib/rooms/shared.ts:157-173`,
`:460-504`; `parseLobbyState` `:514-540` wymaga obecności kluczy z listy `:518-527`) i do komentarza `:506-513`.
pgTAP (`plan(512)` w `round_creator_view.test.sql:92`): nowa tabela w `private` trafia sama do trzech ogólnych asercji
(granty, publikacja, kolumny czasu, `:1296-1304`, pomocniki `:479-540`); `relpersistence` i `table_privs_are` to
osobne asercje na tabelę (wzór `question_proposals` `:1865`, `:1870`), każda podnosi `plan`.

**Ekrany (gdzie głosowanie):** `RoomScreen.tsx:503-582` wybiera widok (zamknięta, poczekalnia, pominięte, głosowanie,
odsłona); przystanek po ostatnim pytaniu to odsłona albo pominięte z `questionsLeft === false`. Lista „Gracze”: w
poczekalni u wszystkich, w głosowaniu dopiero po własnym głosie albo u spóźnionego bez głosu (`RoundVoting.tsx:396-422`),
na odsłonie, pominiętym i końcu gry brak. Pasek nad widokiem (`RoomScreen.tsx:600-657`, bez stanu `closed`) stoi na
każdym ekranie, więc tam pasuje „trwa głosowanie nad X”; na telefonie dół zajmują emotki (`EmoteBar`, 72 px) i pigułka
czatu, więc pasek u góry. Nagłówek (`HeaderActions`) to osobna wyspa bez stanu pokoju. W `src/components/ui` nie ma
dialogu, popovera ani arkusza; ręczne wzory: menu `LanguageSwitch.tsx:94-150`, rozwijana lista
`QuestionProposals.tsx:241-280`, popover `PlayerColorPicker.tsx:149-175`. Podglądy: `/dev/room-window?state=<klucz>&lang=en`
(`Sample` `:326-356`, mapowanie `:1348-1363`), `/dev/room-states?lang=en#<id>`; pole stanu wkłada się do `initial`.

**Wnioski techniczne sesji (do planu, bez decyzji Karola):**

- „Czy ja już zagłosowałem za” z serwera tylko dla samego głosującego (pole w `room_lobby`, wzór `own_proposals`), nie z
  karty: „Cofnij” (decyzja 7) musi działać po odświeżeniu i po powrocie z innego urządzenia, a baza i tak zna głosującego
  przez czas głosowania. Dopisek do wyjątku w `AGENTS.md`.
- Tabele: głosowanie (jedno na pokój, decyzja 8: cel i numer rundy otwarcia), głosujący za (bez FK do `players`, kasowani
  kaskadą z głosowaniem), przerwa dla celu (decyzja 11: cel i numer pytania, od którego znów wolno; bez głosujących).
  Próg w `room_lobby` liczony przy odczycie: potrzeba `floor((gracze − 1) / 2) + 1`.
- Koniec głosowania widziany przez pokój („usunięty” albo „przepadło”) może wywnioskować sama otwarta karta (pasek nad X
  znika, a X zniknął z listy albo nie), bez śladu w bazie; czy w ogóle go pokazywać, to pytanie do wywiadu.
- Fazy jak S-09: baza z dokumentami → serwer gry → ekrany (najpierw galeria wariantów: gdzie się otwiera głosowanie,
  pasek, widok usuwanego, potwierdzenie otwarcia) → wdrożenie (`db push` przed scaleniem).
