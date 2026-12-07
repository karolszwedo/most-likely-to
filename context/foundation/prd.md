---
project: "Most Likely To"
version: 1
status: draft
created: 2026-09-20
context_type: greenfield
product_type: web-app
target_scale:
  users: medium
  qps: low
  data_volume: small
timeline_budget:
  mvp_weeks: 8
  hard_deadline: null
  after_hours_only: true
---

# Most Likely To — PRD

## Vision & Problem Statement

Ekipa znajomych umawia się na godzinę na Discordzie, żeby zagrać w „Kto z nas najprawdopodobniej…". Jedyne narzędzie, jakie host widział, to Google Forms: ankietę trzeba zbudować ręcznie, za każdym razem od zera, a pytania dopisywać samemu; zajmuje to godziny. Ciężar spada na jedną osobę, a gdy ona nie ma czasu, gra się nie odbywa. Dotychczasowa forma: kumpel wysyła link do ankiety, każdy wypełnia ją w swoim czasie, po tygodniu ekipa zbiera się i czyta odpowiedzi. Ankieta asynchroniczna nie pasuje do wspólnego grania na żywo z odsłoną i rozmową.

Hipoteza hosta (niezweryfikowana wobec istniejących aplikacji, patrz Open Questions): to, czego brakuje, to wspólna runda na żywo (każdy z telefonem, rozmowa na Discordzie, wypełnianie w czasie rzeczywistym, rozmowa od razu, jak kalambury przy stole), pula pytań z kategoriami i własnymi pytaniami ekipy, która zostaje między wieczorami, oraz dobór pytań uczący się z rozgrywki. Produkt nie zakłada więcej niż około stu użytkowników; zanim do tego dojdzie, host chce na nowo przemyśleć sens i skalę gry, świadomie poza v1.

## User & Persona

**Host** (główna persona) — osoba organizująca wieczór dla swojej ekipy znajomych; dowolna ekipa, nie tylko ekipa autora. Kontekst: 3+ osób na Discordzie, telefony w rękach, około godziny. Moment: „zagrajmy w coś" — host chce w minutę mieć gotową grę, bez budowania ankiety.

### Secondary persona

**Gość** — uczestnik bez konta; wchodzi linkiem, wpisuje nick, głosuje, proponuje pytania.

## Success Criteria

### Primary

- Host zakłada grę (logowanie → kategorie → link) w mniej niż 5 minut.
- Ekipa rozgrywa co najmniej 10 pytań w jednym wieczorze bez awarii i bez sięgania po Google Forms.

### Secondary

- Goście sami dodali własne pytania w trakcie wieczoru.
- Po 3 wieczorach pytania są zauważalnie lepsze (ekipa to czuje).
- Ktoś spoza ekipy autora zagrał i dał feedback, że to fajne.

### Guardrails

- Runda przeżywa odświeżenie strony i wypadnięcie gracza; gracz wraca na swój nick, gra idzie dalej.
- Gość dołącza w mniej niż 30 sekund bez instrukcji.
- O gościu nie zostaje nic poza nickiem i głosami; zatwierdzona propozycja pytania zostaje na liście pytań gry, ale bez autora (FR-021); host może skasować historię.
- Działa na telefonie w przeglądarce, bez instalacji.

## User Stories

Główna ścieżka MVP (v1, zablokowana w sesji kształtowania):

1. Host otwiera stronę, loguje się jednym kliknięciem.
2. Host klika „nowa gra", wybiera kategorie pytań.
3. Host dostaje link do pokoju, wkleja go na Discordzie.
4. Host widzi, jak goście dołączają; klika „start".
5. Gość otwiera link na telefonie, wpisuje nick, jest w pokoju.
6. Na ekranach pojawia się pytanie.
7. Każdy wskazuje osobę z listy nicków (albo pomija).
8. Po zebraniu głosów albo gdy prowadzący przewinie: odsłona (kto ile głosów).
9. Następne pytanie. Po ostatnim: koniec wieczoru (bez punktacji).

Zakres v1: logowanie hosta, pokój, runda, kategorie, opcjonalny przegląd listy pytań przed startem, propozycje gości z zatwierdzaniem, dobór uczący się z rozgrywki, współhost, minimalna lista własnych gier z kasowaniem. Do v2: panel weryfikacji dla twórcy gry. Pełna historia wieczorów w panelu hosta przeszła z v2 do v1 jako dodatek (FR-030, decyzja hosta 2026-11-20), a wersja angielska gry wyszła z Non-Goals jako dodatek v1 (FR-031, decyzja hosta 2026-11-21). Nick przypięty w przeglądarce wszedł do v1 jako dodatek (FR-024, decyzja hosta 2026-10-25), wybór koloru przez gracza też (FR-025, decyzja hosta 2026-10-31), a widoczna liczba pytań gry z przystankiem po ostatnim pytaniu także (FR-026, decyzja hosta 2026-11-07), podobnie ikona gry na ekranie głównym telefonu (FR-027, decyzja hosta 2026-11-16) i drobny czat w pokoju z krótkimi wiadomościami i gifami (FR-028, decyzja hosta 2026-11-17), a także głosowanie pokoju nad usunięciem gracza (FR-032, decyzja hosta 2026-12-02). Koszt czasu: 8 tygodni pracy po godzinach, zaakceptowany 2026-09-19 (szacunek roboczy, do rewizji po pierwszym kamieniu milowym: pokój + runda działają z 3 osobami).

### US-01: Ekipa rozgrywa pierwszą rundę

- **Given** zalogowany host stworzył pokój z wybranymi kategoriami i co najmniej 2 gości dołączyło nickiem
- **When** host klika „start"
- **Then** wszyscy widzą to samo pytanie; gdy wszyscy zagłosują (albo host przewinie), wszyscy widzą odsłonę z liczbą głosów na osobę, bez informacji kto na kogo

#### Acceptance Criteria

- Pytanie pochodzi tylko z wybranych kategorii (pytania 18+ tylko z tych, w których host je dołączył) i nie powtórzyło się w tej sesji
- Gość, który odświeży stronę w trakcie rundy, wraca na swój nick, widzi bieżące pytanie i swój oddany głos
- Przy 3 graczach odsłona następuje natychmiast po trzecim głosie; nie ma timera
- W trakcie rundy widać, kto już zagłosował, ale nigdy na kogo

## Functional Requirements

### Dostęp i role

- FR-001: Host can sign in with one click via an external provider, without registration or password; host identity is tied to the e-mail, so the same host can sign in through an alternative method (another provider or e-mail) when one is unavailable. Priority: must-have
  > Socratic: Counter-argument considered: "provider outage on game night or a host without an account at that provider locks the host out of their own pool." Resolution: amended; identity keyed by e-mail, at least one alternative sign-in path (second provider or e-mail).
- FR-002: Guest can join a room via its link by entering a nick, without an account; the room rejects a duplicate nick. Priority: must-have
  > Socratic: Counter-argument considered: "two guests with the same nick mix up votes; a leaked link lets a stranger in mid-game." Resolution: duplicate nick rejected (rare in practice — people pick individual nicks before the game); late joiners go through host admission (FR-020).
- FR-003: Host can grant and revoke the co-host role to a guest in the room. Priority: must-have
  > Socratic: Counter-argument considered: "co-host approving guest proposals puts someone else's decisions into the host's permanent pool." Resolution (after pool model): kept — approvals land only in this game's list, nothing permanent; the shared base is gated separately by the game creator (FR-021). Co-host: run rounds, approve proposals, admit latecomers, remove players.
- FR-004: Host or co-host can remove a player from the room; after removal the room gets a new link and the old one stops working. Priority: must-have
  > Socratic: Counter-argument considered: "removed player returns via the same link under a new nick; removal mid-round leaves dangling votes." Resolution: amended — new room link after removal (host hands it to newcomers). Votes on/by a removed player mid-round: rule not decided → Open Questions (resolved 2026-10-31 in S-09, Open Question 3).
  > Uzupełnienie 2026-12-02 (removal-vote, decyzje hosta): gracza może też usunąć sam pokój, głosowaniem (FR-032): gościa bez roli i współhosta, nigdy hosta, a prowadzący nie może takiego głosowania zatrzymać. Usunięcie głosowaniem działa jak usunięcie przez prowadzącego: pokój dostaje nowy link, stary przestaje działać, a głosy w trwającej rundzie liczą się według Open Question 3.
- FR-020: Latecomer can request to join a started game with a chosen nick; the request is visible to host and co-host on every screen, including mid-vote; once admitted, the latecomer sees the current round and votes from the next one. Priority: must-have
  > Socratic: Counter-argument considered: "21:30, the host is mid-round looking at the question, not at notifications; a latecomer spends five minutes on Discord asking to be let in." Resolution: amended — knock visible to both leaders everywhere; entry from the next round.

### Pokój i rozgrywka

- FR-005: Host can create a room, choose question categories for the game (and, for each chosen category, whether to include its 18+ questions), and get a shareable room link. Priority: must-have
  > Socratic: Counter-argument considered: "host picks two thin categories and the game ends after six questions; no count shown at selection." Resolution: kept as written; the question base will grow over a long time, showing counts is not needed.
  > Amendment 2026-09-27 (F-02 planning, game creator's decision): every question carries an 18+ flag, and the host decides per chosen category whether its 18+ questions are included.
- FR-006: Host or co-host can start the game, skip the current round, and end the game; a skipped question discards its votes without points and does not count toward question quality; ending the game requires a confirmation. Priority: must-have
  > Socratic: Counter-arguments considered: "skipping after some have voted wastes their votes and pollutes question data"; "an accidental 'end game' kills the evening." Resolution: both accepted — amended as above.
- FR-007: All players in the room see the current question at the same time. Priority: must-have
  > Socratic: Counter-argument considered: "a player on a slow connection sees the question seconds later and has less time to vote." Resolution: kept; there is no round timer (see FR-009), so delivery latency does not disadvantage anyone.
- FR-008: Player can vote for exactly one person from the nick list (including themselves) or abstain. Priority: must-have
  > Socratic: Counter-arguments considered: "self-vote skews results"; "abstain button pollutes data / is redundant without a timer." Resolution: self-vote explicitly allowed (it is part of the fun); abstain kept as an explicit choice.
- FR-009: Players see who has already voted (never for whom — votes are anonymous); reveal happens when everyone has voted or whenever host or co-host advances the round (players who did not vote simply do not vote), and shows how many votes each person received. Priority: must-have
  > Socratic: Counter-arguments considered: "counts without 'who voted for whom' cut the best part of the conversation"; "host advancing early causes arguments." Resolution: votes stay anonymous by rule (no 'who voted for whom', ever); host has full control and may advance at any time.
- FR-011: Player who refreshes the page or reconnects returns to their nick and the current round state, including a vote already cast; reclaiming a nick requires verification that it is the same person. Priority: must-have
  > Socratic: Counter-arguments considered: "someone else takes my nick while I am disconnected"; "reconnect without restoring the vote lets a player vote twice." Resolution: both accepted — amended as above; verification mechanism is a downstream choice.

_FR-010 (punktacja) usunięte w sesji kształtowania: w tej grze nie ma punktów; zabawą jest odsłona i rozmowa, nie ranking._

### Pula pytań

Model puli: wspólna baza pytań z kategoriami, kuratorowana przez twórcę gry; z niej losowana jest lista pytań na daną grę. Lista należy do tej jednej gry — host nie ma trwałej puli własnej w panelu.

- FR-012: Host can optionally review the drawn question list before starting the game (remove questions, draw more from the base, edit wording, add own questions); the default path is "start now" without reviewing; the list belongs to this game only, and its questions not removed are the game's questions, so removing, drawing or adding one changes the number every player sees (FR-026). Priority: must-have
  > Socratic: Counter-argument considered: "Friday 20:00, six people waiting on Discord while the host spends 10 minutes polishing 15 questions — the 'game in under 5 minutes' criterion dies." Resolution: amended — review is optional, default is start now; a bad question mid-game is skipped (FR-006).
- FR-013: Any player (guest, co-host or host) can propose questions from the room, in the lobby and during the game, up to 3 per player per game; rejected proposals count toward the limit. Priority: must-have
  > Socratic: Counter-argument considered: "one guest floods the queue with 12 proposals mid-round and the host clicks approve/reject instead of playing." Resolution: amended — per-guest limit per evening; exact number → Open Questions (resolved 2026-11-04 in S-10: 3 per player per game, rejected ones included, Open Question 4).
- FR-014: Host or co-host can approve or reject proposed questions; approved ones enter this game's question list and play in the next round, ahead of the rest of the list, in order of approval. A proposal can be approved from the start of the game and rejected at any time. Priority: must-have
  > Socratic: Counter-argument considered: "an approved proposal lands behind 20 base questions and never gets played in a 12-round evening." Resolution: kept as written; where the approved question lands in the order is a downstream detail (resolved 2026-11-04 in S-10: it takes the next round, also after the questions have run out).
- FR-015: Game draws questions from the shared base in the selected categories only (18+ questions only from categories where the host included them), without repeats within a game and without questions played on the host's recent evenings. A game has 15 questions unless the host reviewed its list (then the list's questions, FR-012); each approved proposal adds one, and a skipped question uses one up. Priority: must-have
  > Socratic: Counter-argument considered: "60 questions in 3 categories, the same crew plays four Fridays in a row and after excluding recent evenings nothing is left to draw." Resolution: kept; host's view: the base is small at first and that is fine, it grows over time. Behaviour when fresh questions run out is not decided → Open Questions (non-blocking).
  > Amendment 2026-11-07 (S-19, host's decision): a game no longer draws silently from the selected categories until they run out (after its list, or from the first question when nobody reviewed one); it has a number of questions that every player sees and stops after the last one, where a leader ends the game or adds more (FR-026).
  > Amendment 2026-11-15 (S-20, host's decision): the host's recent evenings are all of the host's games, with no limit. A question counts as played when it had any round in another game of the host (a skipped one and one ended without a reveal included) or stood on another game's question list as a question from the base (a removed or reworded entry included, also in a game closed in the lobby). Such questions are not left out but drawn last: first the questions the host has not met, then those met the longest ago; when there are fewer fresh ones than the game needs, the fresh ones come first and the rest are those met the longest ago. A game the host deletes (FR-019) stops counting. This resolves Open Question 5.
- FR-016: App records per-question play data that feeds the quality score, across all hosts' games: vote distribution (how concentrated), skips, post-round reactions, and removals from a game list by a host before start. Priority: must-have
  > Socratic: Counter-argument considered: "with no timer and the crew talking on Discord, 'time to vote' is noise (someone went for a beer), and four measures are four times the work of one." Resolution: amended — time to vote dropped from v1; only what the quality score uses is recorded.
- FR-017: Question selection prefers questions with a higher quality score computed from play data of all crews; a question with too few plays to be judged is drawn as neutral (or slightly favoured) until it has enough plays; a question that keeps being skipped, removed, or voted nonsensically stops being drawn and is set aside for the game creator to rework (feeds FR-021). Priority: must-have
  > Socratic: Counter-argument considered: "a new question gets three thumbs down because it landed on someone who took offence, the algorithm buries it forever, old 'good' questions play on repeat and new ones never get a chance." Resolution: amended — new questions get a chance before being judged; the play-count threshold is a downstream tuning detail.
- FR-018: Player can react to the question (thumb up / down) with a single tap on the reveal screen; the reaction is optional and never blocks the host from advancing. Priority: must-have
  > Socratic: Counter-argument considered: "after the reveal everyone laughs on Discord, nobody looks at the phone, the host taps 'next'; after ten evenings reactions cover 4% of rounds and the quality score has nothing to stand on." Resolution: amended — one tap on the reveal screen, non-blocking; host accepts that reactions will be sparse and the score also rests on skips and vote spread (FR-016).
- FR-019: Host can see a minimal list of their past games (date, number of questions, who played) and delete any of them; deletion removes everything tied to nicks (players, votes, results), while anonymous per-question aggregates stay in the shared base. Priority: must-have
  > Socratic: Counter-argument considered: "with no evening history in v1 it is unclear what 'delete an evening' even means; and if per-question play data already fed the shared quality score, either 'delete' rolls quality back or the button lies." Resolution: amended — a minimal game list enters v1 (full history stays v2); delete removes all person-linked data and says openly that anonymous question aggregates remain.
  >
  > Uzupełnienie 2026-11-10 (S-13, decyzje twórcy gry): skasować można tylko grę zakończoną; otwartą host najpierw kończy („Zakończ grę” albo „Nowa gra”). Pytania dopisane w grze (zatwierdzone propozycje i własne pytania hosta) znikają razem z nią, także te, których twórca gry jeszcze nie przejrzał (FR-021). Wiersz listy to data startu gry (gra bez startu: data założenia pokoju z dopiskiem, że nie wystartowała), liczba pytań, które padły (z pominiętymi, czyli ostatnie „Pytanie N”), i nicki graczy; najnowsze na górze, gry bez startu też są na liście. Pod pytaniem „Na pewno usunąć tę grę?” stoi zdanie: „Znikną nicki, wyniki i pytania tej gry. Zostaną tylko anonimowe liczniki pytań (ile razy padły, pominięcia, kciuki), bez nicków i bez tej gry.”
  >
  > Amendment 2026-11-20 (host's decision): the full history left v2; each game on the list opens its history (FR-030).
- FR-021: Game creator can review, after a game, the new questions it produced (approved guest proposals and the host's own additions or edits) and add each to the shared base under a category, or reject it. Priority: nice-to-have
  > Socratic: Counter-argument considered: "in v1 there is one creator, and a review panel is another screen inside an 8-week budget when a list to review outside the app would do." Resolution: downgraded to nice-to-have — in v1 the app sets new questions aside for review and the creator adds them to the base the same way the starting base is built (outside the UI); the in-app panel is v2.

### Dodatki

- FR-022: Players can see an end-of-evening summary with highlights such as "most voted tonight" and "nobody voted for X tonight"; no points and no ranking across evenings. Priority: nice-to-have
- FR-023: Player can send an emoji or gif reaction visible to the room during the evening; voice and text conversation stays on Discord. Priority: nice-to-have
- FR-024: The same browser suggests the nick its player used last time when they join a room or create a game; the player can change it before joining. Priority: nice-to-have
- FR-025: Each player picks their colour from the game's palette in the room; while the room has at most 20 players no two share a colour, a player who has not picked gets the first free one, and the same browser offers the colour its player picked last time. Priority: nice-to-have
- FR-026: Every player sees how many questions the game has: the number in the lobby, which changes at once when the host changes the list, and "question N of T" at every question. After the game's last question no next one opens by itself: the host or co-host ends the game or adds up to 5 more questions (only as many unplayed ones as are left in the selected categories), and the next question opens at once; the game never ends by itself. Priority: nice-to-have
- FR-027: Anyone can add the game to the phone's home screen from the browser's menu: it gets the game's icon and name and opens without the browser's bar. Adding it is optional: the game keeps working in the browser without it, with no app-store app and no offline mode. The preview card of the room's link shows the game's picture. Priority: nice-to-have
- FR-028: Every player in the room (host, co-host and guest) can write short messages to the room's chat and send gifs picked from a gif search; the whole room sees them live with the sender's nick, in the lobby, during the game (voting included) and at the end of the evening. Nobody can send a message under another player's nick, and a removed player stops seeing and sending them. Messages and gifs are not kept anywhere, neither in the database nor in logs, so a player who reloads the page or joins later sees only what is sent after that. The gif search always filters out adult content and the gif provider never gets the player's nick or the room. Only one chat for the whole room, no private messages; voice and longer talk stay on Discord. The gif part of FR-023 lands here. Priority: nice-to-have
- FR-029: Every screen of the game (the host's sign-in and game list, the room link's page and the room in every state) shares one dark look picked by the host on screenshots: a graphite background, one accent colour for the main actions, pill-shaped buttons, players on lists as separate tiles, and text readable on a phone and a laptop. The game stays dark, with no light mode and no theme switch; the players' colours stay as they are. Only the look changes: no screen gains or loses a function. Priority: nice-to-have
- FR-030: Host can open any game on their list and see its history: the evening summary as on the end screen (FR-022), then the game's questions in the order they were played, each with its reveal result as the room saw it (how many votes each nick got), a skipped question and one cut short without a reveal marked as such. Only the host sees it, never a co-host or a guest. It shows only what the room already saw at the reveals, never who voted for whom, and adds nothing to what the database keeps: the history lasts until the host deletes the game (FR-019). No ranking and no totals across games. Priority: nice-to-have
  > Uzupełnienie 2026-11-20 (S-26, decyzje hosta): historia gry to osobna strona tej gry, a nie rozwinięcie jej wiersza na liście. Przy odsłonie, w której przepadły głosy na gracza usuniętego z pokoju (FR-004; jego wiersza w historii nie ma, tak jak w wynikach i podsumowaniu), stoi krótki dopisek „Część głosów przepadła razem z usuniętym graczem.”, bez liczby utraconych głosów i bez nicku usuniętego. Plakietka mówi, skąd jest pytanie: „Twoje” przy własnym pytaniu hosta i przy pytaniu z bazy, które host przeredagował, „propozycja gościa” przy zatwierdzonej propozycji, nigdy z jej autorem; pytanie z bazy w jej brzmieniu jest bez plakietki. Gra, która nie wystartowała, nie ma wejścia w historię, bo nie ma w niej czego pokazać.
- FR-031: Every player chooses their own screen language, Polish or English, with a switch in the top right corner of every screen, at any moment, also in the room during a round; the choice is remembered. Without a choice a screen opens in the browser's language: Polish when the browser lists Polish before English, English when English comes first or neither is listed, Polish without a language header. The game itself has no language: every game draws from the whole question base. English questions are translations of the same base questions, under the same ids, so a question played in one language counts as played in the other (FR-015); a base question with no English wording is shown in Polish on an English screen, marked as Polish only (no base question lacks one today; the mark comes with the first that does). Questions written by the host and guests' proposals stay as their author wrote them. The link's preview card on Discord is in the language of the screen it was copied from. Each page declares its language, so a screen reader reads it with the right pronunciation. No other languages. Priority: nice-to-have
  > Uzupełnienie 2026-11-24 (S-27, decyzje hosta): gra nie ma języka. To zastępuje wybór języka gry przez hosta przy „Nowa gra” z 2026-11-21, który nie trafił na produkcję. Każdy gracz ma swój język ekranu i zmienia go tylko przełącznikiem. Angielskie pytanie to dosłowne tłumaczenie polskiego, w razie potrzeby z krótkim wyjaśnieniem w samym pytaniu (np. „climb Rysy, Poland’s highest peak, in flip-flops”), nigdy adaptacja z innym znaczeniem, bo w jednej rundzie gracze czytają to samo pytanie w dwóch językach. Pytanie, które i tak nie działa po angielsku, gra w każdej grze; osoba z ekranem po angielsku widzi je po polsku, całe zdanie w jego języku, z dopiskiem „Only in Polish”, a host może je pominąć jak każde pytanie. Dziś każde z 960 pytań bazy ma angielski tekst, więc dopisku jeszcze nie ma: przyjdzie razem z pierwszym takim pytaniem (decyzja hosta 2026-11-24). W pytaniach wpisanych przez graczy początek zdania jest w języku osoby, która czyta, bo gra nie zna języka autora. Link skopiowany z ekranu po angielsku ma kartę po angielsku, a z ekranu po polsku po polsku; sama strona linku otwiera się w języku gościa.
- FR-032: The room itself can remove a player by vote, whatever the host thinks. A guest with no role can open a vote to remove another player who is not the host (a guest with no role or a co-host), and opening it is their vote for it; the host and the co-hosts get no such entry on screen, as they remove a player at once (FR-004), and vote in a running vote like everyone (the database still takes an opening from any player; decision of the host 2026-12-07); every player except the one to be removed has one vote, the host and the co-hosts included. A player can take their vote back while the vote runs, and taking back the last one ends the vote. At most one vote runs in a room at a time. The player is removed once more than half of the other players have voted for it: everyone on the players' list except the one to be removed counts, a phone left asleep too, a latecomer still waiting does not; there is only a vote for, so a player who does not vote counts as against (3 players: 2 of 2; 5: 3 of 4; 8: 4 of 7; 12: 6 of 11). Every screen in the room, the one of the player to be removed included, shows how many have voted for it and how many are needed (e.g. 2 of 3). The player to be removed sees the vote like everyone else but cannot vote in it, and no leader can stop it. Nobody ever sees who voted for it, not even who has voted already; only a voter's own screen knows that it voted, so it can take the vote back. There is no timer: a vote opened at a question (during its voting or at its reveal) lasts through the next question and lapses when a leader moves on to the one after it (next question or skip); a vote opened in the lobby lapses at the second question; the end of the game ends it. A vote that ends without a removal (it lapsed, or its last vote was taken back) gives that player a pause: no new vote over them opens for two questions (a vote ended at question N, from question N+2; one ended in the lobby, from question 2). A removal by vote works as FR-004: the room gets a new link, the old one stops working, the removed player stops seeing the room's chat and sees the same screen as a player a leader removed, and the host and co-hosts are told that the link has changed. Priority: nice-to-have
  > Uzupełnienie 2026-12-02 (removal-vote, decyzje hosta 1–5, `context/changes/removal-vote/change.md`): pomysł graczy z 2026-12-01, bez konkretnego zdarzenia. To usunięcie z jednego pokoju, nie ban: gra nie rozpozna usuniętego pod innym nickiem (goście nie mają kont), więc host, który sam da mu nowy link, wpuści go z powrotem; głosowanie zatrzymuje niechcianego gracza, a nie hosta, który chce go z powrotem. Usuwany widzi głosowanie, żeby nic nie działo się za jego plecami: może zareagować na Discordzie, a reszta może odpuścić; po nieudanym głosowaniu wie, że ktoś chciał go usunąć, ale nigdy, kto. Szczegóły ekranu i reguły (Open Question 9) rozstrzygają research i plan, pojedynczo z hostem.
  > Uzupełnienie 2026-12-04 (removal-vote, decyzje hosta 7–13, `context/changes/removal-vote/change.md`; rozstrzyga Open Question 9): głos „Za” można cofnąć („Cofnij”), dopóki głosowanie trwa, a cofnięcie ostatniego kończy głosowanie, bo pomyłkowe „Za” może usunąć kolegę z gry (7). W pokoju trwa najwyżej jedno głosowanie naraz; złośliwy gracz może głosowaniem nad niewinnym zająć pokój na dwa pytania, a prowadzący dalej usuwa od ręki (8). Ekrany wszystkich, także usuwanego, pokazują liczbę głosów „Za” i ile trzeba, np. „Za: 2 z 3 potrzebnych”, nigdy kto; „ile trzeba” liczy się na nowo, gdy zmienia się lista graczy (9). Usunięty głosowaniem widzi ten sam ekran co usunięty przez prowadzącego, bo tekst nie mówi, kto usunął (10). Głosowanie, które skończyło się bez usunięcia (przepadło albo cofnięto ostatni „Za”), daje tej osobie przerwę: skończone przy pytaniu N, nad nią znów można głosować od pytania N+2 (przepadło przy otwarciu pytania 7, znów od 9; skończone w poczekalni, od pytania 2); gra pamięta tylko „X chroniony do pytania N”, bez głosujących i bez otwierającego, a koniec gry to kasuje; limitu na otwierającego nie ma, bo wymagałby pamiętania, kto otwierał, dłużej niż głosowanie (11). Zapis wejść na stronę gry w logach Cloudflare jest wyłączony, bo z adresu IP i kolejności wejść twórca gry dopasowałby po grze głosującego do nicku; zostają linie, które gra pisze sama, i błędy (12). Gdy pasek głosowania znika, otwarte ekrany mówią jednym zdaniem, jak się skończyło („Bartka nie ma już w pokoju” albo „Głosowanie nad Bartkiem się skończyło, Bartek zostaje”); składa je sama karta, bez śladu w bazie, więc po przeładowaniu i u spóźnionego tej informacji nie ma (13). Przyjęta dziura: złośliwy gracz może otwierać głosowania po kolei nad różnymi osobami; zabezpieczeniem jest usunięcie przez prowadzącego (FR-004).

## Non-Functional Requirements

- Oddany głos jest potwierdzony na ekranie gracza natychmiast; odsłona pojawia się u każdego gracza w pokoju w ciągu 2 s od ostatniego głosu albo przewinięcia przez prowadzącego.
- Gra działa w przeglądarce telefonu i komputera, w dwóch ostatnich głównych wersjach popularnych przeglądarek, bez instalowania czegokolwiek; ikona na ekranie głównym telefonu (FR-027) jest dobrowolna.
- Pokój z 20 graczami głosującymi równocześnie zachowuje się tak samo jak pokój z 3 graczami (pokój mieści do 50 graczy razem z hostem; 20 to poziom, na którym to sprawdzamy).
- Gracz, który odświeży stronę albo straci połączenie, jest z powrotem w bieżącej rundzie na swoim nicku w mniej niż 10 s, bez pomocy hosta.
- O gościu nie zostaje nic poza nickiem i głosami. Zatwierdzona propozycja pytania zostaje na liście pytań gry, ale bez autora, do przeglądu twórcy gry (FR-021), chyba że host wcześniej skasuje grę (FR-019, S-13); para autor–tekst znika przy decyzji prowadzącego, najpóźniej przy zamknięciu pokoju albo po 12 h w porzuconej poczekalni. „Kto na kogo głosował" nigdy nie jest pokazywane ani możliwe do odzyskania, także przez hosta i twórcę gry. Gwarancja dotyczy stanu po rundzie, logów i każdej roli w grze; świadomie przyjęte (decyzje 2026-10-13 i 2026-10-14): twórca gry, który w trakcie rundy podgląda bazę (przy rundzie przerwanej bez odsłony najwyżej ok. 13 h od startu gry, zanim zadanie sprzątające ją zamknie) albo przed rundą włącza szersze logowanie lub zmienia kod, technicznie mógłby zobaczyć głos; odsłona liczb razem z jawną listą „kto już zagłosował” ujawnia głos, gdy zagłosowała jedna osoba albo wszyscy wskazali tę samą; własny głos gracza zostaje w pamięci jego karty przeglądarki (`sessionStorage`), żeby po odświeżeniu nadal widział, na kogo zagłosował (decyzja 2026-11-03, S-04): od głosu do odsłony, pominięcia albo następnej rundy, a gdy ekran pokoju w tej karcie już się nie otworzy (gracz usunięty albo przeniesiony na inne urządzenie, gra zamknięta), najdłużej do zamknięcia karty; nie trafia na serwer, więc nie znają go serwer, host ani twórca gry. Historia gry w panelu hosta (FR-030, decyzja hosta 2026-11-20) pokazuje te same liczby co odsłony, więc głos z odsłony, na której wszyscy wskazali tę samą osobę, widać w niej dalej, aż host skasuje grę; listy „kto już zagłosował” historia nie ma.
- Głosowanie nad usunięciem gracza (FR-032, decyzja hosta 2026-12-02) jest anonimowe tak jak głos w rundzie: nikt, także host i twórca gry, nie widzi ani nie odzyska, kto głosował za usunięciem, a ekrany nie pokazują nawet, kto już zagłosował (przy głosowaniu z samym „za” to by było to samo), tylko liczbę głosów „Za” i ile trzeba (decyzja hosta 2026-12-04). To, co gra musi wiedzieć, żeby nikt nie zagłosował dwa razy, żyje tylko do końca głosowania (usunięcie, przepadnięcie, cofnięcie ostatniego „Za”, koniec gry) albo do usunięcia samego głosującego i nie trafia do logów; przez czas głosowania tylko ekran samego głosującego dostaje wiadomość, że dał „Za”, żeby mógł je cofnąć. Przerwa po nieudanym głosowaniu pamięta tylko osobę, nad którą głosowano, nigdy głosujących ani otwierającego. Świadomie przyjęte, jak przy głosie w rundzie: twórca gry, który w trakcie głosowania podgląda bazę albo włącza szersze logowanie lub zmienia kod, technicznie mógłby zobaczyć, kto głosował za; gdy głosuje host, log bramki Supabase przez około dzień trzyma, że jego konto zagłosowało, a z tego, nad kim wtedy trwało głosowanie, twórca gry odczyta cel (decyzja hosta 2026-12-02); gdy za usunięciem zagłosowali wszyscy pozostali (np. 2 z 2 przy 3 graczach), wiadomo, że głosował każdy. Głosowanie otwiera na ekranie tylko gość bez roli, a otwarcie jest jego głosem „Za”, więc gdy poza usuwanym w pokoju jest jeden taki gość (np. host, Ania i Bartek), wszyscy wiedzą, kto otworzył (decyzja hosta 2026-12-07). Zapis wejść na stronę gry w logach Cloudflare jest wyłączony, żeby z adresu IP i kolejności wejść nie dało się po grze dopasować głosującego do nicku (decyzja hosta 2026-12-04).
- Czat (FR-028, decyzja hosta 2026-11-17) nie jest anonimowy: każda wiadomość i każdy gif idą do pokoju z nickiem nadawcy, a ekrany graczy sprawdzają, że nadał je ten gracz. Jego treść nie zostaje nigdzie: ani w bazie, ani w logach gry, a dostawca gifów nie dostaje nicku ani pokoju. Świadomie przyjęte, jak przy głosach: twórca gry, który włączy szersze logowanie albo zmieni kod, technicznie mógłby zobaczyć treść; gracz, który napisze na czacie, na kogo zagłosował, ujawnia swój głos sam, a gra tego nie zapisuje ani nie łączy z jego głosem.
- O hoście aplikacja przechowuje wyłącznie adres e-mail z logowania (tożsamość), bez innych danych osobowych.

Świadomie odrzucone przy zbieraniu: automatyczne kasowanie gier po 30 dniach (host kasuje sam, FR-019); zobowiązanie do braku przerw serwisowych w weekendowe wieczory.

## Business Logic

Aplikacja prowadzi rundę na żywo: pokazuje wszystkim to samo pytanie w tej samej chwili, zbiera od każdego jeden anonimowy głos i odsłania wynik w momencie, gdy zagłosuje ostatnia osoba (albo prowadzący przewinie), tak żeby rozmowa o wyniku działa się od razu na Discordzie, a nie tydzień później po zebraniu ankiet.

**Wejście i wyjście.** Wejściem są lista nicków w pokoju i głosy graczy (jeden głos na osobę z listy albo wstrzymanie się; głos na siebie dozwolony). Wyjściem jest odsłona „ile głosów na kogo" (nigdy „kto na kogo") i przejście do następnego pytania. Ekipa spotyka się z tą regułą w każdej rundzie, od „start" do „koniec wieczoru"; w trakcie widać, kto już zagłosował, żeby wiadomo było, na kogo się czeka. Dotychczasowa forma (link do ankiety, każdy wypełnia w swoim czasie, spotkanie po tygodniu) jest tym, co ta reguła zastępuje.

**Reguła pomocnicza: dobór pytań uczący się z rozgrywek.** Kolejne pytanie pochodzi z kategorii wybranych przez hosta i nie powtarza się w tej grze, a pytania znane hostowi z jego innych gier padają dopiero po tych, których jeszcze nie zna, najpierw znane najdawniej (S-20). Częściej padają pytania, które dobrze zagrały u wszystkich ekip (mało pominięć, kciuki w górę, głosy skupione na jednej osobie), rzadziej te, które grały słabo. Nowe pytanie dostaje szansę, zanim zostanie ocenione. Pytanie, które jest stale pomijane, usuwane z list przez hostów albo głosowane „bez sensu", przestaje się pojawiać i trafia do twórcy gry na warsztat. Gra ulepsza się więc dzięki rozgrywkom innych ludzi, nie tylko własnej ekipy. Wagi sygnałów, progi „za mało zagrań" i „wycofać" są do ustalenia po pierwszych wieczorach (Open Questions).

## Access Control

- **Twórca gry** (operator) — buduje i kuratoruje wspólną bazę pytań z kategoriami, z której losują wszyscy hości; po każdym wieczorze weryfikuje nowe pytania (zatwierdzone propozycje gości i własne pytania hosta) i dołącza je do bazy albo odrzuca. Jedna osoba w MVP (autor).
- **Host** — loguje się bez rejestracji i hasła; do wyboru kilka sposobów logowania jednym kliknięciem, zależnie od preferencji osoby (konkretna lista dostawców to decyzja późniejsza, poza PRD). Host jest właścicielem swoich gier: wybiera kategorie, przegląda i poprawia listę pytań na dany wieczór przed startem, ma listę swoich gier z historią każdej (FR-019, FR-030) i prawo skasowania swoich danych. Nie ma trwałej puli własnej — pytania dopisane przez hosta żyją w tej grze, a potem trafiają do weryfikacji twórcy.
- **Współhost** — gość, któremu host w pokoju nadaje uprawnienia prowadzenia: start gry, odsłona wyniku, następne pytanie, pominięcie rundy i zakończenie gry (z tym samym potwierdzeniem co u hosta), zatwierdzanie propozycji (trafiają tylko do listy tej gry, więc nic trwałego nie psuje), wpuszczanie spóźnionych, usunięcie gracza z pokoju. Nie ma dostępu do panelu hosta ani do listy pytań gry. Cel: wieczór nie umiera, gdy host wyjdzie.
  > Uzupełnienie 2026-10-27 (S-07, decyzje twórcy gry): współhostów może być wielu; współhostem może zostać każdy gość w pokoju, także wpuszczony spóźniony, nigdy host; rolę nadaje i odbiera tylko host; współhost kończy grę jak host; link dla graczy widzi tylko host (zmienione w S-09, niżej).
  >
  > Uzupełnienie 2026-10-31 (S-09, decyzje twórcy gry): link dla graczy widzą host i współhost, w poczekalni i w trakcie gry, bo po usunięciu gracza pokój dostaje nowy link, a współhost pod nieobecność hosta musi go wkleić na Discorda; host usuwa każdego gościa, także współhosta, współhost tylko gości bez roli, a hosta ani siebie nie usuwa nikt.
- **Gość** — wchodzi linkiem do pokoju, wpisuje nick, bez konta. Może głosować, pomijać, proponować pytania. Tożsamość żyje w tej sesji.
- **Niezalogowany na trasie hosta** (panel, tworzenie pokoju) → przekierowanie do logowania. Link do pokoju działa bez logowania.
- Dodatek v1 (FR-024, decyzja hosta 2026-10-25): nick „przypięty" w przeglądarce, żeby ten sam telefon proponował ten sam nick następnym razem.
- Dodatek v1 (FR-025, decyzja hosta 2026-10-31): każdy gracz, host też, sam wybiera swój kolor z palety gry w poczekalni i w trakcie gry; do 20 graczy kolory się nie powtarzają, kto nie wybierze, dostaje pierwszy wolny, a ten sam telefon proponuje kolor wybrany ostatnio.
- Dodatek v1 (FR-026, decyzja hosta 2026-11-07): liczbę pytań gry widzi każdy gracz, także gość bez roli, ale zawsze samą liczbę, nigdy listę pytań gry; „Jeszcze 5 pytań” po ostatnim pytaniu to ruch prowadzącego, czyli hosta albo współhosta, jak „Następne pytanie”.
- Dodatek v1 (FR-028, decyzja hosta 2026-11-17): na czacie pokoju pisze i wysyła gify każdy gracz, także gość bez roli; spóźniony, który czeka na wpuszczenie, i usunięty gracz czatu nie widzą. Czat nie ma moderacji: na niechcianego gracza prowadzący ma usunięcie z pokoju, a pokój głosowanie nad usunięciem (FR-032).
- Dodatek v1 (FR-030, decyzja hosta 2026-11-20): historię gry widzi tylko host w swoim panelu; współhost i goście nie mają kont ani panelu, więc jej nie widzą.
- Dodatek v1 (FR-032, decyzja hosta 2026-12-02): w głosowaniu nad usunięciem gracza głosuje każdy gracz, także host, współhost i gość bez roli, po jednym głosie, a otwiera je na ekranie tylko gość bez roli, bo prowadzący usuwa od ręki „Usuń” (decyzja hosta 2026-12-07; baza przyjmuje otwarcie od każdego gracza); usunąć można gościa bez roli i współhosta, nigdy hosta; usuwany nie głosuje, a prowadzący nie może głosowania zatrzymać.

| możliwość                                                               | twórca gry | host | współhost | gość |
| ----------------------------------------------------------------------- | ---------- | ---- | --------- | ---- |
| tworzenie pokoju, wybór kategorii                                       | –          | ✓    | –         | –    |
| przegląd i edycja listy pytań gry przed startem                         | –          | ✓    | –         | –    |
| start gry, odsłona, następne pytanie, pominięcie rundy, zakończenie gry | –          | ✓    | ✓         | –    |
| link dla graczy w poczekalni i w trakcie gry                            | –          | ✓    | ✓         | –    |
| głosowanie, pomijanie, propozycja pytania                               | –          | ✓    | ✓         | ✓    |
| czat pokoju: krótkie wiadomości i gify                                  | –          | ✓    | ✓         | ✓    |
| zatwierdzanie propozycji (do listy tej gry)                             | –          | ✓    | ✓         | –    |
| wpuszczanie spóźnionych, usunięcie gracza z pokoju                      | –          | ✓    | ✓         | –    |
| głosowanie nad usunięciem gracza (nigdy hosta)                          | –          | ✓    | ✓         | ✓    |
| nadanie / odebranie roli współhosta                                     | –          | ✓    | –         | –    |
| panel hosta: lista własnych gier, historia każdej, kasowanie            | –          | ✓    | –         | –    |
| wspólna baza pytań i kategorie; weryfikacja nowych pytań po grze        | ✓          | –    | –         | –    |

## Non-Goals

Funkcjonalne:

- **Żadnej odsłony ani zapisu „kto na kogo głosował", w jakiejkolwiek formie** — trwała zasada gry, nie „na później"; aplikacja nie ma zbierać, że gość X głosował na gościa Y, ani razu, ani 200 razy.
- **Bez punktów i rankingu między wieczorami** — zabawą jest odsłona i rozmowa; jednorazowe „podsumowanie wieczoru" (FR-022) to dodatek, nie tabela wyników.
- **Bez kont gości w v1** — gość wchodzi linkiem i wpisuje nick; nick pamiętany w przeglądarce to dodatek v1 (FR-024), a nie konto. Konto gościa nie jest zakazane na przyszłość: jeśli ktoś chce je mieć, nie będziemy tego zabraniać, ale najpierw trzeba ustalić, po co gość w ogóle chce mieć konto (Open Questions).
- **Bez innych mini-gier** — jedna gra; inne tryby najwyżej później, jeśli ekipa i inni hości polubią koncept.
- **Bez generowania pytań przez AI w v1** — nie wykluczone na przyszłość; wcześniej host chce zrobić research, jakie pytania działają najlepiej (Open Questions).
- **Bez wielu kuratorów bazy i narzędzi moderacji** — jedna osoba (twórca gry) weryfikuje pytania; żadnych ról moderatorów, zgłoszeń, banów. Dotyczy też czatu (FR-028): bez filtrów słów i zgłoszeń wiadomości; na niechcianego gracza prowadzący ma usunięcie z pokoju (FR-004), a sam pokój głosowanie nad usunięciem (FR-032, decyzja hosta 2026-12-02). To głosowanie nie jest ani rolą moderatora, ani banem: usuwa z jednego pokoju, a gra nie rozpozna usuniętego pod innym nickiem.
- **Bez czatu głosowego w aplikacji** — rozmowa jest na Discordzie. Drobny czat tekstowy w pokoju z krótkimi wiadomościami i gifami (FR-028, decyzja hosta 2026-11-17; wcześniej „bez czatu tekstowego”) to dodatek, nie zastępstwo Discorda: jeden czat na pokój, bez prywatnych wiadomości i bez historii po grze.
- **Bez innych języków niż polski i angielski** — wersja angielska weszła do v1 jako dodatek (FR-031, decyzja hosta 2026-11-21; wcześniej „bez wersji angielskiej w v1”, decyzja hosta 2026-09-26): każdy gracz wybiera język swoich ekranów, polski albo angielski, a pytania po angielsku to tłumaczenie bazy (decyzja hosta 2026-11-24: gra nie ma języka); inne języki i tłumaczenie pytań wpisanych przez graczy pozostają poza zakresem.

Niefunkcjonalne:

- **Bez aplikacji mobilnej ze sklepu i bez trybu offline** — tylko przeglądarka, tylko z siecią. Ikona gry na ekranie głównym telefonu (FR-027, decyzja hosta 2026-11-16) otwiera tę samą stronę z sieci, więc tej zasady nie zmienia.
- **Bez założeń o skali powyżej około stu użytkowników** — przed wyjściem poza tę skalę host chce przemyśleć sens gry od nowa.

## Open Questions

1. **Czy istniejące aplikacje „most likely to" już rozwiązują problem przygotowania?** — Owner: host. Sprawdzić 2–3 gotowe aplikacje przed budową; jeśli któraś daje pulę własną, rundę na żywo dla ekipy zdalnej i uczenie się z rozgrywki, hipoteza wglądu wymaga zmiany. Block: nie, ale wpływa na Vision.
2. **Kto w ostatnich miesiącach realnie organizował te wieczory i jak często udało się zagrać?** — Owner: host. Kalibruje, jak często panel hosta będzie używany. Block: nie.
3. **Co z głosami oddanymi na gracza (i przez gracza) wyrzuconego w środku rundy?** (FR-004) — Owner: host. Propozycja do rozważenia: głosy przepadają, odsłona liczy się bez niego. Rozstrzygnięte 2026-10-31 (S-09, decyzja 1): głosy na usuniętego przepadają, więc odsłona liczy się bez niego; głos oddany przez niego zostaje policzony, bo gra nie wie, na kogo był; jeśli jeszcze nie głosował, runda przestaje na niego czekać i odsłania się sama, gdy zagłosuje reszta (`context/changes/remove-player-new-link/research.md`, „Decyzje do planu”). Block: nie.
4. **Ile propozycji pytań może wysłać jeden gość w jednej grze?** (FR-013) — Owner: host. Liczba do ustalenia; propozycja z rozmowy: około 3. Rozstrzygnięte 2026-11-04 (S-10, decyzja 4): 3 propozycje na gracza w jednej grze, także dla hosta i współhosta; odrzucone też się liczą. Block: nie.
5. **Co losuje gra, gdy w wybranych kategoriach skończą się pytania, których ta ekipa jeszcze nie grała?** (FR-015) — Owner: host. Host uważa, że mała baza na start to nie problem (baza rośnie), ale zachowanie w tym przypadku nie jest opisane. Rozstrzygnięte 2026-11-15 (S-20, decyzje hosta): liczy się historia hosta, nie ekipy, czyli wszystkie jego gry, a zagrane to każda runda (także pominięta i przerwana bez odsłony) i każdy wpis listy pytań gry z pytaniem z bazy (także usunięty i przeredagowany); gra nie wyklucza takich pytań, tylko bierze je po tych, których host nie zna, najpierw znane najdawniej; gdy świeżych jest mniej, niż gra potrzebuje, idą najpierw świeże, a reszta z najdawniej znanych; skasowana gra przestaje się liczyć (`context/archive/2026-11-15-no-recent-repeats/research.md`, „Open Questions”). Block: nie.
6. **Co znaczy „za mało zagrań, by oceniać" w FR-017 (próg liczby zagrań) i z jakich sygnałów FR-016 liczy się wynik jakości?** — Owner: host. Kierunek: pominięcia, reakcje, skupienie głosów; wagi i próg do ustalenia po pierwszych wieczorach. Block: nie (szczegół reguły, nie sama reguła).
7. **Jakie pytania „most likely to" działają najlepiej?** — Owner: host. Research poza aplikacją: artykuły, badania, istniejące gry; wynik zasili bazę startową i ewentualnie przyszłe generowanie pytań (poza v1). Block: nie.
8. **Po co gość miałby chcieć konta?** — Owner: host. Konto gościa dopuszczalne po v1, jeśli ktoś go chce, ale dopiero gdy wiadomo, co ma dawać (np. stały nick, własne propozycje między wieczorami). Do rozstrzygnięcia przed jakąkolwiek pracą nad kontami gości. Block: nie.
9. **Szczegóły głosowania nad usunięciem gracza** (FR-032) — Owner: host. Czy gracz może cofnąć swój głos „za”; czy w pokoju może trwać kilka głosowań naraz (nad różnymi graczami); czy ekrany pokazują liczbę głosów („2 z 3”); co mówi ekran gracza usuniętego głosowaniem; co z kimś, kto otwiera głosowanie przy każdym pytaniu tylko po to, żeby komuś dokuczyć (dziś prowadzący może go usunąć). Rozstrzygnięte 2026-12-04 (removal-vote, decyzje hosta 7–11, `context/changes/removal-vote/change.md`): głos „Za” można cofnąć, dopóki głosowanie trwa, a cofnięcie ostatniego kończy głosowanie; naraz trwa najwyżej jedno głosowanie; ekrany wszystkich, także usuwanego, pokazują liczbę „Za” i ile trzeba („Za: 2 z 3 potrzebnych”), nigdy kto; usunięty głosowaniem widzi ten sam ekran co usunięty przez prowadzącego; po głosowaniu bez usunięcia nad tą samą osobą przez dwa kolejne pytania nie da się otworzyć nowego (przerwa), a na kogoś, kto otwiera głosowania po kolei nad różnymi osobami, zostaje usunięcie przez prowadzącego (FR-004). Block: nie.
