# Ekrany startowe z dużym logo i żywym tłem — Plan Brief

> Full plan: `context/changes/start-screens-ui/plan.md`

## What & Why

Strona główna jest pusta po bokach i nic się na niej nie dzieje (Karol, 28.11.2026). Strony startowe takich gier mają duże
logo i subtelny ruch. Cztery ekrany startowe dostają jedną wspólną ramę wybraną w galeriach 1 i 2: duże logo „Most
Likely To” w kolorach graczy i żywe tło wokół niezmienionej treści.

## Starting Point

Ramę dostają `/` przed zalogowaniem (`Landing`), `/` po zalogowaniu (karta „Nowa gra”), `/auth/signin` i `/j/<kod>` przy
pierwszej wizycie. Dziś to wąska kolumna 512 px na pustym tle, z małym napisem „Most Likely To” w pasku. Ruch w grze to
tylko CSS (bąbelki emotek, odsłona), a teksty ekranów są w dwóch słownikach.

## Desired End State

Nad treścią każdego z czterech ekranów buja się duże logo. Na laptopie po bokach unoszą się pytajniki, od 1280 px na
zmianę z lewej i z prawej wyskakuje karta pytania z zaznaczoną osobą, a co kilka sekund jedna emotka leci od dołu. Na
telefonie są słabe pytajniki i jeden zmieniający się dymek z pytaniem pod treścią. Pasek tych ekranów nie ma małego
napisu. Przy wyłączonym ruchu wszystko stoi.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Logo | D: nazwa w kolorach graczy, buja się | Wybór z galerii 1 | Karol |
| Układ na laptopie | R3: karta na zmianę z lewej i z prawej, pytajniki po obu stronach | Wybór z galerii 2 | Karol |
| Telefon | P1: pytajniki i jeden dymek pod treścią | Wybór z galerii 2 | Karol |
| Logo na „Nowej grze” | Zostaje, ta sama wielkość co na innych ekranach | Odpowiedź na galerię 2; rozmiar Karol wybiera z dwóch na zrzutach | Karol |
| Mały napis w pasku | Znika tam, gdzie stoi logo | „Trochę dziwnie, żeby były 2 obok siebie” | Karol |
| Rama na `/j/` | Tylko przy pierwszej wizycie | Ekran czekania nie pokazuje nic z gry (join-page-ui, test e2e) | Plan |
| Technika ruchu | Sam CSS, stały cykl, bez JS i wyspy | Strony przeładowują się przy zmianie języka; telefon nie dostaje nowego JS | Plan |
| Karta pytania | Od 1280 px | Przy 1024–1279 px nie mieści się obok kolumny | Plan |
| Teksty tła | Słownik `start`, całe zdania, nigdy z bazy | Kontrola `dist/client` i zasada „pytania tylko na serwerze” | Plan |
| Podgląd | Nowy `/dev/start-window` | Brak podglądu całego okna `/` i logowania, a `?lang=xx` działa tylko pod `/dev/` | Plan |

## Scope

**In scope:**

- logo na czterech ekranach;
- pasek bez napisu przy logo;
- mniejszy tytuł pod logo;
- tło (pytajniki, karta, emotki) i dymek telefonu;
- słownik `start` PL/EN;
- `/dev/start-window` i uzupełnione podglądy;
- test e2e z próbnym alarmem;
- reguła w `AGENTS.md`.

**Out of scope:**

- rama na ekranie czekania, po „Odrzuć” i przy komunikatach linku;
- inne strony (`/gry`, `/r/`);
- dodatek „Jak grać”;
- pytania z bazy w tle;
- link w logo;
- karta podglądu linku, ikona i manifest;
- testy zrzutów.

## Architecture / Approach

W `src/components/room/` powstają trzy komponenty Astro: `GameLogo`, `StartBackdrop` (stała warstwa za treścią,
`aria-hidden`, bez kliknięć) i `StartBubble` (dymek telefonu w przepływie strony). Obok nich moduł danych
`start-backdrop.ts` z pozycjami, kolorami i opóźnieniami jako całymi klasami Tailwinda. Keyframes to `--animate-*` w
`@theme` (`global.css`). Cykl bez JS działa tak: kilka egzemplarzy kart i dymków ma tę samą animację z różnym
`delay-*`. Każdy ruch jest pod `motion-safe:`, a stan stojący pod `motion-reduce:`. `AppHeader` dostaje prop `logo`,
który chowa nazwę gry. Warunek pierwszej wizyty na `/j/` przenosi się do `link-page.ts` jako `firstVisit(view)`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Logo i pasek | Logo na 4 ekranach, pasek bez napisu, `/dev/start-window`, Karol wybiera rozmiar logo | Logo szersze niż kolumna na laptopie albo za szerokie na telefon |
| 2. Żywe tło | Pytajniki, karta R3, emotki, dymek P1, teksty PL/EN | Karta lub emotki wchodzą na kolumnę przy węższym laptopie; za szybkie tempo |
| 3. Testy, reguła i zrzuty | e2e (ruch, ukrycie, pasek), reguła w `AGENTS.md`, zrzuty PL/EN, PR | `document.getAnimations()` łapie animację spoza ramy (np. spinner) |

**Prerequisites:** działający serwer dev; makiety z galerii 2 w scratchpadzie poprzedniej sesji (tylko do porównania).
**Estimated effort:** około 2 sesji w 3 fazach, z dwoma przystankami na zrzuty Karola.

## Open Risks & Assumptions

- Stały cykl kart i dymków (zamiast losowania z makiety) może po dłuższej chwili wyglądać powtarzalnie. Poprawka to
  więcej egzemplarzy albo dłuższy okres.
- Zakładam, że warstwa `fixed -z-10` stoi nad tłem `body`, bo tło `body` przechodzi na kanwę. Sprawdzi to pierwszy
  zrzut.
- Host zalogowany na cudzym `/j/` przy pierwszej wizycie nie ma w pasku linku do `/`. To przyjęty, rzadki przypadek.

## Success Criteria (Summary)

- Karol akceptuje na zrzutach cztery ekrany w obu językach na laptopie i telefonie.
- Przy wyłączonym ruchu nic się nie rusza, tło nie przeszkadza formularzom ani czytnikowi, a test e2e to potwierdza.
- Bramka i CI (`ci`, `smoke`, `db`, `e2e`) są zielone.
