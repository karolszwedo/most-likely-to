# Plan pierwszego wdrożenia: Most Likely To na Cloudflare Workers

## Stan po wdrożeniu (26.09.2026)

- **Gra:** https://most-likely-to.charlesonthewave.workers.dev
- **Kod:** https://github.com/karolszwedo/most-likely-to (publiczne repo), gałąź `main`.
- **Wdrażanie:** każdy push do `main` buduje i wdraża Cloudflare Workers Builds (`npm run build`, potem `npx wrangler deploy`). GitHub Actions (`ci`, `smoke`) tylko sprawdza kod i nie blokuje wdrożenia.
- **Worker `most-likely-to`** na koncie Cloudflare (plan Free), subdomena `charlesonthewave.workers.dev`:
  - sekrety `SUPABASE_URL` i `SUPABASE_KEY` (typ `secret_text`, klucz publishable), wgrane raz przez `npx wrangler deploy --secrets-file .dev.vars`; kolejne wdrożenia ich nie ruszają;
  - powiązania: `ASSETS` (pliki z `dist/client`), `IMAGES`, `SESSION` → KV `most-likely-to-session`. KV utworzył wrangler przy pierwszym wdrożeniu (sesje Astro), a Workers Builds używa tego samego.
- **Supabase:** projekt `most-likely-to` (Frankfurt), jedyny, więc wspólny dla rozwoju i produkcji.
  - → Od 07.10.2026 (S-05, faza 1): Confirm email **włączone** i ma takie zostać (wyłączone pozwala przejąć konto hosta przez logowanie dostawcą). Site URL `https://most-likely-to.charlesonthewave.workers.dev/auth/signin`, Redirect URLs `http://localhost:4321/**` i `http://localhost:4322/**`. W Authentication → Users są tylko 2 konta: Karola i testowe dla smoke (`SMOKE_EMAIL` w `.dev.vars`).
  - → Od 07.10.2026 (S-05, faza 2): Discord i Google włączone (sekcja „Logowanie przez dostawców” niżej). Doszły konta Karola z logowania dostawcą: prywatny Gmail (hasło losowe plus Google) i konto z Discorda. Konto z hasłem na adres z pracy znika po fazie 4 S-05.
  - → 08.10.2026 (S-05, faza 4): konto z hasłem na adres z pracy usunięte. W Authentication → Users są 3 konta: Karola z Discorda, Karola z prywatnym Gmailem (hasło losowe plus Google) i testowe. Na produkcji sprawdzone: smoke z `SMOKE_OAUTH=1` 15/15, logowanie Discordem i Google na laptopie i na Androidzie (także z linku w Discordzie) oraz wygaśnięcie logowania po ponad 300 s z polskim komunikatem. iOS niesprawdzony (`context/changes/one-click-host-login/phone-test.md`).
  - → 27.10.2026 (przegląd S-11): gry konta testowego nie liczą się do `private.question_stats`, bo jego UUID (`d894161a-7308-48d9-984b-17937b1a3013`) jest w `private.stats_excluded_hosts` (migracja `20261026074427`). Konto testowe założone od nowa dostaje nowy UUID: przed pierwszym smoke trzeba nowej migracji, która dopisze go do tej tabeli, inaczej każdy smoke po cichu doliczy się do danych o pytaniach i nie da się go potem odjąć.
- **Wersje:** `c1c7a3b4` (ręczne wdrożenie), `4e3d91b8` (pierwsze z Workers Builds, commit `800c10d`). Próba cofnięcia `4e3d91b8 → c1c7a3b4 → 4e3d91b8` przeszła w kilka sekund.
- **Cofnięcie przy awarii:** `npx wrangler rollback` (ask) wraca do poprzedniej wersji. Nie cofa danych (KV, Supabase), a następny push do `main` znów wdroży najnowszy kod.

## Logowanie przez dostawców (S-05, od 07.10.2026)

Host loguje się Discordem albo Google (`POST /api/auth/oauth` → Supabase → dostawca → `GET /api/auth/callback`). Oba panele dostawców mają jeden adres zwrotny, `https://<ref>.supabase.co/auth/v1/callback` (Supabase pokazuje go w ustawieniach dostawcy jako „Callback URL”). Ten adres obsługuje i rozwój, i produkcję.

- **Discord:** aplikacja „Most Likely To” w Discord Developer Portal na koncie Discord Karola. OAuth2 → Redirects: adres zwrotny jak wyżej. Pola Privacy Policy i ToS są puste.
- **Google:** projekt „Most Likely To” (bez organizacji) na prywatnym koncie Google Karola, które gracze nie widzą. Gmaila gry nie ma, bo Google odrzuciło zakładanie konta. Google Auth Platform:
  - odbiorcy External, tryb Testing: bez publikacji, bez logo i bez listy testerów. Przy samych zakresach `openid`, `userinfo.email` i `userinfo.profile` logować się może każdy, a zgoda nie wygasa po 7 dniach (https://support.google.com/cloud/answer/15549945);
  - „User support email” to grupa Google gry, założona na tym samym koncie. Członków widzi tylko właściciel, a anonimowy gość strony grupy widzi „Content unavailable”. Gracz widzi tylko nazwę gry i adres grupy. Mail na grupę trafia do skrzynki Karola. Graczom odpowiadamy na Discordzie, nie z prywatnej skrzynki, bo odpowiedź ujawniłaby jej adres;
  - „Contact information” to prywatny adres Karola, widoczny tylko dla Google;
  - klient Web application „Supabase” z adresem zwrotnym jak wyżej. Authorized domains są puste, konsola o nie nie prosiła;
  - ekran zgody pokazuje `<ref>.supabase.co` zamiast nazwy gry. To przyjęte ryzyko, bo poprawka wymaga płatnej własnej domeny w Supabase.
- **Supabase** → Authentication → Sign In / Providers: Discord i Google włączone. „Allow users without an email” i „Skip nonce checks” są wyłączone.
- **Sekrety dostawców** są tylko w panelu Supabase: nie w repo, nie w `.dev.vars`, nie w czacie. Wymiana:
  - Discord: OAuth2 → Reset Secret, potem wklejenie w Supabase (Discord);
  - Google: klient „Supabase” → dodanie nowego sekretu, wklejenie w Supabase (Google), potem wyłączenie starego.
- **Po każdej zmianie ustawień dostawcy** (sekret, client id, adres zwrotny) Karol loguje się raz ręcznie na laptopie. Smoke takiej pomyłki nie wykryje, nawet z `SMOKE_OAUTH=1`: Supabase odsyła do dostawcy bez sprawdzania tych wartości, a sekret sprawdza dopiero wymiana kodu po zgodzie.
- **Smoke:** domyślnie sprawdza start logowania (302 do Supabase i ciasteczko PKCE) oraz callback bez kodu i po anulowaniu. `SMOKE_OAUTH=1` idzie jeden skok dalej, do discord.com i accounts.google.com. Wymaga to włączonych dostawców, więc działa tylko na projekcie Supabase, a nie w CI.
  - → 08.10.2026 (przegląd S-05): smoke sprawdza dokładnie ciasteczko `…-auth-token-code-verifier`, bo tylko je czyta callback (auth-js zapisuje je obok ciasteczek na każdy start „w okresie przejściowym”). Ciasteczka sesji i PKCE mają `HttpOnly` (`src/lib/supabase.ts`), a callback przepuszcza tylko krótkie kody błędów (inaczej `unknown`).
- **Rejestracja e-mailem przez API Supabase (przyjęte ryzyko, przegląd S-05, 08.10.2026):** gra nie ma rejestracji, ale Supabase nadal przyjmuje `POST https://<ref>.supabase.co/auth/v1/signup` z kluczem publishable (wysyłanym do przeglądarek dla Realtime), dopóki dostawca Email jest włączony. Jest potrzebny do logowania hasłem konta testowego. Przy „Confirm email” ON takie konto zostaje niepotwierdzone, a domyślna poczta Supabase nie wysyła maili poza zespół, więc nie zaloguje się ani nie przejmie cudzego konta. Przy próbie logowania widzi komunikat „Zaloguj się przez Discord albo Google”. Zamknięcie, gdy będzie potrzebne: hook `before_user_created` odrzucający rejestrację e-mailem albo wyłączenie dostawcy Email po przejściu smoke na inne logowanie.
- **Serwery deweloperskie:** `localhost` tylko na portach 4321 i 4322 (Redirect URLs), `127.0.0.1` na dowolnym porcie. Na innym porcie `localhost` po cichu odeśle logowanie na produkcję. Astro na Windows słucha domyślnie tylko na `[::1]`, więc pod `127.0.0.1` trzeba uruchomić `npm run dev -- --host 127.0.0.1`.
- **Sprawdzone lokalnie 07.10.2026** (faza 2):
  - oba logowania działają na `localhost:4321`, `127.0.0.1:4321` i `localhost:4322`;
  - anulowanie zgody kończy się polskim komunikatem;
  - Google na adres istniejącego konta dołącza się do tego konta;
  - wylogowanie w jednej przeglądarce nie wylogowuje drugiej (`scope: "local"`).
- **Polityka prywatności:** nie ma. To przyjęte ryzyko, bo gra jest na razie tylko dla znajomych. Polityka wraca przed otwarciem gry dla obcych: wymaga jej Discord Developer Policy, a dotyczy też ekranu zgody Google i art. 13 RODO.

## Migracje Supabase (od 07.10.2026, S-01)

- **Połączenie CLI:** Karol raz uruchamia `npx supabase login` i `npx supabase link --project-ref xadljhxjgmckjlmsgmmj` (hasło do bazy wpisuje w podpowiedź, nie w czat). Stan połączenia leży w `supabase/.temp/` (poza gitem) katalogu, w którym je zrobiono, więc każdy worktree i nowy klon łączy się osobno.
  - → 07.10.2026: połączone w worktree S-01 (`C:\Users\karol\10xdevs-room-lobby`). Hasło do bazy nie było potrzebne: CLI 2.117 przy `link`, `db push` i `migration list` tworzy tymczasową rolę logowania przez konto z `supabase login`. Główny katalog `C:\Users\karol\10xdevs` nie jest połączony.
- **Nowa migracja:** `npx supabase migration new <nazwa>`. Zasady dla tabel i funkcji są w `AGENTS.md` (Conventions).
- **Próba przed jedyną bazą:** bez Dockera lokalnie nie ma Postgresa. CI na PR do `main` (`supabase start`) wgrywa migracje na czystą bazę z `auto_expose_new_tables = false` i uruchamia smoke. Push gałęzi nie wdraża produkcji. Workers Builds dla gałęzi jest od 08.10.2026 wyłączony (Etap 6).
- **Wgranie (ask, za zgodą Karola):** `npx supabase db push --dry-run` (lista plików do wgrania), `npx supabase db push`, potem `npx supabase migration list` (kolumny Local i Remote).
- **Nigdy SQL w panelu:** omija historię migracji i psuje następne `db push`. Wgranej migracji nie edytujemy; poprawka i wycofanie to nowa migracja.
- **Zmiana uprawnień w Supabase:** nowe tabele w `public` przestają dostawać uprawnienia dla `anon` i `authenticated` (istniejące projekty od 30.10.2026 według supabase/discussions#45329). Nasze migracje odbierają i nadają uprawnienia jawnie, więc działają przed zmianą i po niej.
- **Wgrane migracje:**
  - `20261007122858_room_lobby` (S-01, 07.10.2026): tabele `rooms`, `players`, `player_secrets` i funkcje `create_room`, `join_room`, `room_link`, `room_lobby`. Przed wgraniem zielone CI na PR #1. Po wgraniu z kluczem publishable: tabele dają 401 `permission denied`, `create_room` jako `anon` też, a funkcje gościa odpowiadają.
    - Advisors → Security po wgraniu: 0 błędów. Ostrzeżenia 0028/0029 dla `join_room`, `room_link` i `room_lobby` są zamierzone (wejście gościa). To samo ostrzeżenie dotyczy `public.rls_auto_enable()`, funkcji Supabase od automatycznego RLS, której nie ma w naszych migracjach. Info „RLS Enabled No Policy” dla `player_secrets` też jest zamierzone. „Leaked Password Protection Disabled” było już wcześniej (ustawienie Auth).
  - `20261022132240_latecomer_admission` (S-08, 22.10.2026): tabela `public.join_requests` dostępna tylko przez funkcje (RLS, bez grantów) i funkcje `request_join`, `join_request_state`, `admit_latecomer`, `reject_latecomer`; `room_lobby` zwraca `requests` (tylko host) i `round.eligible`, a `private.drop_round_state` kasuje prośby przy każdym zamknięciu pokoju. Przed wgraniem zielone CI na PR #14 (`db` z pgTAP 128/128, `e2e`, `smoke`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker ignoruje nowe klucze `room_lobby`.
    - Advisors → Security po wgraniu: 0 błędów, 23 ostrzeżenia, 6 informacji. Nowe ostrzeżenia są zamierzone, jak dla wcześniejszych funkcji: 0028 i 0029 dla `request_join` i `join_request_state` (wejście spóźnionego bez logowania), 0029 dla `admit_latecomer` i `reject_latecomer` (host sprawdzany w środku funkcji, jak `end_game`). Nowa informacja „RLS Enabled No Policy” dla `join_requests` też jest zamierzona (tabela tylko przez funkcje).
  - `20261027121442_co_host_role` (S-07, 31.10.2026): kolumna `players.cohost`, `private.leader_refusal` (bez grantów), siedem ruchów prowadzącego (`start_game`, `reveal_round`, `next_round`, `skip_round`, `end_game`, `admit_latecomer`, `reject_latecomer`) z `p_player_token default null` i grantem `anon, authenticated`, `set_cohost` (tylko `authenticated`), `room_lobby` z `cohost`, `requests` i `leader_draw` dla prowadzących. Przed wgraniem zielone CI na PR #30 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker ignoruje nowe klucze, a `p_player_token` ma wartość domyślną.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 38 ostrzeżeń. Nowe są zamierzone: 0028 dla siedmiu ruchów prowadzącego (współhost bez konta, prowadzący sprawdzany w środku funkcji przez `leader_refusal`) i 0029 dla `set_cohost` (host sprawdzany w środku funkcji).
  - `20261031090821_player_color_choice` (S-18, 31.10.2026): kolumna `players.color` (uzupełnienie dzisiejszych kolorów `((seat - 1) % 20 + 20) % 20`, `not null`, `check` 0–19, bez wartości domyślnej), `private.free_color` (bez grantów), `create_room`, `join_room` i `admit_latecomer` z pierwszym wolnym kolorem (sygnatury bez zmian), `set_player_color` (grant `anon, authenticated`), `room_lobby` z `color`. Przed wgraniem zielone CI na PR #32 (`ci`, `smoke`, `db` z pgTAP, `e2e`) i przegląd implementacji APPROVED. `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker ignoruje nowy klucz `color`. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) zielony.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 40 ostrzeżeń. Nowe są zamierzone: 0028 i 0029 dla `set_player_color` (gracz bez konta zmienia swój kolor, host i gość sprawdzani w środku funkcji).
  - `20261101125331_remove_player` (S-09, 02.11.2026): `remove_player` (grant `anon, authenticated`): prowadzący usuwa gościa w jednej transakcji: runda przestaje czekać na usuniętego, który nie głosował (i odsłania się, gdy reszta już zagłosowała), jego kciuk i wiersz `players` znikają, a pokój dostaje nowy `link_token`. `room_lobby` zwraca `link_token` tylko prowadzącym (sygnatura bez zmian). Przed wgraniem zielone CI na PR #36 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker pomija nowy klucz `link_token` i nie zna `remove_player`. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) zielony, 99/99, z usunięciem gościa i wymianą linku.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 42 ostrzeżenia. Nowe są zamierzone: 0028 i 0029 dla `remove_player` (współhost bez konta, prowadzący sprawdzany w środku funkcji przez `leader_refusal`).
  - `20261103151953_rejoin_after_refresh` (S-04, 03.11.2026): `request_return` (grant `anon, authenticated`): gość bez ciasteczka prosi o powrót na swój nick, w poczekalni i w grze; kolumna `join_requests.player_id` i status `moved` (ślad starego tokenu). `admit_latecomer` przy prośbie o powrót przepina token miejsca w `player_secrets` (miejsce, kolor, rola, wyniki i `me_voted` zostają), `reject_latecomer` działa też w poczekalni, `join_request_state` zwraca `moved` i `returning`, `room_lobby` nowy klucz `returning` (sygnatury bez zmian). Przed wgraniem zielone CI na PR #39 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker pomija klucz `returning` i nie zna `request_return`. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) zielony, 109/109, z powrotem bez ciasteczka; po scaleniu PR #39 (`4de89bf`, wersja Workera `a3faa121`) smoke na produkcji też 109/109.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 44 ostrzeżenia. Nowe są zamierzone: 0028 i 0029 dla `request_return` (gość bez konta prosi o powrót, jak `request_join`; wpuszcza prowadzący w `admit_latecomer`).
  - `20261104095452_guest_question_proposals` (S-10, 06.11.2026): tabela `private.question_proposals` (unlogged, bez grantów, tylko przez funkcje), kolumna `private.game_questions.proposed`, `private.proposals_left` (limit 3 na gracza, bez grantów), `propose_question`, `approve_proposal` i `reject_proposal` (grant `anon, authenticated`, role sprawdzane w środku funkcji), `private.open_next_round` z pierwszeństwem zatwierdzonych pytań, `private.drop_round_state` i `private.close_stale_games` kasują propozycje, `room_lobby` nowe klucze `proposals` (tylko prowadzący) i `own_proposals` (sygnatura bez zmian). Przed wgraniem zielone CI na PR #42 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker pomija oba nowe klucze i nie zna trzech nowych funkcji, a nowy Worker bez nich odmówiłby stanu pokoju. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) zielony, 117/117; po scaleniu PR #42 (`f0ce719`) smoke na produkcji też 117/117.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 50 ostrzeżeń. Nowe są zamierzone: 0028 i 0029 dla `propose_question`, `approve_proposal` i `reject_proposal` (gracz bez konta proponuje, a współhost bez konta rozstrzyga; rolę sprawdza funkcja w środku).
  - `20261107091322_game_length` (S-19, 08.11.2026): kolumna `rooms.extra_questions` (domyślnie 0, bez przenoszenia danych), `private.question_count` i `private.unplayed_candidates` (bez grantów), strażnik w `private.open_next_round` (żadna runda po liczbie pytań gry), `more_questions` („Jeszcze 5 pytań”, grant `anon, authenticated`, prowadzący sprawdzany w środku funkcji), `room_lobby` z kluczem `question_count` dla każdego gracza (sygnatura bez zmian). Przed wgraniem zielone CI na PR #45 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu i poza grą: stary Worker pomija klucz `question_count` i nie zna `more_questions`, a nowy Worker bez tego klucza odmówiłby stanu pokoju. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) zielony, 124/124; po scaleniu PR #45 (`8f0544a`) smoke na produkcji też 124/124.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 52 ostrzeżenia. Nowe są zamierzone: 0028 i 0029 dla `more_questions` (współhost bez konta, prowadzący sprawdzany w środku funkcji przez `leader_refusal`).
  - `20261110131123_host_game_history` (S-13, 13.11.2026): `host_games` (zakończone gry hosta: data, liczba pytań, nicki) i `delete_game` (host kasuje zakończoną grę jednym `delete from public.rooms`, resztę zabiera kaskada; `private.question_stats` zostaje), obie z grantem tylko `authenticated`, host sprawdzany w środku funkcji; `join_request_state` daje nowy stan `gone` dla brakującego pokoju (sygnatura bez zmian). Bez zmian w tabelach i danych. Przed wgraniem zielone CI na PR #51 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker nie zna `gone`, ale dostaje go tylko ciasteczko skasowanej gry, a kasuje dopiero nowy kod. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) zielony, 133/133; ten pierwszy przebieg skasował zaległe zakończone gry konta smoke. Po scaleniu PR #51 (`8128c48`) smoke na produkcji też 133/133.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 54 ostrzeżenia. Nowe są zamierzone: 0029 dla `host_games` i `delete_game` (zalogowany host sprawdzany w środku funkcji).
  - `20261113134418_question_base`, `20261113134826_question_base_snapshot` i `20261113162527_question_base_checks` (S-17, 13.11.2026):
    - tabela `private.question_base` z numerem, kategorią i znacznikiem 18+ każdego pytania wspólnej bazy pytań, bez treści (RLS, bez grantów i polityk);
    - migawka 216 pytań z `src/data/questions.ts`;
    - `private.picked_candidates` (bez grantów), czyli reguła FR-005 jak `poolFrom` w Workerze. Przez nią `start_game`, `next_round`, `skip_round`, `more_questions`, `open_question_list` i `draw_list_question` przepuszczają tylko pytania z kategorii wybranych przez hosta, a 18+ tylko tam, gdzie host je włączył;
    - `create_room` odmawia nazw kategorii, których katalog nie zna (`invalid_categories`).

    Sygnatury, kody odmów i granty bez zmian. Przed wgraniem zielone CI na PR #53 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko te trzy migracje (tabela → migawka → sprawdzenia), a `migration list` po wgraniu ma je lokalnie i zdalnie. Wgrane przed scaleniem kodu: stary Worker wysyła numery z tej samej puli, więc baza je przepuszcza. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) przeszedł bez błędów. Po scaleniu PR #53 (`9cb4ec1`, wersja Workera `cc2bb76c`) smoke na produkcji też.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 54 ostrzeżenia, bez nowych. Zmienione funkcje mają te same granty, a katalog i `picked_candidates` leżą w `private` bez grantów.

  - `20261113214619_question_base_snapshot` (rozbudowa bazy pytań, 13.11.2026): migawka `src/data/questions.ts` z 400 pytaniami (101 z nich 18+), po 40 w każdej z 10 kategorii, w tym w nowych „Gry” (`znane-gry`) i „Popkultura” (`popkultura`). Stare 216 pytań zostały bez zmian (plik pytań tylko dopisany), a 184 nowe trafiły do `private.question_base`. Same dane: bez zmian w tabelach, funkcjach i grantach. Przed wgraniem zielone CI na PR #55 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie (20 migracji). Wgrana przed scaleniem kodu, według „Dopisywania pytań do wspólnej bazy pytań”: stary Worker losuje tylko spośród starych numerów, a te baza dalej zna. Po scaleniu PR #55 (`98b2e12`, wersja Workera `353fb9f7`) smoke na produkcji przeszedł bez błędów.

  - `20261114101656_players_channel_key` (`players-only-live-channel`, 14.11.2026): kolumna `public.rooms.channel_key` (klucz kanału, 22 znaki base64url, losowy dla każdego pokoju, także sprzed migracji). `room_lobby` daje go każdemu graczowi pokoju w każdym statusie, a `remove_player` losuje nowy razem z linkiem; powrót z innego urządzenia (S-04) go nie zmienia. Obie funkcje odtworzone z tą samą sygnaturą i tymi samymi grantami, bez nowych grantów i polityk na `rooms`. Przed wgraniem zielone CI na PR #57 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie (21 migracji). Wgrana przed scaleniem kodu: stary Worker pomija nowe pole stanu, a nowy odrzuca stan bez klucza. Po scaleniu PR #57 (`43093b4`, wersja Workera `3735e7bb`) smoke na produkcji przeszedł bez błędów, z dwoma nowymi krokami klucza kanału.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 54 ostrzeżenia, bez nowych.

  - `20261115095052_no_recent_repeats` (S-20, 15.11.2026): gra losuje najpierw pytania, których host nie zna ze swoich innych gier, a potem znane mu najdawniej. Znane to pytania z rund i listy pytań gry innych pokoi tego hosta, w każdym statusie (także pominięte, przerwane, usunięte z listy i przeredagowane); skasowana gra wypada. Kolejność trzyma jeden pomocnik `private.ordered_candidates` (bez grantów), a biorą ją `open_question_list`, `draw_list_question`, `private.unplayed_candidates` (a przez nią `next_round`, `skip_round` i `more_questions`) i `start_game`. `start_game` ma jedną wersję `(uuid, text, text, text[])`: nowy Worker wysyła kandydatów (`p_candidates`), a stary dalej `p_question_id` (oba z wartością domyślną). Do tego indeks `rooms_by_host`. Liczniki, kody odmów i granty bez zmian. Przed wgraniem zielone CI na PR #61 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie (22 migracje). Wgrana przed scaleniem kodu: stary Worker woła `start_game` po staremu i dostaje dawne zachowanie. Potem `npm run smoke` na serwerze dev (nowy kod na produkcyjnej bazie) zielony, 135/135; po scaleniu PR #61 (`53d8d43`, wersja Workera `ad0ec1f3`) smoke na produkcji też 135/135.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 54 ostrzeżenia, bez nowych. Ostrzeżenia 0028 i 0029 dla `start_game` przeszły na nową sygnaturę z tymi samymi grantami.

  - `20261116124645_question_base_snapshot` (druga rozbudowa bazy pytań, 16.11.2026): migawka `src/data/questions.ts` z 960 pytaniami (241 z nich 18+): po 80 w każdej z 10 starych kategorii i po 40 w nowych „Jedzenie i gotowanie” (`jedzenie-i-gotowanie`), „Randki i związki” (`randki-i-zwiazki`), „Pieniądze i zakupy” (`pieniadze-i-zakupy`) i „Zwierzęta i dom” (`zwierzeta-i-dom`). Stare 400 pytań zostały bez zmian (numer, treść, kategoria, 18+), a 560 nowych trafiło do `private.question_base`. Same dane: bez zmian w tabelach, funkcjach i grantach. Cała baza mieści się w limicie 1000 kandydatów jednego ruchu (test w `tests/unit/draw.test.ts`). Przed wgraniem zielone CI na PR #70 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie (23 migracje). Wgrana przed scaleniem kodu, według „Dopisywania pytań do wspólnej bazy pytań”: stary Worker losuje tylko spośród starych numerów, a te baza dalej zna. Po scaleniu PR #70 (`d504441`, wersja Workera `c11132a9`) CI na `main` i Workers Builds zielone, a smoke na produkcji (16.11.2026) przeszedł w całości.

  - `20261116172906_security_hardening` (`security-hardening`, 17.11.2026): część bazy z przeglądu bezpieczeństwa z 16.11.2026. Pokój mieści najwyżej 50 graczy razem z prowadzącym (`room_full` w `join_room`, `request_join` i `admit_latecomer`; powrót na swoje miejsce się nie liczy). Konto zakłada najwyżej 60 gier na godzinę (`too_many_games` w `create_room`, liczone indeksem `rooms_by_host`, bez nowej tabeli). `create_room` odmawia `invalid_categories` także za długiej listy kategorii i nazwy podanej dwa razy. `start_game` bez listy i bez kandydatów odmawia `no_questions`: gałąź startu na `p_question_id` zniknęła razem z odmową `invalid_question`, a sam parametr został tylko dla sygnatury (S-20 F3). Funkcje odtworzone z tymi samymi sygnaturami, wartościami domyślnymi, właścicielem i grantami. Przed wgraniem zielone CI na PR #72 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` (sieć akademika po kablu) pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie (24 migracje). Wgrana przed scaleniem kodu: stary Worker nie zna nowych kodów odmów, ale w zwykłej grze ich nie dostaje, a `start_game` wołał już z kandydatami. Potem `npm run smoke` na serwerze dev zielony, 138/138; po scaleniu PR #72 (`d8b3cbb`, wersja Workera `e91f016a`) CI na `main` i Workers Builds zielone, a smoke na produkcji 138/138 (z nagłówkami bezpieczeństwa i `Secure` ciasteczek sesji).
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 54 ostrzeżenia, bez nowych.

  - `20261120174140_game_history_details` (S-26 `game-history-details`, 21.11.2026): nowa funkcja `public.game_history(p_room_id uuid)` (`security definer`, właściciel `postgres`, `execute` tylko dla `authenticated`). Host dostaje jedną swoją zakończoną grę: graczy (nick, kolor) i rundy po kolei z tekstem wpisu listy, pochodzeniem pytania, a przy odsłonie wynikami, wstrzymaniami i liczbą kartek (ta zostaje w Workerze, tylko do dopisku o głosach usuniętego gracza). Obcy host, brak wołającego i nieznany pokój dostają `room_unknown`, gra otwarta `game_not_ended`. Nic nie zapisuje i nie zmienia innych funkcji. Przed wgraniem zielone CI na draft PR #87 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` (sieć akademika po kablu) pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie (25 migracji). Wgrana przed scaleniem kodu: stary Worker jej nie woła, więc gra się nie zmienia.
    - `npx supabase db advisors --linked --type security` po wgraniu: 0 błędów, 55 ostrzeżeń; jedno nowe, 0029 dla `game_history` (wywołanie przez zalogowanego), takie samo jak przy `host_games` i `delete_game`; bez ostrzeżenia 0028 (`anon`).

  - `20261123125426_question_base_snapshot` (S-28 `question-clarity`, 23.11.2026): migawka `src/data/questions.ts` po złagodzeniu granicy 18+ (decyzja 5 Karola z 23.11: 18+ dostaje tylko upijanie się i gry alkoholowe, hazard na pieniądze, wyraźny podtekst i aplikacje randkowe). Pytań 18+ jest 60 zamiast 241: 181 pytań dostało `adult = false`. Te same 960 numerów i te same kategorie, bez nowych i usuniętych wierszy. Same dane: bez zmian w tabelach, funkcjach i grantach. Poprawki brzmienia z tej samej zmiany są tylko w pliku (baza nie trzyma tekstu pytań). Przed wgraniem zielone CI na PR #93 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie. Wgrana przed scaleniem kodu: stary Worker ma za 18+ więcej pytań niż nowa baza, więc baza przyjmuje każde jego losowanie. W odwrotnej kolejności nowy Worker mógłby w grze bez 18+ wylosować pytanie, które stara baza ma jeszcze za 18+, i ruch by się nie udał. Po scaleniu PR #93 (`186bcd1`) CI na `main` i Workers Builds zielone, a smoke na produkcji (23.11.2026) przeszedł w całości (150/150).
  - `20261204105451_removal_vote` (S-31 `removal-vote`, 07.12.2026): głosowanie pokoju nad usunięciem gracza (FR-032). Trzy nielogowane tabele w `private`, bez grantów, polityk i kolumn czasu: `removal_votes` (jedno głosowanie na pokój), `removal_backers` (kto dał „Za”, tylko przez czas głosowania, bez klucza obcego do `players`) i `removal_pauses` (przerwa celu). Nowe funkcje `public.vote_to_remove` i `public.withdraw_removal_vote` (`security definer`, właściciel `postgres`, `execute` dla `anon` i `authenticated`) i pomocnicy bez grantów `private.removal_needed`, `private.current_round_number`, `private.settle_removal_vote` i `private.remove_from_room`. Odtworzone z tymi samymi sygnaturami i grantami: `remove_player` (kroki S-09 przeszły do `private.remove_from_room`), `room_lobby` (nowy klucz `removal`), `private.open_next_round` (głosowanie przepada przy pytaniu o numerze otwarcia + 2), `private.drop_round_state` i `private.close_stale_games` (kasują głosowanie i przerwy). Przed wgraniem zielone CI na PR #105 (`ci`, `smoke`, `db` z pgTAP, `e2e`). `db push --dry-run` pokazał tylko tę migrację, a `migration list` po wgraniu ma ją lokalnie i zdalnie (27 migracji). Advisors → Security po wgraniu: 0 błędów; nowe są tylko zamierzone ostrzeżenia 0028/0029 dla `vote_to_remove` i `withdraw_removal_vote` (wejście gościa), pomocnicy w `private` bez ostrzeżeń. Wgrana przed scaleniem kodu: stary Worker pomija klucz `removal` i nie woła nowych funkcji, a `remove_player` odpowiada mu jak dotąd. Nowy Worker wymaga `removal`, więc scalenie przed wgraniem zatrzymałoby otwieranie każdego pokoju. Przed scaleniem przeklikane na serwerze dev (baza produkcyjna) w czterech przeglądarkach, 13/13 kroków. Po scaleniu PR #105 (`f395ff4`, wersja Workera `34f8fd8c`) CI na `main` i Workers Builds zielone, a smoke na produkcji (07.12.2026) przeszedł w całości (164/164). Workers Logs po tym przebiegu (decyzja 12): linia `logEvent` `removal-vote` ma tylko `op`, `outcome`, `roomId`, metodę, ścieżkę z `REDACTED` i metadane Cloudflare (Ray ID, wersja), bez adresu IP i nagłówków żądania; jej wywołanie nie ma osobnego zapisu wejścia, a linia błędu `signin` (poziom `error`, zamierzony krok smoke ze złym hasłem) wygląda tak samo. Logi zostają włączone.

- **Zmiana bez migracji: wersja angielska (S-27 `english-version`, PR #92):** gra nie ma języka (decyzja Karola z 24.11.2026), więc baza się nie zmienia, `db push` odpada i kolejność jest zwykła: zielone CI, scalenie, Workers Builds, smoke na produkcji (157 kroków, z językiem ekranu, przełącznikiem i kartą linku po angielsku). Migracja `20261121200226_game_language` z pierwszej wersji tej zmiany (język gry) została skasowana na gałęzi i nigdy nie była na produkcji, więc jej wycofanie nie potrzebowało nowej migracji. Wycofanie Workera niczego w bazie nie zostawia; ciasteczko `mlt-lang` w przeglądarkach graczy stary Worker pomija. Po scaleniu PR #92 (`1e4f3d6`, 25.11.2026) CI na `main` i Workers Builds zielone, a smoke na produkcji przeszedł w całości (157/157).

## Przegląd pytań z gier (FR-021, od S-10)

Twórca gry przegląda pytania zatwierdzone z propozycji poza aplikacją: uruchamia poniższe zapytanie w panelu Supabase (SQL Editor). To sam odczyt, więc zasada „nigdy SQL w panelu” z sekcji o migracjach go nie dotyczy. Pytanie warte zachowania trafia do `src/data/questions.ts` drogą z sekcji „Dopisywanie pytań do wspólnej bazy pytań” niżej (od S-17 z migawką i `db push` przed scaleniem). Wynik nie ma autora, bo `private.game_questions` go nie przechowuje, a `private.stats_excluded_hosts` pomija gry konta smoke. Własne pytania hosta tym zapytaniem nie wyjdą (`proposed` jest tylko na pytaniach z propozycji). Od S-13 host może skasować zakończoną grę (`delete_game`), a z nią znikają jej pytania, także zatwierdzone propozycje, których twórca gry jeszcze nie przejrzał (decyzja 2 z `context/archive/2026-11-10-host-game-history/plan.md`): zapytanie pokazuje tylko gry, które jeszcze są.

```sql
select r.created_at::date as gra, g.text
from private.game_questions g
join public.rooms r on r.id = g.room_id
where g.proposed
  and r.host_id not in (select user_id from private.stats_excluded_hosts)
order by r.created_at desc, g.position;
```

## Dopisywanie pytań do wspólnej bazy pytań (od S-17)

Od S-17 baza ma własną kopię wspólnej bazy pytań, `private.question_base`: numer, kategorię i znacznik 18+ każdego pytania, bez treści. Ruchy prowadzącego przyjmują tylko pytanie z tej kopii, z kategorii wybranej przez hosta, a pytanie 18+ tylko z kategorii, w której host je włączył; `create_room` odmawia nazw kategorii, których kopia nie zna. Każda zmiana `src/data/questions.ts` (nowe pytanie, nowa kategoria, zmiana 18+) to więc także migracja, a baza idzie przed kodem:

1. Zmiana w `src/data/questions.ts`, a przy nowym pytaniu w tej samej zmianie jego angielski tekst w `src/data/questions-en.ts` (od S-27, 24.11.2026: dosłowne tłumaczenie o tym samym znaczeniu, zasady w nagłówku pliku; pytanie bez angielskiego tekstu dostaje wpis na `POLISH_ONLY` z powodem, a pierwszy taki wpis przychodzi razem z dopiskiem „Only in Polish” na ekranach). Pilnuje tego `tests/unit/questions-en.test.ts`. Sama zmiana angielskich tekstów nie potrzebuje migawki ani `db push`, bo baza zna tylko numer, kategorię i 18+: to zwykły PR.
2. `npm run questions:migration`: nowa migracja `*_question_base_snapshot.sql` (przez `supabase migration new`), która ustawia kopię w bazie dokładnie na stan pliku. Skrypt zapisuje tylko lokalny plik i niczego nie wysyła do bazy. Migawki nie poprawiamy ręcznie. Gdy skrypt skończy się błędem, wymienia pliki, które zostawił w `supabase/migrations/`: usuń je przed kolejnym uruchomieniem.
3. `npm test`: test zgodności migawki (`tests/unit/question-base-snapshot.test.ts`) jest czerwony, dopóki plik i najnowsza migawka się różnią, gdy migawka nie jest samym poleceniem `merge` generatora i gdy kategoria z `CATEGORIES` nie ma pytania w migawce (takiej kategorii `create_room` by odmówił). Czerwony jest też „the database's limit of candidates” w `tests/unit/draw.test.ts`, gdy cała baza (wszystkie kategorie z pytaniami 18+) przekroczy 1000 pytań: tyle kandydatów przyjmuje jeden ruch w bazie, a Worker wysyła całą pulę gry, więc host ze wszystkimi kategoriami dostałby błąd zamiast gry. Od 16.11.2026 baza ma 960 pytań; kolejna rozbudowa potrzebuje najpierw migracji, która podnosi ten limit we wszystkich losowaniach.
4. PR z plikiem pytań i migawką razem, zielone CI (`ci`, `smoke`, `db`, `e2e`).
5. `npx supabase db push` (ask, za zgodą Karola, nie z eduroam), tak jak w „Migracjach Supabase”: najpierw `--dry-run` (tylko nowa migawka), potem `db push` i `migration list`.
6. Scalenie PR.

Scalenie przed `db push` zostawia rozjazd: nowy Worker losuje już z nowego pliku, a baza zna tylko stare numery. Do `db push`:

- nowe pytania nie padają, także na start gry, bo baza je pomija;
- „Jeszcze N pytań” obiecuje więcej, niż baza doda;
- gry z nową kategorią nie da się założyć: baza odmawia (`invalid_categories`), a ekran mówi „Wybierz co najmniej jedną kategorię.”.

CI tego nie wyłapie, bo nie widzi produkcji; kolejność trzyma ta lista (także nagłówek `src/data/questions.ts` i `AGENTS.md`).

Przy usuwaniu pytań okienko jest odwrotne. Dotyczy to też usunięcia kategorii, przeniesienia pytania do innej kategorii i włączenia mu 18+. Te same objawy pojawiają się już przy właściwej kolejności, między `db push` a scaleniem: stary Worker losuje jeszcze pytania, których baza nie przyjmie, a w poczekalni pokazuje usuniętą kategorię. Dlatego scalamy zaraz po `db push`, najlepiej poza grą.

## Sekrety Workera (od room-chat, 17.11.2026)

Worker ma trzy sekrety: `SUPABASE_URL` i `SUPABASE_KEY` (wgrane raz przy pierwszym wdrożeniu, „Stan po wdrożeniu”) oraz od room-chat (S-23) `LIVE_SIGNING_KEY`, a od room-chat-gifs (S-24) dochodzi czwarty, `KLIPY_API_KEY` (niżej). Sekrety zostają przy każdym wdrożeniu z Workers Builds. Nie są zmiennymi builda: w `astro:env` są opcjonalne i czytane dopiero w działającej aplikacji.

- **Co to jest:** `LIVE_SIGNING_KEY` to prywatny klucz ECDSA P-256 (JWK z `d` jako JSON w base64url, jedna linia). Worker podpisuje nim każdą wiadomość tematu graczy kanału na żywo, emotkę i wiadomość na czacie (podpis serwera, `src/lib/live-sync/signature.ts`). Ekran dostaje ze stroną pokoju tylko klucz publiczny, który Worker wylicza z prywatnego. Bez sekretu albo ze złym sekretem trasy emotki i czatu odpowiadają 503 `service_unavailable`, strona pokoju nie daje ekranowi klucza publicznego, więc ekran nie słucha tematu graczy, a log Workera ma jedną linię `signing_key` (`missing` albo `import`) na izolat, bez treści sekretu. Wyciek klucza pozwala tylko podrabiać wiadomości kanału, i to tylko komuś z kluczem kanału pokoju; dostępu do bazy nie daje.
- **Skąd:** każdy klucz to nowy klucz z `node scripts/signing-key.mjs` (Web Crypto w Node; przed wypisaniem skrypt podpisuje próbną wiadomość jak Worker i otwiera ją jak ekran, a gdy próba nie przejdzie, nic nie wypisuje). Skrypt pisze klucz tylko na standardowe wyjście, które od razu idzie dalej potokiem albo do pliku, więc klucz nie przechodzi przez czat, terminal ani schowek i nigdy nie trafia do repo. Każde miejsce ma własny klucz: produkcja, lokalny `.dev.vars` (`node scripts/signing-key.mjs --env-line >> .dev.vars`, za zgodą właściciela) i każdy przebieg jobów `smoke` i `e2e` w CI (klucz jednorazowy, `.github/workflows/ci.yml`).
- **Wgranie (ask, za zgodą właściciela):** `node scripts/signing-key.mjs | npx wrangler secret put LIVE_SIGNING_KEY`, potem `npx wrangler secret list` (pokazuje tylko nazwy). Reguły ask `npx *wrangler*` i `node *wrangler*` w `.claude/settings.json` łapią też to polecenie z potokiem. `wrangler secret put` od razu tworzy nową wersję Workera z dotychczasowym kodem.
- **Kolejność „sekret, potem kod”:** sekret wchodzi przed scaleniem kodu, który go potrzebuje (od room-chat każdy kod z podpisem). Stary kod sekretu nie czyta, więc samo wgranie niczego w grze nie zmienia, a kod bez sekretu odpowiada 503 na każdą emotkę i wiadomość. Wdrażać poza wieczorem gry: karty otwarte przed wdrożeniem nie mają klucza publicznego i czekają na stary kształt emotki, więc do odświeżenia nie zobaczą emotek (czatu w ogóle nie mają). Po scaleniu smoke na produkcji (ask) z krokami emotek, czatu i „the room's page carries the channel's public key”. Gdy pokaże 503 na emotkach, sekret jest zły: najpierw ponowne wgranie (ask), dopiero potem `npx wrangler rollback` (ask). Cofnięcie przywraca kod bez podpisu, a sekret może zostać.
- **Wymiana klucza:** to samo polecenie z nowym kluczem (ask), potem smoke na produkcji (ask). Nowa wersja Workera podpisuje już nowym kluczem, ale karty otwarte przed wymianą mają stary klucz publiczny i do odświeżenia odrzucają każdą nową wiadomość tematu graczy: emotki i czat po cichu przestają dochodzić. Dlatego wymiana tylko poza wieczorem gry. Wymienić od razu, gdy klucz mógł wyciec (trafił do czatu, logu, repo albo na cudzy komputer).
- **Stan:** `LIVE_SIGNING_KEY` na produkcji od 17.11.2026, wgrany przed scaleniem PR #77 (`wrangler secret list`: `LIVE_SIGNING_KEY`, `SUPABASE_KEY`, `SUPABASE_URL`). Po scaleniu (`2f4cc34`) Workers Builds zielony (wersja `a0202a0c`), smoke na produkcji 142/142 z krokami emotek, czatu i klucza publicznego, odpowiedzi tras pokoju mają nagłówek `Date`.

**`KLIPY_API_KEY` (od room-chat-gifs, S-24):**

- **Co to jest:** klucz API KLIPY, wyszukiwarki gifów czatu. Przed graczami nie jest tajny: KLIPY chce wyszukiwania i obrazków prosto z przeglądarki gracza, więc strona pokoju podaje go ekranowi (`gifSearchKey`, `src/lib/rooms/gif-key.ts`). Sekretem Workera jest po to, żeby nie leżał w publicznym repo, skąd każdy mógłby zużyć limit wspólny dla całej gry (klucz testowy: 100 wyszukiwań na godzinę). Bez sekretu albo z kluczem innego kształtu (spoza `^[A-Za-z0-9_-]{8,128}$`) strona nie daje ekranowi klucza, czat działa bez przycisku gifów, a log Workera ma jedną linię `gif_key` (`missing` albo `shape`) na izolat, bez wartości.
- **Skąd:** konto KLIPY (zob. `context/changes/room-chat-gifs/change.md`), panel partnera `partner.klipy.com`, platforma „Most Likely To”. W panelu filtr treści na najostrzejszym poziomie (High: G) i reklamy wyłączone (Ads API OFF przy kluczu); to samo sprawdzić przy każdym nowym kluczu. Ten sam klucz testowy leży w lokalnym `.dev.vars` (Karol dopisał linię sam). CI ma stały udawany klucz, nie sekret (`.github/workflows/ci.yml`), bo KLIPY w CI nie jest wołany. Klucz nie przechodzi przez czat ani sesję agenta.
- **Wgranie (ask, za zgodą Karola):** Karol sam uruchamia `npx wrangler secret put KLIPY_API_KEY` i wpisuje klucz w podpowiedź wranglera, potem `npx wrangler secret list` (pokazuje tylko nazwy). `wrangler secret put` od razu tworzy nową wersję Workera z dotychczasowym kodem.
- **Kolejność „sekret, potem kod”:** sekret przed scaleniem kodu gifów (PR #80). Stary kod go nie czyta, więc samo wgranie niczego w grze nie zmienia. Smoke na produkcji (ask) ma krok „the room page carries the gif search key”, więc bez sekretu jest czerwony. Gdy pokaże brak klucza na stronie: najpierw ponowne wgranie (ask), dopiero potem `npx wrangler rollback` (ask); cofnięcie przywraca kod bez gifów i bez Content-Security-Policy, a sekret może zostać. Zaraz po smoke krótkie sprawdzenie w przeglądarce (laptop i telefon, jeden pokój): emotka, jedno wyszukiwanie i jeden gif dochodzą, a konsola Chrome nie ma błędów „Content Security Policy”, bo ani smoke, ani `curl` tej polityki nie egzekwują. Wdrażać poza wieczorem gry: karty otwarte przed wdrożeniem nie pokażą gifów do odświeżenia.
- **Wymiana na klucz produkcyjny:** nagranie ekranu (do 25 MB) z wyszukania i wysłania gifa na produkcji, wniosek w panelu KLIPY, a po zgodzie to samo polecenie z nowym kluczem (ask), potem smoke na produkcji (ask). Nic więcej nie trzeba wdrażać ani odświeżać: strona pokoju bierze klucz przy każdym wczytaniu (`getGifSearchKey` czyta sekret w chwili żądania); tylko karta otwarta przed wymianą szuka starym kluczem, dopóki gracz jej nie odświeży. Czy klucz produkcyjny jest bezpłatny, okaże się przy wniosku.
- **Stan:** `KLIPY_API_KEY` (klucz testowy) na produkcji od 18.11.2026, wgrany przed scaleniem PR #80 (`wrangler secret list`: `KLIPY_API_KEY`, `LIVE_SIGNING_KEY`, `SUPABASE_KEY`, `SUPABASE_URL`). Po scaleniu (`37225b4`) Workers Builds zielony (wersja `0b77491a`), CI na `main` zielone; 19.11.2026 smoke na produkcji 146/146 z krokami gifa, klucza wyszukiwarki i nagłówków bezpieczeństwa, a `curl -sI` strony głównej pokazuje Content-Security-Policy z `wss://` projektu Supabase i hostami KLIPY. Wniosek o klucz produkcyjny jeszcze nie złożony.

## Context

Lekcja M1L5 kończy moduł 1: gra ma działać pod publicznym adresem.

- **Platforma:** decyzja zapisana w `context/foundation/infrastructure.md` (Cloudflare Workers, 2026-09-26).
- **Stack:** opisany w `context/foundation/tech-stack.md`.

**Stan na start:**

- **GitHub:** konto `CharlesOnTheWave`, jeszcze bez repozytorium gry.
- **Supabase:** projekt `most-likely-to` we Frankfurcie, z automatycznym RLS.
- **Cloudflare:** brak konta.
- **Narzędzia:** brak `gh`, wrangler 4.131.1 jest w projekcie.
- **Repo lokalne:** bez zdalnego repozytorium, a `wrangler.jsonc` ma jeszcze nazwę `10x-astro-starter`.

**Cel:**

- gra działa pod `https://most-likely-to.<subdomena>.workers.dev`;
- logowanie hosta korzysta z produkcyjnego Supabase;
- każdy push do `main` wdraża sam Cloudflare (Workers Builds);
- GitHub Actions tylko sprawdza kod;
- smoke przechodzi na publicznym adresie.

**Zasady obowiązujące w całym planie:**

- Sekrety nigdy nie przechodzą przez czat.
- Polecenia zmieniające produkcję wymagają Twojego „tak”, bo są w regułach ask: `wrangler deploy`, `secret`, `rollback`, `versions deploy`, `delete`, `git push`.
- Hasła, zgody OAuth i instalacje w systemie klikasz Ty. Agent otwiera strony w Chrome i patrzy na zrzuty ekranu.

Właściciel kroku: **Ty** albo **agent**. Zapis „(ask)” oznacza, że Claude Code zapyta Cię o zgodę przed uruchomieniem. Strzałka „→” opisuje, co wydarzyło się naprawdę, gdy różniło się od planu.

## Etap 0. Zapis planu

- [x] **Agent:** po zatwierdzeniu zapisuje ten plan w `context/deployment/deploy-plan.md`.

## Etap 1. Wymagania wstępne: konta i narzędzia

- [x] **Ty:** konto Cloudflare na dash.cloudflare.com/sign-up (plan Free) i potwierdzenie e-maila. Agent otwiera stronę w Chrome.
- [x] **Ty:** w panelu Workers & Pages sprawdź subdomenę `workers.dev` (Your subdomain → Change), np. `charlesonthewave`.
  - Będzie częścią adresu gry, a jej późniejsza zmiana zmienia adresy.
  - Ustawienie jej teraz chroni przed pytaniem wranglera przy pierwszym wdrożeniu.
  - → Cloudflare nadał sam `karol-5bb`; zmieniona na `charlesonthewave`.
- [x] **Ty:** `! npx wrangler login` w Claude Code. Otworzy się przeglądarka, a Ty zatwierdzasz dostęp.
  - → Token OAuth ma szerokie uprawnienia do całego konta (patrz „Decyzje na później”).
- [x] **Agent:** `npx wrangler whoami`, żeby sprawdzić, że to Twoje konto.
- [x] **Agent (po Twojej zgodzie, bo to instalacja programu):** `winget install --id GitHub.cli -e --source winget`. Windows może poprosić o uprawnienia administratora.
  - → Zainstalowany `gh` 2.101.0.
- [x] **Ty, w nowym oknie PowerShell w folderze projektu:** `gh auth login --hostname github.com --git-protocol https --web`. Przepisujesz jednorazowy kod w przeglądarce.
  - Nowe okno jest potrzebne, bo świeżo zainstalowany `gh` nie jest widoczny w już otwartej sesji Claude Code.
  - → Okno z menu Start, nie karta terminala w Devinie (ta też nie widzi nowego `gh`). Na „Authenticate Git with your GitHub credentials?” odpowiedź **n**.
  - → Potrzebne było też uprawnienie `workflow`: `gh auth refresh -h github.com -s workflow`. Bez niego GitHub odrzuca push z `.github/workflows/ci.yml`.
- [x] **Agent:** `gh auth setup-git` i `gh auth status`, wywoływane pełną ścieżką `C:\Program Files\GitHub CLI\gh.exe`, dopóki sesja nie zostanie zrestartowana.
  - → Zamiast `gh auth setup-git`, które zmienia globalną konfigurację gita (także dla innych projektów na komputerze), `gh` jest pomocnikiem logowania tylko w tym repo: `credential.https://github.com.helper` w `.git/config`.
- [x] **Poza planem, przed pierwszym pushem:** mail w commitach.
  - 11 commitów miało mail służbowy, który w publicznym repo byłby widoczny dla każdego.
  - → Repo ma `user.email = 334102526+CharlesOnTheWave@users.noreply.github.com`. Historia przepisana `git filter-branch` (treść i daty bez zmian, nowe hashe). Polecenie uruchomił Karol, bo strażnik trybu auto zablokował je agentowi.
  - → Na GitHubie włączone „Keep my email addresses private” i „Block command line pushes that expose my email”.

## Etap 2. Repozytorium na GitHubie (publiczne)

- [x] **Agent:** `gh repo create CharlesOnTheWave/most-likely-to --public --source . --remote origin`, bez wypychania.
- [x] **Agent (ask):** `git push -u origin main`.
  - Workers Builds nie jest jeszcze podpięty, więc ten push niczego nie wdraża. Uruchamia się tylko CI: lint, `astro check`, build i smoke na lokalnym Supabase w runnerze.
- [x] **Agent:** `gh run list` / `gh run watch`, aż CI będzie zielone. Jeśli padnie, poprawiamy przed wdrożeniem.
  - → Zielone: `ci` 39 s, `smoke` 2 min.

## Etap 3. Supabase: przygotowanie produkcji

- [x] **Ty:** Authentication → Sign In / Providers → Email → wyłącz **Confirm email**.
  - Darmowy serwer pocztowy Supabase wysyła maile tylko do członków zespołu projektu (2 na godzinę, https://supabase.com/docs/guides/auth/auth-smtp), więc obcy host nigdy nie dostałby potwierdzenia.
  - Smoke też wymaga logowania od razu po rejestracji.
  - → Przełącznik jest w sekcji „User Signups” na stronie Sign In / Providers.
  - → 07.10.2026 (S-05): Confirm email z powrotem **włączone**, a smoke loguje się stałym kontem testowym, więc nie potrzebuje już logowania od razu po rejestracji.
- [x] **Agent:** tworzy `.dev.vars` z pustymi liniami `SUPABASE_URL=` i `SUPABASE_KEY=`. Plik jest w `.gitignore`.
- [x] **Ty:** wklejasz do `.dev.vars` dwie wartości, nie do czatu:
  - Project URL;
  - klucz **publishable** z Project Settings → API Keys. Może to być `sb_publishable_…` albo starszy `anon`. **Nigdy** `secret` ani `service_role`.
  - → Adres projektu wpisał agent (nie jest tajny), klucz `sb_publishable_…` wkleił Karol.
- [x] **Agent:** `npm run dev` w tle i `npm run smoke`, czyli pierwszy smoke na prawdziwym Supabase. To domyka zaległość z M1L3.
  - → 8/8. Astro 7 uruchamia serwer deweloperski w tle i od razu kończy polecenie; zatrzymanie: `npx astro dev stop`.

## Etap 4. Zmiany w projekcie

- [x] **Agent:** w `wrangler.jsonc` ustawia `"name": "most-likely-to"`. Od tej nazwy zależy adres gry i musi się ona zgadzać z nazwą Workera w Workers Builds.
- [x] **Agent:** dopisuje do `AGENTS.md` jedną linię: push do `main` wdraża produkcję przez Workers Builds, także wtedy, gdy CI na GitHubie nie przejdzie. Dlatego przed pushem obowiązkowo lint, `astro check` i build, a po wdrożeniu `BASE_URL=<adres> npm run smoke`.
- [x] **Agent:** uruchamia bramkę (`npm run lint`, `npx astro check`, `npm run build`) i robi commit.
  - → Commit `52a4520` (hash po przepisaniu maili).

## Etap 5. Pierwsze wdrożenie z komputera

- [x] **Agent (ask):** `npx wrangler deploy --secrets-file .dev.vars`.
  - Tworzy Workera `most-likely-to` i od razu wgrywa oba sekrety z Twojego pliku. Wartości nie przechodzą przez czat.
  - Sekrety zostają przy kolejnych wdrożeniach, także tych z Workers Builds.
  - → Przed wdrożeniem agent sprawdził, że w `dist/` nie ma `.dev.vars` ani `.env` (dodatkowo wyklucza go `dist/client/.assetsignore`).
  - → Wrangler sam utworzył KV `most-likely-to-session` dla powiązania `SESSION` (sesje Astro). Nie było tego w planie.
- [x] **Agent:** `npx wrangler secret list` (pokazuje tylko nazwy) i `npx wrangler deployments list`.
- [x] **Agent:** `BASE_URL=https://most-likely-to.charlesonthewave.workers.dev npm run smoke`, a przy błędach `npx wrangler tail most-likely-to --format pretty`.
  - → 8/8, bez błędów.
- [x] **Ty:** otwierasz adres na telefonie i sprawdzasz, czy strona główna się ładuje.

## Etap 6. Automatyczne wdrażanie z main (Workers Builds)

- [x] **Ty, w panelu, bo to zgoda OAuth:** Workers & Pages → `most-likely-to` → Settings → Builds → Connect → GitHub.
  - Aplikację Cloudflare instalujesz **tylko dla repo `most-likely-to`**, a nie dla wszystkich repozytoriów. To minimalne uprawnienia.
  - Gałąź produkcyjna `main`, build command `npm run build`, deploy command `npx wrangler deploy` (domyślne).
  - Buildy innych gałęzi włączone (`npx wrangler versions upload`). Od 08.10.2026 wyłączone (niżej).
    - → 08.10.2026: dla gałęzi panel pokazuje deploy command `npx wrangler preview` (Previews), a nie `versions upload`. Buildy gałęzi (`room-lobby`, `one-click-host-login`) padają na ostatnim kroku z błędem `binding SESSION of type kv_namespace must have a namespace_id specified [code: 10021]`. Na `main` `wrangler deploy` sam znajduje KV `most-likely-to-session`, a `wrangler preview` wymaga jego `id` w konfiguracji. Produkcji to nie dotyczy. Check z czasem 0 s to sposób zapisu Cloudflare (także przy sukcesie), a nie natychmiastowa awaria. Do decyzji Karola: wyłączyć buildy gałęzi albo dopisać `id` KV w `wrangler.jsonc`. Podgląd i tak nie ma sekretów Supabase ani swojego adresu w Redirect URLs.
    - → Decyzja 08.10.2026: buildy gałęzi **wyłączone**. Settings → Builds → zakładka „Previews Base” → „Builds for Preview branches” wyłączone; zakładka „Production” bez zmian (`main`, `npx wrangler deploy`). Powód: w module 3 (testy) czerwony check przy PR ma znaczyć „test złapał błąd”, a podgląd bez sekretów Supabase i bez adresu w Redirect URLs i tak nie działał. Na PR zostają `ci` i `smoke` z GitHub Actions. Powrót: włączyć ten przełącznik i dopisać `id` KV `SESSION` w `wrangler.jsonc`.
- [x] **Agent:** robi drobną, bezpieczną zmianę (np. link do gry w `README.md`), commit, potem `git push` (ask).
  - → Commit `800c10d`: adres produkcji w README.
- [x] **Agent:** sprawdza kolejno:
  - CI przez `gh run list`;
  - status buildu Cloudflare w commicie;
  - `npx wrangler deployments list`, gdzie nowe wdrożenie powinno pochodzić z gita;
  - smoke na publicznym adresie.
  - → Wszystko zielone: check „Workers Builds: most-likely-to” = success, CI `ci` 45 s i `smoke` 2 min, smoke na produkcji 8/8. Wdrożenie z Workers Builds ma na liście źródło „Unknown (deployment)”, nie „git”, ale wersję `4e3d91b8` 45 s po pushu.
- [x] **Opcjonalnie, Ty z agentem:** próba cofnięcia. `npx wrangler rollback` (ask) do poprzedniej wersji, sprawdzenie i powrót. Warto przećwiczyć na spokojnie przed pierwszą grą.
  - → `npx wrangler rollback <version-id> --message "…" --yes`: `4e3d91b8 → c1c7a3b4 → 4e3d91b8`, strona odpowiadała cały czas.

## Etap 7. Domknięcie lekcji

- [x] **Agent:** aktualizuje `context/deployment/deploy-plan.md` (odhaczone kroki, adres gry, co zostało), commituje i robi `git push` (ask). Ten push sam wdroży nową wersję, co jest w porządku.
- [x] **Ty:** odbierasz odznakę 1.5 w Mission Log.
  - → Wpis z adresem na Circle (10xDevs Arena) jest opcjonalny. Lekcja mówi tylko: odbierz odznakę, „a następnie pochwal się swoim osiągnięciem”. Karol go pominął.

## Sytuacje brzegowe

- **Wrangler zapyta o subdomenę albo wyświetli inne interaktywne pytanie.** Agent nie odpowie na nie z terminala. Ustawiasz subdomenę w panelu, jeśli trzeba uruchamiasz polecenie sam, i powtarzamy.
- **Build w Cloudflare pada:**
  - sprawdzić, czy nazwa Workera w panelu i `name` w `wrangler.jsonc` są identyczne;
  - sprawdzić wersję Node: Workers Builds bierze ją z `.nvmrc` (od 17.11.2026 22.23.4), a CI z `node-version: 22`, czyli najnowszej 22. Gdy paczka podniesie wymagane `engines`, CI przechodzi, a build w Cloudflare pada (`npm warn EBADENGINE … current: { node: 'v22.14.0' }` w logu builda; tak było przy `astro` 7.4.12, PR #74). Wtedy podnieść `.nvmrc` do wersji z CI;
  - `check-fonts` czerwony (od 19.11.2026, `game-restyle`): Astro nie pobrało Manrope z Fontsource, zwykle ich awaria. Ponowić build albo poczekać; **nie** usuwać kontroli, bo gra wyszłaby z czcionką zapasową. Pilna poprawka w czasie awarii Fontsource czeka albo idzie jako `npx wrangler rollback` do ostatniej dobrej wersji (zgoda Karola);
  - `check-client-questions` czerwony (od `english-version`, poprawki z przeglądu): paczka przeglądarki ma pytania bazy, czyli wyspa importuje moduł serwera; poprawka w kodzie, **nie** usuwać kontroli. Gdy mówi, że nie znalazła tekstów w `dist/server`, zmienił się zapis paczki (np. po aktualizacji Astro) i poprawić trzeba sam skrypt;
  - **nie** dodawać sekretów Supabase jako zmiennych builda. W `astro:env` są opcjonalne i czytane dopiero w działającej aplikacji.
- **Logowanie na produkcji nie działa:**
  - czy projekt Supabase nie jest uśpiony (panel pokazuje „Paused”) i czy workflow „Keep Supabase awake” w zakładce Actions na GitHubie nie jest wyłączony („Disabled”), a jego ostatni przebieg jest zielony i młodszy niż ok. 12 h (wyłączony harmonogram nie daje czerwonego przebiegu ani maila);
  - czy `SUPABASE_KEY` to klucz publishable/anon;
  - czy konto ma potwierdzony e-mail. Confirm email jest **włączone** od 07.10.2026 (S-05) i ma takie zostać; konto testowe zakłada się z „Auto Confirm User”;
  - podgląd w `npx wrangler tail`.
- **Push odrzucony z komunikatem o `workflow` scope:** `gh auth refresh -h github.com -s workflow` w zwykłym oknie PowerShell.
- **Maile do hostów (linki, potwierdzenia):** wymagają własnego SMTP (np. Resend) oraz ustawienia Site URL i Redirect URLs w Supabase na adres produkcyjny i `http://localhost:4321/**`. To nie jest częścią tego wdrożenia.
  - → 07.10.2026 (S-05): Site URL i Redirect URLs ustawione (wartości w „Stan po wdrożeniu”). Własny SMTP nadal poza planem.
- **Konta testowe:** smoke tworzy konta `smoke-…@example.com` w jedynym projekcie Supabase, który na razie służy i do rozwoju, i do produkcji. To świadomy kompromis na MVP. Konta można usuwać w Authentication → Users.
  - → Od 07.10.2026 (S-05) smoke i sonda F-01 logują się stałym kontem testowym z `.dev.vars` (`SMOKE_EMAIL`, `SMOKE_PASSWORD`) i nie zakładają kont. Stare konta `smoke-…` i `probe-…` usunięte. W nowym worktree trzeba skopiować `.dev.vars`.
- **Paczki kursu w publicznym repo:** `.claude/skills/10x-*` trafiły do publicznego repo. Nie znalazłem w nich zastrzeżeń licencyjnych, a kurs zachęca do publicznego repo.
  - → 23.10.2026 (`course-materials-purge`): pliki kursu poza gitem i w `.gitignore`, blok kursu w `CLAUDE.local.md`; historia do przepisania w fazach 2–5 planu tej zmiany.
  - → 23.10.2026 (`course-materials-purge`): historia przepisana, żaden commit na GitHubie nie zawiera już plików kursu, a `main` ma te same pliki co przed przepisaniem. Stare numery commitów tłumaczy mapa w `context/deployment/history-rewrite-2026-10-22.md`.

## Poza tym planem (decyzje na później)

- Usypianie darmowego Supabase po 7 dniach, czyli ryzyko nr 1 z `infrastructure.md`. Do rozstrzygnięcia przed pierwszym prawdziwym wieczorem gry.
  - → 21.10.2026 (keep-supabase-awake): rozstrzygnięte, opcja 2 z roadmapy (Open Question 9). Workflow „Keep Supabase awake” (`.github/workflows/keep-supabase-awake.yml`) co 6 h (`17 */6 * * *`, UTC) i na żądanie uruchamia `scripts/keep-supabase-awake.mjs`: jedno wywołanie `room_link` ze zmyślonym kodem. Przebieg jest zielony tylko przy HTTP 200 i `status: "unknown"`. Czerwony przebieg (i mail z GitHuba) znaczy, że projekt śpi, klucz przestał działać albo zmienił się `room_link`. Adres i klucz publishable to sekrety Actions repo `SUPABASE_URL` i `SUPABASE_KEY`, dodane przez właściciela w ustawieniach repo. W publicznym repo GitHub wyłącza harmonogram po 60 dniach bez aktywności: włączyć go w zakładce Actions albo `gh workflow enable keep-supabase-awake.yml` (ask). Lokalnie to samo robi `npm run keep-awake` (ask, z `.dev.vars`). Zapas: punkt „Paused” w „Sytuacjach brzegowych”.
  - → 24.10.2026 (impl-review F2): przed każdym prawdziwym wieczorem sprawdzić w zakładce Actions, że workflow „Keep Supabase awake” nie jest „Disabled”, a ostatni przebieg z harmonogramu jest zielony i młodszy niż ok. 12 h. Wyłączenie po 60 dniach bez aktywności w repo jest ciche: nie daje czerwonego przebiegu ani maila.
- Własny SMTP, projekt rundy na żywo (kanały Realtime, goście), własna domena, Cloudflare Access dla podglądów.
- Minimalne uprawnienia: `wrangler login` dał token OAuth z dostępem do całego konta. Docelowo token API ograniczony do Workers tego projektu.
- Wtyczka Cloudflare dla Claude Code (zainstalowana lokalnie, tylko w tym projekcie): po `/reload-plugins` dopisać regułę ask dla serwerów MCP, które mogą zmieniać konto.
- Konta testowe smoke w Supabase (na 26.09: 3) usuwać co jakiś czas.
  - → Nieaktualne od 07.10.2026: smoke nie zakłada już kont (S-05).
- KV na darmowym planie ma niski dzienny limit zapisów. Sprawdzić przed trzymaniem stanu gry w sesjach Astro.
- Ostrzeżenia w GitHub Actions: akcje na Node 20 (`checkout@v4`, `setup-node@v4`, `supabase/setup-cli@v1`) są uruchamiane na Node 24, a `ubuntu-latest` przechodzi na Ubuntu 26 od 19.10.2026. Podbić wersje akcji, gdy wyjdą nowe.
- Ostrzeżenie builda: `@astrojs/sitemap` potrzebuje opcji `site` w `astro.config` (adres produkcji).
- Wrangler 4.141.0 jest dostępny (projekt: 4.131.1).
- Stara ścieżka `p_question_id` w `start_game` (S-20, impl-review F3): usunięta 17.11.2026 migracją `20261116172906_security_hardening` (wyżej, „Wgrane migracje”). Parametr został tylko dla czteroargumentowej sygnatury i nic nie znaczy, więc cofnięcie do Workera sprzed S-20 nie zacznie już gry.
- Strona wciąż ma szatę startera („10x Astro Starter”); interfejs gry w kolejnych modułach.

## Pliki zmieniane

- `wrangler.jsonc`: pole `name`.
- `AGENTS.md`: linia o wdrożeniach, potem adres produkcji, sekcja Testing i uwaga o `astro dev`.
- `README.md`: adres produkcji (zmiana testowa w Etapie 6).
- `context/deployment/deploy-plan.md`: nowy plik, zaktualizowany po wdrożeniu.
- `.dev.vars`: tylko lokalnie, poza gitem.
- `.git/config` (lokalnie): `user.email` noreply i pomocnik logowania `gh`.

## Weryfikacja end-to-end

1. [x] `npm run lint`, `npx astro check` i `npm run build` przechodzą.
2. [x] Smoke lokalny na produkcyjnym Supabase kończy się „All smoke steps passed”.
3. [x] `npx wrangler deployments list` pokazuje najpierw wdrożenie z komputera, potem z Workers Builds.
4. [x] Smoke na `https://most-likely-to.charlesonthewave.workers.dev` kończy się „All smoke steps passed”.
5. [x] CI na GitHubie i build Cloudflare w commicie są zielone.
6. [x] Na telefonie działa strona główna. Rejestrację i logowanie sprawdził smoke na produkcji.
7. [ ] `npx wrangler tail` nie pokazuje błędów podczas smoke. → Nie uruchamiany; panel Workera pokazuje 0 błędów.
