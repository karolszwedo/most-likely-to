---
change_id: start-screens-ui
title: Ekrany startowe z dużym logo i żywym tłem
status: archived
created: 2026-11-28
updated: 2026-11-30
archived_at: 2026-11-30T13:51:57Z
---

## Notes

Punkt Q kolejki (`Documents\sesja-gry.md`), lżejszy cykl przez `/10x-ui`.

Karol (28.11.2026): strona główna jest dość pusta, mało się dzieje, po bokach nic nie ma. Strony główne takich gier
mają subtelną animację i dość spore logo albo tytuł (np. garticphone.com, strony logowania gier); chce, żeby u nas też
coś więcej się działo.

Odpowiedzi Karola (28.11.2026):
- zakres: wszystkie cztery ekrany startowe: `/` przed zalogowaniem (`Landing`), `/` po zalogowaniu (karta „Nowa gra”),
  `/auth/signin`, `/j/<kod>` (wejście gości);
- po bokach na laptopie: „samo ożywione tło” oraz „pokaż mi warianty” (galeria z numerami, wybór Karola).

Galeria 1 (28.11.2026; tła 1–8, logo A–G, dodatek X; makiety w scratchpadzie sesji `6ea3a882-…\scratchpad\gallery\`,
serwer `node server.mjs` na :4400 przed serwerem dev): wybór Karola:
- komputer: z lewej co jakiś czas wyskakuje karta pytania z zaznaczeniem osoby (lewa karta z wariantu 8, „podgląd
  rundy”); logo D (nazwa w kolorach graczy, duża, buja się); pytajniki z wariantu 2 wkomponowane; co jakiś czas jedna
  emotka leci od dołu, „ale nie za dużo”;
- telefon: 2 (pytajniki) + D (logo) + coś z dymków z pytaniami (wariant 7);
- dodatek X („Jak grać”) nie wybrany.

Galeria 2 (28.11.2026, `http://localhost:4400/__gallery/gallery2.html`, skrypt `round2.js` obok `variants.js`): układy
na komputerze R1 (karta z lewej, pytajniki z prawej), R2 (karta z lewej, pytajniki po obu stronach), R3 (karta na
zmianę), na telefonie P1 (jeden dymek pod treścią) i P2 (dwa na zmianę), te same tła na logowaniu, `/j/` i „Nowej
grze”. Wybór Karola (28.11.2026):
- komputer: R3 (karta pytania na zmianę, raz z lewej, raz z prawej);
- telefon: P1 (jeden dymek pod treścią);
- logo na „Nowej grze”: zostaje, tak samo duże jak na pozostałych ekranach startowych;
- mały napis z nazwą gry w pasku: usunąć wszędzie tam, gdzie stoi duże logo („trochę dziwnie, żeby były 2 obok
  siebie”).

Dalej `/10x-plan start-screens-ui` (lżejszy cykl, bez research).

Uwagi techniczne z makiet (do planu):
- CSP gry (`img-src`, `src/lib/security-headers.ts`) blokuje obrazki `data:`: wzory i znaki tylko jako SVG w DOM z
  kolorami z tokenów (`--chart-*`), bez nowego adresu w CSP;
- `/auth/signin` ma `main` z `bg-background`, które przykrywa tło; na telefonie dymki stoją w przepływie strony pod
  treścią (nie `fixed`), bo treść ekranów ma różną wysokość;
- ruch tylko pod `motion-safe:` (bez ruchu wszystko stoi, karta pokazuje zaznaczenie na stałe); dekoracje
  `aria-hidden`; teksty przykładowych pytań, imion i etykiet w obu słownikach, nigdy z bazy pytań (`npm run build`
  sprawdza `dist/client`); emotki to emoji systemu, jak w pokoju;
- karta głosu jest ozdobą: niczego nie wysyła i nie pokazuje, kto na kogo (zasada anonimowości).

Widok tej zmiany (jeden, wspólny): rama ekranu startowego, czyli logo lub tytuł i tło wokół treści, ta sama na czterech
stronach; treść stron (formularze, karty) się nie zmienia.

Kontrakt: istniejący system projektowy. Wartości w `src/styles/global.css` (`:root`, `.dark`, `@theme inline`), kolory
graczy `--chart-*`; komponenty w `src/components/ui` i `src/components/room` (`GameIntro`, `RoomCard`, `AppHeader`).
Ruch tylko pod `motion-safe:` (AGENTS.md, UI); przykładowe pytania, jeśli będą, tylko ze słowników, nigdy z bazy pytań.
