# Głosowanie pokoju nad usunięciem gracza (S-31) — Plan Brief

> Full plan: `context/changes/removal-vote/plan.md`
> Research: `context/changes/removal-vote/research.md`

## What & Why

Pokój sam może usunąć niechcianego gracza głosowaniem, niezależnie od woli hosta. To pomysł graczy z 2026-12-01 (punkt U
kolejki, PRD FR-032). Każdy gracz otwiera głosowanie nad gościem bez roli albo nad współhostem, nigdy nad hostem.
Usunięcie następuje, gdy „Za” zagłosuje ponad połowa pozostałych graczy. Nikt nie widzi, kto głosował.

## Starting Point

Dziś usuwa tylko prowadzący. Robi to `remove_player` z S-09, a pokój dostaje przy tym nowy link i nowy klucz kanału.
Głos w rundzie nie zostawia w bazie pary „kto na kogo”, bo urna rundy rozdziela głosującego i cel. Przy głosowaniu
z samym „Za” i jednym celem takie rozdzielenie nie działa. Cloudflare zapisuje każde wejście na stronę z adresem IP
i trzyma je 7 dni.

## Desired End State

Przykład: przy czterech graczach Ania otwiera głosowanie nad Bartkiem. Wszyscy widzą pasek „Trwa głosowanie nad
Bartkiem · Za: 1 z 2”, a Bartek widzi go bez przycisku.

- Gdy host da „Za”, Bartek zostaje usunięty tak jak przez prowadzącego. Na jego karcie jest „Usunięto cię z pokoju…”,
  pozostali dostają jedno zdanie, że go nie ma, a host widzi nowy link.
- Gdy Ania cofnie ostatnie „Za” albo głosowanie przepadnie przy drugim następnym pytaniu, ekrany mówią, że Bartek
  zostaje. Nad Bartkiem jest wtedy przerwa na dwa pytania.

## Key Decisions Made

| Decision                                             | Choice                                                                                       | Why (1 sentence)                                                                              | Source               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------- |
| Kogo można usunąć                                    | Gościa bez roli i współhosta, nigdy hosta (decyzja 1)                                        | Host prowadzi grę na swoim koncie                                                             | Research (change.md) |
| Próg                                                 | Ponad połowa pozostałych, czyli `floor((gracze − 1) / 2) + 1` (2)                            | Uśpione telefony nie blokują dużego pokoju                                                    | Research (change.md) |
| Co widzi usuwany                                     | Pasek jak reszta, bez głosu (3)                                                              | Nic nie dzieje się za jego plecami                                                            | Research (change.md) |
| Jak długo trwa                                       | Do drugiego następnego pytania, bez timera (4)                                               | Mierzone pytaniami, nie czasem                                                                | Research (change.md) |
| Po usunięciu                                         | Nowy link i klucz kanału jak w FR-004 (5)                                                    | Usunięty nie wraca sam                                                                        | Research (change.md) |
| Konto hosta w logu Supabase                          | Przyjęte jako granica, około 1 dnia (6)                                                      | Osobny token hosta kosztuje co najmniej fazę                                                  | Research (change.md) |
| Cofanie, jedno naraz, liczba, ten sam ekran, przerwa | Tak, tak, „Za: n z m”, tak, dwa pytania (7–11)                                               | Pomyłka kosztuje kolegę; prosty stan; mniej dokuczania                                        | Research (change.md) |
| Adres IP w logach Cloudflare (K2)                    | Wyłączyć zapis wejść; gdy IP zostanie przy liniach gry, wyłączyć logi (12)                   | Z kolejności wejść i IP da się odczytać nick, a PRD obiecuje, że twórca gry nie odzyska głosu | Plan                 |
| Czy pokój widzi koniec                               | Krótka informacja w obu przypadkach, składana przez kartę (13)                               | Na odsłonie nie ma listy „Gracze”, a w bazie nie zostaje ślad                                 | Plan                 |
| Jak pilnować jednego głosu                           | Nielogowana tabela „Za” na czas głosowania, bez grantów, bez czasu i bez klucza do `players` | Inne drogi nie dają lepszej gwarancji za rozsądny koszt                                       | Research             |
| „Czy ja dałem Za”                                    | Z serwera, tylko dla samego głosującego (`me_for`)                                           | „Cofnij” działa po odświeżeniu i na innym urządzeniu                                          | Research             |
| Gość z kontem                                        | Trasa woła bazę bez jego sesji, a middleware jej nie czyta (przegląd planu, F1)              | Jego konto nie trafia do logu bramki Supabase, także przez `auth.getUser()` w middleware      | Research, przegląd   |

## Scope

**In scope:**

- trzy tabele w `private`, ruchy „Za” i „Cofnij”, wspólny pomocnik usunięcia z S-09, przepadanie, przerwa,
  sprzątanie i klucz `removal` w `room_lobby`;
- dwie trasy Workera, klient bez sesji (w trasie i w middleware), odmowy PL i EN, wyłączenie zapisu wejść i kroki
  smoke;
- galeria wariantów, pasek, otwieranie głosowania także tam, gdzie nie ma listy „Gracze”, informacja o końcu, fokus,
  czytnik ekranu, podglądy i e2e;
- PRD, wyjątek w twardej zasadzie `AGENTS.md`, słownik i plan testów.

**Out of scope:**

- zatrzymywanie głosowania przez prowadzącego i usuwanie hosta;
- kilka głosowań naraz i limit otwarć na gracza;
- osobny ekran usuniętego głosowaniem i informacja po przeładowaniu;
- timery;
- osobny token hosta, zamiennik rekordu wejść i rozpoznawanie usuniętego pod innym nickiem.

## Architecture / Approach

Ruch „Za” to jedna funkcja bazy pod blokadą pokoju. Odmowy idą jako dane, sprawdzane przed pierwszym zapisem, a
odpowiedź to tylko `{ok:true}`. Głos, który osiąga próg, woła `private.remove_from_room`, czyli kroki S-09 wyjęte do
pomocnika. Pomocnik po każdym usunięciu sprawdza głosowanie na nowo. Dzięki temu spadek progu albo zniknięcie
ostatniego głosującego rozstrzyga się w tym samym ruchu.

Przepadanie odpowiada `open_next_round`, a koniec gry i sprzątanie odpowiadają `drop_round_state` i
`close_stale_games`. Ekran dostaje stan w kluczu `removal`, a informację o końcu składa sama karta z poprzedniego i
nowego stanu (wzór `roleNotice`).

## Phases at a Glance

| Phase                 | What it delivers                                                                                                       | Key risk                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1. Baza z dokumentami | Tabele, ruchy, pomocnik usunięcia, przepadanie, przerwa, klucz `removal`, testy bazy, pgTAP, PRD, AGENTS.md, słownik   | Starsza kopia którejś z pięciu funkcji cofnie po cichu wcześniejszą zmianę    |
| 2. Serwer gry         | Trasy `removal-vote` i `removal-withdraw`, klient i middleware bez sesji, odmowy, parser, wyłączony zapis wejść, smoke | Nowy parser odrzuca stan bez `removal`, więc `db push` musi iść pierwszy      |
| 3. Ekrany             | Wybór Karola na galerii, potem pasek, otwieranie, informacja o końcu, podglądy, czytnik ekranu, e2e                    | Wejście tam, gdzie nie ma listy „Gracze”; budżet e2e (43 z 60)                |
| 4. Wdrożenie          | `db push`, przeklikanie, scalenie, smoke na produkcji, linia logu w panelu, gra z ekipą                                | IP doklejane przez Cloudflare do linii gry, wtedy mały PR bez logów przed grą |

**Prerequisites:** gałąź `removal-vote` od `f3544a8`; `db push` z dobrej sieci (nie z eduroam); zgoda Karola na każdy
push, `db push` i smoke na produkcji.
**Estimated effort:** około 4–6 sesji. Faza 1 jest największa, a faza 3 czeka na wybór Karola.

## Open Risks & Assumptions

- Dokumentacja Cloudflare nie mówi, czy przy wyłączonym zapisie wejść linie `logEvent` niosą nagłówki żądania. Rozstrzyga
  to jedna linia w panelu po wdrożeniu (4.5), a decyzja 12 ma gotowy ruch na wypadek odpowiedzi „tak”.
- Dwie konsekwencje istniejących decyzji, bez nowego pytania:
  - spadek progu po usunięciu kogoś innego przez prowadzącego usuwa cel od razu (decyzje 2 i 9);
  - usunięcie ostatniego głosującego „Za” daje celowi przerwę (decyzja 11).

  Karol może je poprawić przy przeglądzie planu.

- Kto podgląda bazę na żywo w trakcie głosowania, widzi parę „kto dał Za”. To przyjęta granica z PRD, jak przy rundzie
  (D1).
- Budżety testów są blisko limitu: 28 z 30 rejestracji i 43 z 60 gier. Przy około 45 grach specyfikacje trzeba
  rozdzielić na drugie konto.

## Success Criteria (Summary)

- Pokój usuwa gracza głosowaniem i nikt, także twórca gry po fakcie, nie dowie się, kto głosował.
- Każdy gracz widzi, że trwa głosowanie i ile brakuje, a po końcu wie, czy usunięty gracz wyleciał, czy zostaje.
- Prowadzący dostaje nowy link jak po S-09, a usunięty nie wraca sam.
