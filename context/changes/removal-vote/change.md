---
change_id: removal-vote
title: Głosowanie pokoju nad usunięciem gracza
status: impl_reviewed
created: 2026-12-02
updated: 2026-12-07
archived_at: null
---

## Notes

Punkt U kolejki (`Documents\sesja-gry.md`, dopisany 01.12.2026, kolejność T → R → U zatwierdzona 01.12.2026), słowami
Karola:

> **U. Vote kick: głosowanie nad wyrzuceniem gracza.** Gdy większość pokoju zagłosuje, gracz wylatuje, niezależnie od
> woli hosta. Źródło: ogólny pomysł graczy, bez konkretnego zdarzenia (Karol 01.12). Wymaga zmiany PRD (§Non-Goals:
> „żadnych ról moderatorów, zgłoszeń, banów”; dziś usuwa tylko prowadzący, FR-004) i pełnego cyklu (baza, serwer).
> Decyzje produktowe do zadania pojedynczo przy starcie: czy da się wyrzucić hosta (i współhosta), czyja większość
> (pokój bez wyrzucanego?), czy widać, kto chce wyrzucić, czy wyrzucany widzi głosowanie, jak długo trwa i kiedy się
> zeruje (bez timerów), co z nowym linkiem (jak przy FR-004).

Nazwa: słownik domeny (`context/domain/glossary.md`) każe mówić „usunięcie gracza” (po angielsku „remove”) i odradza
„kick” i „ban”, stąd `removal-vote`, a nie `vote-kick`.

Pełny cykl (baza, serwer, zasada anonimowości): decyzje produktowe Karola pojedynczo → PRD (§Non-Goals, FR-004, nowe FR)
i roadmapa → `/10x-research` → `/10x-plan` → `/10x-plan-review`.

## Decyzje Karola (pojedynczo)

1. (02.12.2026) **Kogo pokój może usunąć głosowaniem: gościa bez roli i współhosta, nigdy hosta** (wariant A). Host
   prowadzi grę i gra jest na jego koncie; pokój nie może go usunąć, ale host nie może też zatrzymać głosowania nad
   innymi. Odrzucone: B (tylko gość bez roli), C (każdy, także host: wymagałoby przekazania prowadzenia).
2. (02.12.2026) **Ilu graczy musi zagłosować za: ponad połowa pozostałych graczy** (wariant A; usuwany nie głosuje i
   się nie liczy). Liczą się tylko głosy „za”, kto nie głosuje, działa jak przeciw. Liczą się wszyscy gracze z listy
   „Gracze” (gra nie wie, kto jest na stronie, więc uśpiony telefon też się liczy); spóźniony czekający na wpuszczenie
   nie jest graczem. Host ma jeden głos jak każdy. Przykłady: 3 graczy → 2 z 2, 5 → 3 z 4, 8 → 4 z 7, 12 → 6 z 11.
   Odrzucone: B (ponad połowa całego pokoju), C (dwie trzecie pozostałych), bo kilka uśpionych telefonów w dużym
   pokoju mogłoby zablokować usunięcie.

3. (02.12.2026) **Usuwany widzi, że trwa głosowanie nad jego usunięciem, tak jak reszta pokoju, ale nie może w nim
   głosować ani go zatrzymać** (wariant A). Nic nie dzieje się za jego plecami: może zareagować na Discordzie („dobra,
   już nie spamuję”), a reszta może odpuścić. Kto głosował za, nie dowie się nigdy. Przyjęty minus: po nieudanym
   głosowaniu usuwany i tak wie, że ktoś chciał go usunąć; ryzyko dokuczania ponawianymi głosowaniami ma rozwiązać
   decyzja 4. Odrzucone: B (nie widzi nic, dowiaduje się dopiero z ekranu „Usunięto cię z pokoju”), bo wylatuje
   znienacka i może to odebrać jak spisek. Obie wersje dało się zrobić naprawdę, nie tylko na pokaz: każdy ekran
   pobiera z serwera własny widok pokoju (`room_lobby`, jak propozycje pytań widoczne tylko dla prowadzącego).

4. (02.12.2026) **Głosowanie trwa do drugiego następnego pytania**: wariant A (do następnego pytania) wydłużony przez
   Karola („daj, że wisi do drugiego następnego pytania”). Głosowanie otwarte przy pytaniu 5 (w trakcie głosowania w
   rundzie albo na ekranie wyniku) trwa jeszcze przez całe pytanie 6, a gdy prowadzący przejdzie do pytania 7, głosy
   „Za” przepadają; kto dalej chce, otwiera je od nowa. Ruch prowadzącego dalej to następne pytanie albo pominięcie
   pytania; koniec gry kończy głosowanie zawsze. Doprecyzowanie sesji, Karol może je poprawić: głosowanie otwarte w
   poczekalni trwa przez pierwsze pytanie i przepada przy drugim (start gry liczy się jak pierwszy ruch). Bez timerów:
   głosowanie mierzy się pytaniami, nie czasem. Wobec samego A: pokój ma więcej czasu, a prowadzący, który chciałby
   głosowanie „zbić”, musiałby przejść dalej dwa razy; za to głos „Za” sprzed pytania wciąż się liczy, a para „kto
   chce usunąć kogo” leży w bazie przez dwa pytania, nie jedno. Odrzucone: B (do końca gry z cofaniem głosu), bo stary
   głos zostaje na cały wieczór, a napis „głosowanie nad tobą” mógłby wisieć nad usuwanym godzinami.

5. (02.12.2026) **Po usunięciu głosowaniem pokój dostaje nowy link i nowy klucz kanału, tak jak przy usunięciu przez
   prowadzącego (FR-004)** (wariant A). Stary link przestaje działać, a usunięty nie czyta dalej czatu ani emotek ze
   swojej karty i nie wraca sam pod nowym nickiem. Prowadzący i współhost widzą nowy link jak dziś; że link zmienił się
   bez ich kliknięcia, mówi im krótka informacja. Przyjęty minus: kto dostał stary link, a jeszcze nie wszedł,
   potrzebuje nowego. Granica, której nie zamyka żadna wersja: gra nie rozpozna usuniętego pod innym nickiem (goście bez
   kont, PRD Non-Goals), więc host, który sam da mu nowy link, wpuści go z powrotem; głosowanie zatrzymuje niechcianego
   gracza, nie hosta, który chce go z powrotem. Odrzucone: B (link bez zmian), bo usunięty wracałby od razu.

6. (02.12.2026, z researchu, K1) **Log bramki Supabase przy głosie hosta przyjęty jako granica** (rekomendacja, Karol:
   „luz”). Gdy głosuje host, log bramki Supabase przez około dzień trzyma, że jego konto zagłosowało za usunięciem, a z
   tego, nad kim wtedy trwało głosowanie, da się odczytać cel. Widzi to tylko twórca gry, który w trakcie głosowania i tak
   może podejrzeć bazę (granica z PRD, NFR). Plan dopisuje to do wyjątku w twardej zasadzie `AGENTS.md`. Gość z kontem
   tego śladu nie zostawia: nowa trasa woła bazę bez sesji, gdy jest ciasteczko gracza. Odrzucone: osobny token hosta
   (zmiana `create_room`, ciasteczek i ścieżek hosta, przynajmniej jedna faza więcej).

7. (04.12.2026, Open Question 9.1 z PRD) **Głos „Za” można cofnąć, dopóki głosowanie trwa** (rekomendacja, Karol:
   „tak”). Po oddaniu głosu obok „Za” pojawia się „Cofnij”. Pomyłkowe „Za” może usunąć kolegę z gry, a pokój może
   zmienić zdanie, gdy usuwany przeprosi; w rundzie pomyłka nic nie kosztuje, tu kosztuje. Technicznie tanie: przez czas
   głosowania baza i tak wie, kto zagłosował „za” (research, decyzja 6), więc cofnięcie kasuje ten jeden wpis.
   Doprecyzowanie sesji, Karol może je poprawić: gdy ostatni głos „Za” zostanie cofnięty, głosowanie się kończy (nikt go
   już nie chce). Odrzucone: głos ostateczny jak w rundzie (prostszy ekran, ale pomyłki nie da się naprawić).

8. (04.12.2026, Open Question 9.2 z PRD) **W pokoju trwa najwyżej jedno głosowanie naraz** (rekomendacja, Karol:
   „Jedno”). Dopóki trwa głosowanie nad X, nikt nie otwiera drugiego; na ekranach jeden pasek „trwa głosowanie nad X”.
   Technicznie: jeden wiersz na pokój i żadnej reakcji łańcuchowej po usunięciu. Przyjęte minusy: przy dwóch
   rozrabiakach nad drugim trzeba poczekać, a złośliwy gracz może głosowaniem nad niewinnym zająć pokój na dwa pytania
   (decyzja 4); prowadzący dalej usuwa od ręki (FR-004). Odrzucone: kilka naraz, po jednym na gracza (kilka pasków i
   ponowne sprawdzanie pozostałych głosowań po każdym usunięciu: usunięty głosujący, niższy próg).

9. (04.12.2026, Open Question 9.3 z PRD) **Ekrany pokazują liczbę głosów „Za” i ile trzeba, np. „Za: 2 z 3
   potrzebnych”, wszystkim w pokoju, także usuwanemu** (rekomendacja, Karol: „tak”). Nikt nie widzi, kto głosował.
   Pokój wie, czy głosowanie ma szansę, a usuwany po przeprosinach widzi, czy ktoś cofa „Za” (decyzja 7); usuwany widzi
   to samo co reszta (decyzja 3). Technicznie: nowe pole w `room_lobby`; „ile trzeba” liczy się na nowo, gdy zmienia
   się lista graczy. Przyjęte minusy: liczba może zachęcać do dołożenia głosu, a w średnim pokoju łatwiej zgadywać
   (przy 5 graczach i „2 z 3” ten, kto nie głosował, wie, że zagłosowało dwóch z trzech pozostałych; nazwisk nie zna).
   Odrzucone: bez liczby (usunięcie spada nagle, nikt nie wie, czy głosowanie ma szansę).

10. (04.12.2026, Open Question 9.4 z PRD) **Usunięty głosowaniem widzi ten sam ekran co usunięty przez prowadzącego**
    (rekomendacja, Karol: „ten sam”): „Usunięto cię z pokoju. Jeśli to pomyłka albo host się zgodzi, możesz wrócić:
    poproś go o nowy link.” (`page.removed` w słownikach). Tekst nie mówi, kto usunął, więc pasuje do obu dróg; usuwany
    wie, co się stało, z paska głosowania nad sobą z liczbą głosów (decyzje 3 i 9), a host może go wpuścić nowym linkiem
    (decyzja 5). Technicznie zero pracy: ekran usuniętego działa już dla usunięcia, którego nikt z prowadzących nie
    kliknął (research, Summary 4). Odrzucone: osobny tekst („Pokój zagłosował za twoim usunięciem.”), bo wymaga śladu
    po usuniętym w bazie dłuższego niż głosowanie (wzór `moved`).

11. (04.12.2026, Open Question 9.5 z PRD) **Przerwa dla tej samej osoby: po głosowaniu nad X, które skończyło się bez
    usunięcia, nad X przez dwa kolejne pytania nie da się otworzyć nowego** (wariant A, rekomendacja, Karol: „a”).
    Głosowanie kończy się bez usunięcia, gdy przepada (decyzja 4) albo gdy ktoś cofa ostatni głos „Za” (decyzja 7).
    Doprecyzowanie sesji, Karol może je poprawić: przerwa liczy się jak samo głosowanie (decyzja 4): skończone przy pytaniu
    N, nad X znów można głosować od pytania N+2 (przepadło przy otwarciu pytania 7 → znów od 9; skończone w poczekalni →
    od pytania 2). Gra pamięta tylko „X chroniony do pytania N”, bez głosujących i bez otwierającego; kasuje to koniec
    gry. Limitu na otwierającego nie ma, bo wymagałby trzymania „kto otwierał” dłużej niż głosowanie (zasada
    anonimowości). Przyjęta dziura: złośliwy gracz może otwierać głosowania po kolei nad różnymi osobami i tak zajmować
    pokój (decyzja 8); zabezpieczeniem jest usunięcie przez prowadzącego (FR-004). Odrzucone: B (raz na grę nad tą samą
    osobą: gdy X naprawdę zacznie rozrabiać później, pokój nie zagłosuje drugi raz), C (nic poza decyzją 4: dokuczanie
    może trwać cały wieczór).

Open Question 9 z PRD rozstrzygnięte w całości (04.12.2026, decyzje 7–11). Wygląd (gdzie gracz otwiera głosowanie,
pasek „trwa głosowanie nad X” z „Za” i „Cofnij”, co widzi usuwany) Karol wybiera na zrzutach w planie.

12. (04.12.2026, wywiad planu, K2) **Workers Logs: wyłączony zapis wejść (`observability.logs.invocation_logs: false`
    w `wrangler.jsonc`)** (rekomendacja, Karol ją wybrał). Cloudflare trzyma przez 7 dni każde wejście na stronę gry z
    adresem IP i modelem telefonu. Baza nie zapisuje czasu wejścia, ale numeruje graczy w kolejności wejścia
    (`players.seat`), a log ma pierwsze wejście każdego telefonu na stronę pokoju, więc da się dopasować IP do nicku.
    Z linii trasy głosowania twórca gry odczytałby po grze „Ania głosowała za usunięciem Bartka” (research zakładał
    błędnie, że do tego trzeba wiedzy spoza gry). Zostają linie, które gra pisze sama (`logEvent`, bez IP i bez celu),
    błędy (Astro pisze je przez `console.error`) i podgląd na żywo `wrangler tail`; znika rekord każdego wejścia (np.
    zwykłe 404 i czasy odpowiedzi). Po wdrożeniu Karol sprawdza w panelu jedną linię gry: gdyby Cloudflare doklejał do
    niej IP, wyłączamy przechowywanie logów w ogóle (przyjęte w tej samej decyzji). Odrzucone: przyjąć jako granicę
    (twórca gry przez tydzień po grze odtwarza, kto chciał usunąć kogo, wbrew NFR) i od razu wyłączyć wszystkie logi
    (błąd z wieczoru z ekipą nie zostawia śladu do obejrzenia).

13. (04.12.2026, wywiad planu) **Pokój widzi, jak skończyło się głosowanie: krótka informacja w obu przypadkach**
    (rekomendacja, Karol ją wybrał). Gdy pasek głosowania znika, otwarte ekrany mówią jednym zdaniem „Bartka nie ma już
    w pokoju” albo „Głosowanie nad Bartkiem się skończyło, Bartek zostaje”; Bartek przy „zostaje” widzi to samo (słowa i
    wygląd na galerii). Informację składa sama karta z poprzedniego i nowego stanu pokoju, jak dziś informację o zmianie
    roli, bez śladu w bazie; stoi do następnego ruchu prowadzącego, który zmienia widok. Przyjęty minus: po
    przeładowaniu i u spóźnionego jej nie ma. Odrzucone: tylko przy usunięciu (przy przepadnięciu pasek znika bez słowa)
    i nic (na odsłonie nie ma listy „Gracze”, więc nikt nie wie, co się stało).

14. (07.12.2026, galeria Fazy 3) **Głosowanie otwierają na ekranie tylko goście bez roli; host i współhost mają
    „Usuń”** (rekomendacja, Karol ją wybrał). Wiersz prowadzącego zostaje jak w S-09 (współhost i „Usuń”), bez wejścia
    „usunąć?”; w trwającym głosowaniu prowadzący daje „Za” albo „Cofnij” na pasku jak każdy. Baza dalej przyjmuje
    otwarcie od hosta (`vote_to_remove`), tylko ekran go nie oferuje, więc przypadek pokoju dwuosobowego (otwarcie
    usuwa od razu) na ekranie nie występuje. Odrzucone: oba wejścia w wierszu prowadzącego (trzy przyciski w jednym
    wierszu, a „Usuń” robi to samo szybciej).

15. (07.12.2026, przegląd implementacji F2) **W składzie, w którym otworzyć mógł tylko jeden gracz, wszyscy wiedzą,
    kto otworzył głosowanie; gra tego nie ukrywa** (wariant A, rekomendacja, Karol: „Przyjmij A”). Otwarcie jest
    głosem „Za”, a otwiera na ekranie tylko gość bez roli (decyzja 14). Gdy poza celem w pokoju został jeden gość bez
    roli, pasek „Za: 1 z m” wskazuje go wszystkim, także celowi. Tak jest zawsze w pokoju trzyosobowym (host, Ania,
    Bartek), ale też np. przy hoście, współhoście, Ani i Bartku. To wyjątek od „kto głosował za, nie dowie się nigdy”
    (decyzja 3) większy niż łatwiejsze zgadywanie z decyzji 9. Przyjęty, bo w tak małym pokoju prowadzący i tak usuwa
    jednym „Usuń”, a głosowanie ma sens w większym gronie. Odrzucone: B (gra nie pokazuje wejścia, gdy otwierający
    byłby pewny), bo w pokoju trzyosobowym nikt nie mógłby otworzyć głosowania, a to nowa reguła w bazie, na ekranach
    i w testach.

**Wybór Karola z galerii Fazy 3 (07.12.2026)** (galeria:
`C:\Users\karol\AppData\Local\Temp\claude\s\156618338855\scratchpad\removal-gallery\gallery.html`, skrypt `build.mjs`
obok; tymczasowe warianty w `src/components/removal-gallery/` i oznaczone części `src/pages/dev/room-window.astro`):

- 1 → **A2**: sama ikona przy nicku (słowa tylko dla czytnika ekranu); tam, gdzie listy nie ma, „Głosowanie nad
  usunięciem gracza…” rozwija kartę z graczami.
- 2 → **B1**: samo pytanie w miejscu przycisku z „Anuluj”, jak „Usuń” z S-09.
- 3 → **nowy wariant Karola, kółka**: pasek „głosowanie za usunięciem Kuby” z kółkami, jedno kółko to jeden potrzebny
  głos, każdy głos „Za” stawia ptaszek, z liczbą w rodzaju „2/3”. Kółka bez nicków i bez stałego miejsca gracza:
  ptaszki zapełniają się od lewej (twarda zasada anonimowości). Kształt paska (karta jak C1 czy jedna linia jak C2) do
  wyboru na zrzutach z kółkami. **Wybrany K1 (07.12.2026, rekomendacja)**: karta jak C1, pod tytułem kółka we własnej
  linii i „2/3”, z prawej niebieskie „Za” albo „Cofnij”; kółka wyglądają jak wybór w kafelkach głosowania (pusty
  pierścień, ptaszek na jasnoniebieskim kółku), pełne „Za: 2 z 3 potrzebnych” zostaje dla czytnika ekranu; przy wielu
  kółkach łamią się na kolejne linie (galeria kółek:
  `C:\Users\karol\AppData\Local\Temp\claude\s\522762757928\scratchpad\removal-circles\gallery.html`). Odrzucone: K2
  (jedna linia), bo przy 6 i więcej kółkach i tak się łamie, a mała pigułka „Za” ginie obok kółek.
- 4 → **D1**: „Trwa głosowanie nad twoim usunięciem”, bez przycisku.
- 5 → **E2**: cichy kafelek na jedną linię w miejscu paska.
- 6 → **F3**: wejścia zawsze zwyczajne; dotknięcie przy graczu na przerwie albo w trakcie innego głosowania daje
  odmowę pod wierszem.
- 7 → angielski ok.

Decyzje planu zebrane (04.12.2026): pełny plan w `plan.md`, skrót w `plan-brief.md`.

Wszystkie decyzje produktowe z punktu U zebrane (02.12.2026). Dalej: PRD (§Non-Goals, FR-004, nowe FR) i roadmapa za
zgodą Karola → `/10x-research removal-vote` → `/10x-plan` → `/10x-plan-review`. „Czy widać, kto chce usunąć”
rozstrzyga twarda zasada anonimowości (niżej): nie widać, najwyżej liczbę głosów.

## Uwagi

Uwaga do decyzji „czy widać, kto chce wyrzucić”: twarda zasada w `AGENTS.md` zabrania zapisywać, logować i zwracać parę
„głosujący → gracz, na którego głosuje” w jakiejkolwiek formie. Głos za usunięciem jest właśnie taką parą, więc bez
zmiany tej zasady głosowanie jest anonimowe (widać najwyżej liczbę głosów), a jego stan żyje tak jak stan rundy.
