-- The creator's view of a round (#1): what the database owner can read and the publishable key cannot. Catalog, grants,
-- publication and the rows a round leaves behind, read as postgres on the throwaway database of the CI job db. Runs
-- after the Vitest db suite on the same database, so other rooms exist: every count here is scoped to this file's rooms
-- and rounds. Oracle: decision D1 of context/archive/2026-10-13-first-live-round/research.md (the urn that disappears:
-- in-progress state only in unlogged private tables with no grants, outside the publication, deleted at the reveal and
-- whenever a round ends otherwise), plan-review F1 of that change (an hourly pg_cron sweep closes games started more
-- than 12 hours ago) and decisions D3 and D4 of context/archive/2026-10-15-full-game-evening/research.md (a skipped
-- round stays as a row with no urn and no count; ending the game drops the urn).
--
-- The round's objects (private.rounds, round_results, ballot_boxes, round_voters, rooms.started_at, start_game,
-- cast_vote, private.close_stale_games, the cron schema) came with S-02; the evening's (next_round, skip_round,
-- end_game, cast_vote with p_round) with phase 2 of S-03; reveal_round with p_round comes with
-- *_round_number_required.sql (deferred-review-fixes); public.join_requests, request_join, join_request_state,
-- admit_latecomer and reject_latecomer with *_latecomer_admission.sql (S-08,
-- context/archive/2026-10-22-latecomer-admission, plan Faza 1 #3: a request to join a game in play, reached only
-- through those functions, outside the publication, and gone from its room once the room closes);
-- private.game_questions, open_question_list, draw_list_question, remove_list_question, edit_list_question and
-- add_own_question with *_question_list_review.sql (S-06, context/archive/2026-10-24-question-list-review, plan Faza 1
-- #3: the game's question list, reached only through those functions, outside the publication, and kept with its room
-- once the room closes); private.question_stats, private.round_reactions, private.stats_excluded_hosts, react_round,
-- private.fold_reactions and private.counts_for_stats with *_question_play_data.sql (S-11,
-- context/archive/2026-10-26-question-reactions-play-data, plan Faza 1 #4: the thumbs on a reveal and the per-question
-- counters, reached only through the round functions and outside the publication); players.cohost,
-- private.leader_refusal, set_cohost and the leader's moves with p_player_token, granted to anon too, with
-- *_co_host_role.sql (S-07, context/changes/co-host-role, plan Faza 1 #3: a co-host is a guest who leads the game with
-- its player token, and only set_cohost gives the role, never to the host's own row); players.color,
-- private.free_color, set_player_color and the ways in (create_room, join_room, admit_latecomer) giving the first free
-- colour with *_player_color_choice.sql (S-18, context/archive/2026-10-31-player-color-choice, plan Faza 1 #3: a
-- player's colour is a column only the definer functions write, 0-19 with no default, and set_player_color is a public
-- endpoint); remove_player and room_lobby's link_token with *_remove_player.sql (S-09,
-- context/changes/remove-player-new-link, plan Faza 1 #3: removing a player is a public endpoint like the leader's
-- other moves, and a round revealed by removing the last player who had not voted keeps nothing of its urn);
-- request_return, public.join_requests.player_id and the trace of a token whose place moved (status moved) with
-- *_rejoin_after_refresh.sql (S-04, context/archive/2026-11-03-rejoin-after-refresh, plan Faza 3 #2: asking to come
-- back is a public endpoint like request_join, a request goes with its place, letting back moves the place's one token,
-- and a trace never names a place and goes with the room); private.question_proposals, private.game_questions.proposed,
-- propose_question, approve_proposal, reject_proposal and private.proposals_left with *_guest_question_proposals.sql
-- (S-10, context/archive/2026-11-04-guest-question-proposals, plan Faza 1 #5: a proposal, the one place where an author
-- meets a text, is unlogged and reached only through those functions, goes with its room's closing and with a lobby
-- abandoned for 12 hours, and an approved question stays on the list with no author); public.rooms.extra_questions,
-- private.question_count, private.unplayed_candidates and more_questions with *_game_length.sql
-- (context/archive/2026-11-07-game-length, plan Faza 1 #6: the number of a game's questions is worked out by functions
-- no API role calls, the column has 0 by default and a check, only "Jeszcze 5 pytań" changes it, and that move folds
-- the thumbs of a reveal once, as "Następne pytanie" does); host_games, delete_game and join_request_state's state gone
-- with *_host_game_history.sql (S-13, context/archive/2026-11-10-host-game-history, plan Faza 1 #3: the list and the
-- deletion are the signed-in host's, and deleting an ended game leaves no row of it in any table, a round from the
-- game's list included, while the question counters stay as they were), and game_history with
-- *_game_history_details.sql (S-26, context/changes/game-history-details, plan Faza 1 #3: the history of an ended game
-- is the host's too, another host and no caller get room_unknown, and reading it writes nothing); private.question_base
-- with *_question_base.sql and its rows with the snapshots of `npm run questions:migration` (S-17,
-- context/archive/2026-11-13-question-pool-in-db, plan Faza 1 #5: the database's copy of the shared question base, a
-- question's id, category and 18+ mark, reached by no API role); private.picked_candidates and the host's choice
-- checked in create_room, start_game, private.unplayed_candidates, open_question_list and draw_list_question with
-- *_question_base_checks.sql (S-17, plan Faza 2 #3: until then the database checked only the format of a question id;
-- now an id outside the base or the room's choice opens no round, joins no list and adds to no counter, and the helper
-- is a function no API role calls); public.rooms.channel_key with *_players_channel_key.sql (players-only-live-channel,
-- context/archive/2026-11-14-players-only-live-channel, plan Faza 1 #3: the topic of a room's emotes is a column made
-- by its default as the link code is, bounded by a check of that format, and every room gets a key of its own);
-- private.ordered_candidates and start_game with p_candidates with *_no_recent_repeats.sql (S-20,
-- context/archive/2026-11-15-no-recent-repeats, plan Faza 1 #4: the order of the draw is a function no API role calls,
-- start_game keeps one version, and the questions a host knows from its other games come last, the longest known first,
-- while another host's games, the room's own list and a question never met move nothing); start_game opening round 1
-- only from a pool, and create_room's limit of 60 new games per account within an hour, with *_security_hardening.sql
-- (context/archive/2026-11-16-security-hardening, plan Faza 1 #4: the helpers start from a pool of one question, and a
-- room put an hour back by the owner no longer counts); private.removal_votes, private.removal_backers,
-- private.removal_pauses, vote_to_remove, withdraw_removal_vote and their helpers with *_removal_vote.sql (S-31,
-- context/changes/removal-vote, plan Faza 1 #3: the vote to remove a player keeps who gave "Za" only while it runs, in
-- unlogged tables reached only through the functions, and leaves no row of it once it ends, by a removal, a lapse, the
-- last "Cofnij", the end of the game or the sweep, nor a "Za" of a player a leader removed). Each assertion about an
-- object that may be missing must be its own `not ok`, never an error that ends the file: nothing here names them
-- statically. They are reached only through to_regclass, to_regprocedure, pgTAP functions that report a missing table
-- (table_privs_are, columns_are), lives_ok, and the helpers below, which run a call or a count dynamically and hand the
-- error back as text for the TAP diagnostics.
--
-- Rounds are played through the functions as the game's roles: each call switches to anon, or to authenticated with
-- the host in request.jwt.claims, and back to the owner. Hosts are rows inserted into auth.users by the owner. The
-- whole file is rolled back.
--
-- S-11's thumbs and counters (oracle: Karol's decisions in
-- context/archive/2026-10-26-question-reactions-play-data/plan.md). A thumb is in-progress state like the urn: one row
-- per player in the unlogged private.round_reactions, from the reveal until the fold, usually "Następne pytanie", at
-- most about 13 hours for a game abandoned on a reveal (the hourly sweep); a crash empties it. The fold ("Następne
-- pytanie" once the next round is open, "Zakończ grę", "Nowa gra", the sweep) adds the thumbs to their question's
-- counters in private.question_stats and deletes them. The counters also grow at a reveal, a skip and the start of a
-- game with a list, only for a question of the base (an own or reworded question has no question id) and only in a game
-- whose host is not in private.stats_excluded_hosts. They are global, and the Vitest suite before this file plays the
-- same question ids, so each scenario plays question ids of its own (pgtap-<scenario>-NNN) and checks what its moves
-- added to their counters since a snapshot, never a value. Since S-17 a leader's move takes only an id of
-- private.question_base, so before the first scenario this file inserts each of those ids there, as a question of
-- na-co-dzien with no 18+ mark, the one category of every room here; the insert is in this file's transaction, so the
-- rollback at its end takes it too. pgtap-outside-001 alone stays out: it is the id of risk 8 of S-11, which must open
-- no round and add to no counter.

begin;

select plan(594);

-- Helpers ------------------------------------------------------------------------------------------------------------

-- This file's rooms and guests, and every round of those rooms seen so far. A round is remembered by each move of the
-- host and by each count, and never forgotten: a count cannot pass because the round row itself was deleted while its
-- urn rows stayed behind, and the rounds opened after the start (S-03) are counted too.
create temp table test_rooms (key text primary key, host_id uuid not null, room_id uuid not null);
create temp table test_rounds (
  room_key text not null,
  number integer not null,
  round_id uuid not null,
  primary key (room_key, number)
);
create temp table test_guests (
  room_key text not null,
  nick text not null,
  player_token text not null,
  primary key (room_key, nick)
);

create function pg_temp.room_of(p_key text) returns uuid language sql as $$
  select t.room_id from pg_temp.test_rooms t where t.key = p_key
$$;

create function pg_temp.host_of(p_key text) returns uuid language sql as $$
  select t.host_id from pg_temp.test_rooms t where t.key = p_key
$$;

-- Adds the room's rounds that exist now to test_rounds. Raises when private.rounds cannot be read; the callers turn
-- that into text.
create function pg_temp.remember_rounds(p_key text) returns void language plpgsql as $$
begin
  if to_regclass('private.rounds') is null then
    return;
  end if;
  execute $q$
    insert into pg_temp.test_rounds (room_key, number, round_id)
    select $1, r.number, r.id from private.rounds r where r.room_id = $2
    on conflict (room_key, number) do nothing
  $q$ using p_key, pg_temp.room_of(p_key);
end;
$$;

-- The id of the room's round p_number as remembered, or null.
create function pg_temp.round_id_of(p_key text, p_number integer) returns uuid language sql as $$
  select t.round_id from pg_temp.test_rounds t where t.room_key = p_key and t.number = p_number
$$;

create function pg_temp.room_status(p_key text) returns text language sql as $$
  select r.status from public.rooms r where r.id = pg_temp.room_of(p_key)
$$;

-- One call as a role, the way PostgREST makes it: anon with no user, or authenticated as p_user. Returns the call's
-- jsonb, or {"error": sqlstate, "message": ...} when it raised (a missing function in phase 1), so the assertion shows
-- the error instead of the file ending on it. The role goes back to the owner either way.
create function pg_temp.call_as(p_role text, p_user uuid, p_sql text) returns jsonb language plpgsql as $$
declare
  v_answer jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('role', p_role, 'sub', p_user)::text, true);
  perform set_config('role', p_role, true);
  begin
    execute p_sql into v_answer;
  exception when others then
    v_answer := jsonb_build_object('error', sqlstate, 'message', sqlerrm);
  end;
  reset role;
  return v_answer;
end;
$$;

-- 'ok' for an accepted call; otherwise the whole answer, so a refusal or an error shows in the diagnostics.
create function pg_temp.outcome(p_answer jsonb) returns text language sql as $$
  select case when p_answer ->> 'ok' = 'true' then 'ok' else coalesce(p_answer::text, 'no answer') end
$$;

-- A new host opens a room through create_room and each guest joins through join_room with a fresh 43-character token,
-- each as its role. The link code is read back from the room: phase 2's create_room ignores the one it is sent. Returns
-- the room id, or null when a step was refused.
create function pg_temp.open_room(p_key text, p_guests text[]) returns uuid language plpgsql as $$
declare
  v_host uuid := gen_random_uuid();
  v_answer jsonb;
  v_room uuid;
  v_link text;
  v_nick text;
  v_token text;
begin
  insert into auth.users (id, email) values (v_host, 'pgtap-' || p_key || '@example.com');
  v_answer := pg_temp.call_as('authenticated', v_host, format(
    'select public.create_room(%L, %L, array[%L], array[]::text[], false)',
    'Host', substr(md5(random()::text), 1, 22), 'na-co-dzien'
  ));
  v_room := (v_answer ->> 'room_id')::uuid;
  if v_room is null then
    return null;
  end if;
  select r.link_token into v_link from public.rooms r where r.id = v_room;
  insert into pg_temp.test_rooms (key, host_id, room_id) values (p_key, v_host, v_room);

  foreach v_nick in array p_guests loop
    v_token := md5(random()::text) || substr(md5(random()::text), 1, 11);
    v_answer := pg_temp.call_as('anon', null, format('select public.join_room(%L, %L, %L)', v_link, v_nick, v_token));
    if v_answer ->> 'ok' is distinct from 'true' then
      return null;
    end if;
    insert into pg_temp.test_guests (room_key, nick, player_token) values (p_key, v_nick, v_token);
  end loop;
  return v_room;
end;
$$;

-- A move of the room's host, made as the host; then the room's rounds are remembered.
create function pg_temp.host_moves(p_key text, p_sql text) returns text language plpgsql as $$
declare
  v_outcome text;
begin
  v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), p_sql));
  begin
    perform pg_temp.remember_rounds(p_key);
  exception when others then
    return 'moved, but the rounds could not be read: ' || sqlstate || ' ' || sqlerrm;
  end;
  return v_outcome;
end;
$$;

-- "Zacznij grę" as the room's host, with a pool of one real question id: since *_security_hardening.sql start_game
-- opens round 1 only from p_candidates (with no list), and p_question_id means nothing.
create function pg_temp.host_starts(p_key text) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.start_game(%L, p_candidates => array[%L])', pg_temp.room_of(p_key), 'na-co-dzien-001'
  ));
end;
$$;

-- "Odsłoń wynik" as the room's host: p_round is the round on the host's screen.
create function pg_temp.host_reveals(p_key text, p_round integer) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.reveal_round(%L, %s)', pg_temp.room_of(p_key), p_round
  ));
end;
$$;

-- "Następne pytanie" as the room's host: p_round is the round on the host's screen, p_candidates the Worker's pool.
create function pg_temp.host_next(p_key text, p_round integer, p_candidates text[]) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.next_round(%L, %s, %L::text[])', pg_temp.room_of(p_key), p_round, p_candidates
  ));
end;
$$;

-- "Pomiń pytanie" as the room's host.
create function pg_temp.host_skips(p_key text, p_round integer, p_candidates text[]) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.skip_round(%L, %s, %L::text[])', pg_temp.room_of(p_key), p_round, p_candidates
  ));
end;
$$;

-- game-length: "Jeszcze 5 pytań" as the room's host, with next_round's arguments.
create function pg_temp.host_more(p_key text, p_round integer, p_candidates text[]) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.more_questions(%L, %s, %L::text[])', pg_temp.room_of(p_key), p_round, p_candidates
  ));
end;
$$;

-- "Zakończ grę" as the room's host.
create function pg_temp.host_ends(p_key text) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format('select public.end_game(%L)', pg_temp.room_of(p_key)));
end;
$$;

-- S-09: "Usuń" by a guest's nick, as the room's host.
create function pg_temp.host_removes(p_key text, p_nick text) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format('select public.remove_player(%L, %L)', pg_temp.room_of(p_key), p_nick));
end;
$$;

-- A guest of the room votes with its own token; a null target is an abstention. Like host_votes, with the number of
-- the question on the voter's screen (p_round), as the room screen sends it.
create function pg_temp.guest_votes(p_key text, p_nick text, p_target text, p_round integer) returns text
language plpgsql as $$
declare
  v_token text;
begin
  select g.player_token into v_token from pg_temp.test_guests g where g.room_key = p_key and g.nick = p_nick;
  return pg_temp.outcome(pg_temp.call_as('anon', null, format(
    'select public.cast_vote(%L, %L, %L, %s)', pg_temp.room_of(p_key), p_target, v_token, p_round
  )));
end;
$$;

-- The room's host votes by its session (no token).
create function pg_temp.host_votes(p_key text, p_target text, p_round integer) returns text language plpgsql as $$
begin
  return pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.cast_vote(%L, %L, null, %s)', pg_temp.room_of(p_key), p_target, p_round
  )));
end;
$$;

-- "Nowa gra" as the room's host, with the "guests are still in it" question answered: closes the room.
create function pg_temp.host_opens_new_room(p_key text) returns text language plpgsql as $$
begin
  return pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.create_room(%L, %L, array[%L], array[]::text[], true)',
    'Host', substr(md5(random()::text), 1, 22), 'na-co-dzien'
  )));
end;
$$;

-- S-20: "Nowa gra" as the host of room p_key, with the "guests are still in it" question answered, so that host's open
-- room, if any, is closed; then each guest joins as in open_room. The new room is remembered under p_new_key with the
-- same host, so the host's moves reach it by that key. Returns the room id, or null when a step was refused.
create function pg_temp.open_next_room(p_key text, p_new_key text, p_guests text[]) returns uuid language plpgsql as $$
declare
  v_host uuid := pg_temp.host_of(p_key);
  v_answer jsonb;
  v_room uuid;
  v_link text;
  v_nick text;
  v_token text;
begin
  v_answer := pg_temp.call_as('authenticated', v_host, format(
    'select public.create_room(%L, %L, array[%L], array[]::text[], true)',
    'Host', substr(md5(random()::text), 1, 22), 'na-co-dzien'
  ));
  v_room := (v_answer ->> 'room_id')::uuid;
  if v_room is null then
    return null;
  end if;
  select r.link_token into v_link from public.rooms r where r.id = v_room;
  insert into pg_temp.test_rooms (key, host_id, room_id) values (p_new_key, v_host, v_room);

  foreach v_nick in array p_guests loop
    v_token := md5(random()::text) || substr(md5(random()::text), 1, 11);
    v_answer := pg_temp.call_as('anon', null, format('select public.join_room(%L, %L, %L)', v_link, v_nick, v_token));
    if v_answer ->> 'ok' is distinct from 'true' then
      return null;
    end if;
    insert into pg_temp.test_guests (room_key, nick, player_token) values (p_new_key, v_nick, v_token);
  end loop;
  return v_room;
end;
$$;

-- Rows in one urn table, as text: a count, or why there is none to give. Of every round of the room seen so far, or of
-- round p_number only, so a new round's empty urn is never counted as a leftover of the one before it.
create function pg_temp.urn_rows(p_table text, p_key text, p_number integer default null) returns text
language plpgsql as $$
declare
  v_ids uuid[];
  v_count bigint;
begin
  if to_regclass(format('private.%I', p_table)) is null then
    return 'no table private.' || p_table;
  end if;
  perform pg_temp.remember_rounds(p_key);
  select array_agg(t.round_id) into v_ids
  from pg_temp.test_rounds t
  where t.room_key = p_key and (p_number is null or t.number = p_number);
  if coalesce(cardinality(v_ids), 0) = 0 then
    return coalesce('no round ' || p_number || ' in this room', 'no round was started in this room');
  end if;
  execute format('select count(*) from private.%I u where u.round_id = any($1)', p_table)
    into v_count using v_ids;
  return v_count::text;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- The phase of the room's round p_number.
create function pg_temp.round_phase(p_key text, p_number integer) returns text language plpgsql as $$
declare
  v_id uuid;
  v_phase text;
begin
  if to_regclass('private.rounds') is null then
    return 'no table private.rounds';
  end if;
  perform pg_temp.remember_rounds(p_key);
  v_id := pg_temp.round_id_of(p_key, p_number);
  if v_id is null then
    return 'no round ' || p_number || ' in this room';
  end if;
  execute 'select r.phase::text from private.rounds r where r.id = $1' into v_phase using v_id;
  return coalesce(v_phase, 'the round row is gone');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- What a crash does to one room's round: the unlogged urn tables lose their rows and the logged round stays in voting.
-- A real crash empties both tables whole; this file deletes only its own room's rows.
create function pg_temp.crash_urn(p_key text) returns text language plpgsql as $$
declare
  v_ids uuid[];
begin
  perform pg_temp.remember_rounds(p_key);
  select array_agg(t.round_id) into v_ids from pg_temp.test_rounds t where t.room_key = p_key;
  if coalesce(cardinality(v_ids), 0) = 0 then
    return 'no round was started in this room';
  end if;
  execute 'delete from private.ballot_boxes b where b.round_id = any($1)' using v_ids;
  execute 'delete from private.round_voters v where v.round_id = any($1)' using v_ids;
  return 'emptied';
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- The revealed result of the room's round p_number as one line: every counted player by nick, then the abstentions
-- and the ballots.
create function pg_temp.results_of(p_key text, p_number integer) returns text language plpgsql as $$
declare
  v_id uuid;
  v_results text;
begin
  perform pg_temp.remember_rounds(p_key);
  v_id := pg_temp.round_id_of(p_key, p_number);
  if v_id is null then
    return 'no round ' || p_number || ' in this room';
  end if;
  execute $q$
    select string_agg(p.nick || ' ' || rr.votes, ', ' order by p.nick)
      || ' | abstained ' || max(r.abstained) || ' | ballots ' || max(r.ballots)
    from private.rounds r
    join private.round_results rr on rr.round_id = r.id
    join public.players p on p.id = rr.player_id
    where r.id = $1
  $q$ into v_results using v_id;
  return coalesce(v_results, 'no results');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- Every count the room's round p_number keeps: the abstentions and the ballots (set at the reveal, never before) and
-- its rows in private.round_results. A round that ended without a reveal keeps 'abstained none | ballots none |
-- results 0'.
create function pg_temp.round_counts(p_key text, p_number integer) returns text language plpgsql as $$
declare
  v_id uuid;
  v_counts text;
begin
  perform pg_temp.remember_rounds(p_key);
  v_id := pg_temp.round_id_of(p_key, p_number);
  if v_id is null then
    return 'no round ' || p_number || ' in this room';
  end if;
  execute $q$
    select 'abstained ' || coalesce(r.abstained::text, 'none')
      || ' | ballots ' || coalesce(r.ballots::text, 'none')
      || ' | results ' || (select count(*) from private.round_results rr where rr.round_id = r.id)
    from private.rounds r
    where r.id = $1
  $q$ into v_counts using v_id;
  return coalesce(v_counts, 'the round row is gone');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- Whether a private table is in the Realtime publication, which would send its rows to every subscriber.
create function pg_temp.publication_of(p_table text) returns text language sql as $$
  select case
    when to_regclass(format('private.%I', p_table)) is null then 'no table private.' || p_table
    when exists (
      select 1 from pg_catalog.pg_publication_tables t
      where t.pubname = 'supabase_realtime' and t.schemaname = 'private' and t.tablename = p_table
    ) then 'in supabase_realtime'
    else 'not published'
  end
$$;

-- Columns that would put an order on the rows (a time, a serial default or an identity): 'none', or the list.
create function pg_temp.order_columns(p_table text) returns text language sql as $$
  select case
    when to_regclass(format('private.%I', p_table)) is null then 'no table private.' || p_table
    else coalesce((
      select string_agg(a.attname || ' ' || pg_catalog.format_type(a.atttypid, a.atttypmod), ', ' order by a.attnum)
      from pg_catalog.pg_attribute a
      join pg_catalog.pg_type ty on ty.oid = a.atttypid
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = to_regclass(format('private.%I', p_table))
        and a.attnum > 0
        and not a.attisdropped
        and (
          -- D: date and time types; T: interval.
          ty.typcategory in ('D', 'T')
          or a.attidentity <> ''
          or pg_catalog.pg_get_expr(d.adbin, d.adrelid) like 'nextval(%'
        )
    ), 'none')
  end
$$;

-- Every table and view of schema private, today's and any later one, that fails one check: 'none', or their names.
-- 'grants': any privilege of anon or authenticated, on the table or a column of it; 'published': in
-- supabase_realtime; 'order': a time, serial or identity column. The scan must see private.rounds, or it proves
-- nothing.
create function pg_temp.private_tables_failing(p_check text) returns text language plpgsql as $$
declare
  v_tables text[];
  v_failing text;
begin
  if p_check not in ('grants', 'published', 'order') then
    return 'unknown check ' || p_check;
  end if;
  select array_agg(c.relname::text order by c.relname) into v_tables
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'private' and c.relkind in ('r', 'p', 'v', 'm', 'f');
  if not ('rounds' = any (coalesce(v_tables, '{}'))) then
    return 'private.rounds is not among the tables of schema private';
  end if;
  select string_agg(t.name, ', ' order by t.name) into v_failing
  from unnest(v_tables) as t (name)
  where case p_check
    when 'grants' then exists (
      select 1
      from unnest(array['anon', 'authenticated']) as g (role_name)
      where has_table_privilege(
          g.role_name, format('private.%I', t.name), 'select,insert,update,delete,truncate,references,trigger'
        )
        or has_any_column_privilege(g.role_name, format('private.%I', t.name), 'select,insert,update,references')
    )
    when 'published' then exists (
      select 1 from pg_catalog.pg_publication_tables p
      where p.pubname = 'supabase_realtime' and p.schemaname = 'private' and p.tablename = t.name
    )
    else pg_temp.order_columns(t.name) <> 'none'
  end;
  return coalesce(v_failing, 'none');
end;
$$;

-- How a function runs and who may call it, as one line: definer or invoker, owner, settings (search_path), and which
-- of anon, authenticated and PUBLIC hold execute. 'no function <signature>' when it is missing.
create function pg_temp.function_facts(p_signature text) returns text language plpgsql as $$
declare
  v_fn regprocedure := to_regprocedure(p_signature);
  v_facts text;
begin
  if v_fn is null then
    return 'no function ' || p_signature;
  end if;
  select concat_ws(' | ',
    case when p.prosecdef then 'security definer' else 'security invoker' end,
    'owner ' || pg_catalog.pg_get_userbyid(p.proowner),
    coalesce(array_to_string(p.proconfig, ', '), 'no settings'),
    'execute: ' || coalesce((
      select string_agg(g.grantee, ', ' order by g.grantee)
      from (values ('anon'), ('authenticated'), ('public')) as g (grantee)
      where case g.grantee
        when 'public' then exists (
          select 1 from pg_catalog.aclexplode(coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
          where a.grantee = 0 and a.privilege_type = 'EXECUTE'
        )
        else has_function_privilege(g.grantee, p.oid, 'execute')
      end
    ), 'nobody')
  )
  into v_facts
  from pg_catalog.pg_proc p
  where p.oid = v_fn;
  return v_facts;
end;
$$;

create function pg_temp.cron_job(p_name text) returns text language plpgsql as $$
declare
  v_job text;
begin
  if to_regclass('cron.job') is null then
    return 'no table cron.job';
  end if;
  execute 'select string_agg(j.schedule || '' | '' || j.command, ''; '') from cron.job j where j.jobname = $1'
    into v_job using p_name;
  return coalesce(v_job, 'no job ' || p_name);
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- Every version of a function of schema public as 'name(arguments)', '; ' between them: one version is one of them.
create function pg_temp.versions_of(p_name text) returns text language sql as $$
  select coalesce(
    string_agg(p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')', '; '),
    'no function public.' || p_name
  )
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = p_name
$$;

-- S-08: two latecomers ask to join the room's game in play through request_join, as anon with fresh 43-character
-- tokens, and the room's host turns the second one away through reject_latecomer, so the room holds one pending and one
-- rejected request. 'ok', or the first answer that was not.
create function pg_temp.latecomers_ask(p_key text) returns text language plpgsql as $$
declare
  v_link text;
  v_nick text;
  v_outcome text;
begin
  select r.link_token into v_link from public.rooms r where r.id = pg_temp.room_of(p_key);
  foreach v_nick in array array['Kuba', 'Wiktor'] loop
    v_outcome := pg_temp.outcome(pg_temp.call_as('anon', null, format(
      'select public.request_join(%L, %L, %L)',
      v_link, v_nick, md5(random()::text) || substr(md5(random()::text), 1, 11)
    )));
    if v_outcome <> 'ok' then
      return 'request_join as ' || v_nick || ': ' || v_outcome;
    end if;
  end loop;
  v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.reject_latecomer(%L, %L)', pg_temp.room_of(p_key), 'Wiktor'
  )));
  if v_outcome <> 'ok' then
    return 'reject_latecomer as the host: ' || v_outcome;
  end if;
  return 'ok';
end;
$$;

-- The room's rows in public.join_requests per status, as one line ('pending 1, rejected 1'), 'none', or why there is
-- no count to give.
create function pg_temp.join_request_rows(p_key text) returns text language plpgsql as $$
declare
  v_rows text;
begin
  if to_regclass('public.join_requests') is null then
    return 'no table public.join_requests';
  end if;
  if pg_temp.room_of(p_key) is null then
    return 'no room ' || p_key;
  end if;
  execute $q$
    select string_agg(s.status || ' ' || s.n, ', ' order by s.status)
    from (
      select q.status, count(*) as n from public.join_requests q where q.room_id = $1 group by q.status
    ) s
  $q$ into v_rows using pg_temp.room_of(p_key);
  return coalesce(v_rows, 'none');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-04: a guest of the room asks to come back to its place from a new browser: request_return as anon with a fresh
-- 43-character token, by the place's nick. 'ok', or the whole answer.
create function pg_temp.guest_asks_to_return(p_key text, p_nick text) returns text language plpgsql as $$
declare
  v_link text;
begin
  select r.link_token into v_link from public.rooms r where r.id = pg_temp.room_of(p_key);
  return pg_temp.outcome(pg_temp.call_as('anon', null, format(
    'select public.request_return(%L, %L, %L)',
    v_link, p_nick, md5(random()::text) || substr(md5(random()::text), 1, 11)
  )));
end;
$$;

-- S-04: "Wpuść" by a nick on the leader's list, as the room's host.
create function pg_temp.host_lets_in(p_key text, p_nick text) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format('select public.admit_latecomer(%L, %L)', pg_temp.room_of(p_key), p_nick));
end;
$$;

-- S-04: the number of rows of public.player_secrets for the room's players.
create function pg_temp.secret_rows(p_key text) returns text language sql as $$
  select count(*)::text
  from public.player_secrets s
  join public.players p on p.id = s.player_id
  where p.room_id = pg_temp.room_of(p_key)
$$;

-- S-06: the room's host reviews the game's question list as the host: open_question_list with the first 15 questions
-- of the base, remove_list_question of position 2 and add_own_question, so the room's list holds 16 rows, one of them
-- removed and one of them the host's own. 'ok', or the first answer that was not.
create function pg_temp.host_reviews_list(p_key text) returns text language plpgsql as $$
declare
  v_outcome text;
begin
  v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.open_question_list(%L, %L::text[])',
    pg_temp.room_of(p_key),
    array(select format('na-co-dzien-%s', lpad(n::text, 3, '0')) from generate_series(1, 15) as n)
  )));
  if v_outcome <> 'ok' then
    return 'open_question_list as the host: ' || v_outcome;
  end if;
  v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.remove_list_question(%L, 2)', pg_temp.room_of(p_key)
  )));
  if v_outcome <> 'ok' then
    return 'remove_list_question as the host: ' || v_outcome;
  end if;
  v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.add_own_question(%L, %L)', pg_temp.room_of(p_key), 'pytanie dopisane przez hosta'
  )));
  if v_outcome <> 'ok' then
    return 'add_own_question as the host: ' || v_outcome;
  end if;
  return 'ok';
end;
$$;

-- The room's rows in private.game_questions as one line ('16 rows, 1 removed, 1 own'), 'none', or why there is no
-- count to give.
create function pg_temp.list_rows(p_key text) returns text language plpgsql as $$
declare
  v_rows text;
begin
  if to_regclass('private.game_questions') is null then
    return 'no table private.game_questions';
  end if;
  if pg_temp.room_of(p_key) is null then
    return 'no room ' || p_key;
  end if;
  execute $q$
    select case when count(*) = 0 then 'none' else
      count(*)::text || ' rows, '
        || (count(*) filter (where g.removed))::text || ' removed, '
        || (count(*) filter (where g.question_id is null))::text || ' own'
    end
    from private.game_questions g
    where g.room_id = $1
  $q$ into v_rows using pg_temp.room_of(p_key);
  return v_rows;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-11: "Zacznij grę" as the room's host, with the question p_question: each scenario of the counters plays questions
-- of its own. A pool of that one question, as in host_starts (security-hardening).
create function pg_temp.host_starts_with(p_key text, p_question text) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.start_game(%L, p_candidates => array[%L])', pg_temp.room_of(p_key), p_question
  ));
end;
$$;

-- S-11: a thumb of a guest of the room with its own token: p_reaction 'up', 'down' or 'none', on round p_round, the
-- round on the guest's screen.
create function pg_temp.guest_reacts(p_key text, p_nick text, p_reaction text, p_round integer) returns text
language plpgsql as $$
declare
  v_token text;
begin
  select g.player_token into v_token from pg_temp.test_guests g where g.room_key = p_key and g.nick = p_nick;
  return pg_temp.outcome(pg_temp.call_as('anon', null, format(
    'select public.react_round(%L, %s, %L, %L)', pg_temp.room_of(p_key), p_round, p_reaction, v_token
  )));
end;
$$;

-- S-11: the thumb of the room's host, by its session (no token).
create function pg_temp.host_reacts(p_key text, p_reaction text, p_round integer) returns text language plpgsql as $$
begin
  return pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.react_round(%L, %s, %L)', pg_temp.room_of(p_key), p_round, p_reaction
  )));
end;
$$;

-- S-11: the room's host prepares the game's question list as the host: open_question_list with p_candidates, then
-- edit_list_question of each position in p_reworded, then remove_list_question of each position in p_removed (so an
-- entry may be reworded and then removed), and add_own_question when p_own. 'ok', or the first answer that was not.
create function pg_temp.host_prepares_list(
  p_key text, p_candidates text[], p_reworded integer[], p_removed integer[], p_own boolean
) returns text language plpgsql as $$
declare
  v_position integer;
  v_outcome text;
begin
  v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
    'select public.open_question_list(%L, %L::text[])', pg_temp.room_of(p_key), p_candidates
  )));
  if v_outcome <> 'ok' then
    return 'open_question_list as the host: ' || v_outcome;
  end if;
  foreach v_position in array p_reworded loop
    v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
      'select public.edit_list_question(%L, %s, %L)',
      pg_temp.room_of(p_key), v_position, 'pytanie poprawione przez hosta'
    )));
    if v_outcome <> 'ok' then
      return 'edit_list_question of position ' || v_position || ' as the host: ' || v_outcome;
    end if;
  end loop;
  foreach v_position in array p_removed loop
    v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
      'select public.remove_list_question(%L, %s)', pg_temp.room_of(p_key), v_position
    )));
    if v_outcome <> 'ok' then
      return 'remove_list_question of position ' || v_position || ' as the host: ' || v_outcome;
    end if;
  end loop;
  if p_own then
    v_outcome := pg_temp.outcome(pg_temp.call_as('authenticated', pg_temp.host_of(p_key), format(
      'select public.add_own_question(%L, %L)', pg_temp.room_of(p_key), 'pytanie dopisane przez hosta'
    )));
    if v_outcome <> 'ok' then
      return 'add_own_question as the host: ' || v_outcome;
    end if;
  end if;
  return 'ok';
end;
$$;

-- S-11: the counters of private.question_stats are global, and the Vitest suite before this file plays the same
-- question ids, so a scenario checks what its moves added: snapshot_stats remembers the counters of the given questions
-- now ('{}' for a question with no row yet), and stats_gain says what each of them gained since.
create temp table stats_before (question_id text primary key, counters jsonb not null);

-- 'ok', or why the counters could not be read.
create function pg_temp.snapshot_stats(variadic p_questions text[]) returns text language plpgsql as $$
begin
  if to_regclass('private.question_stats') is null then
    return 'no table private.question_stats';
  end if;
  delete from pg_temp.stats_before b where b.question_id = any (p_questions);
  execute $q$
    insert into pg_temp.stats_before (question_id, counters)
    select q.id, coalesce((select to_jsonb(s) from private.question_stats s where s.question_id = q.id), '{}')
    from unnest($1) as q (id)
  $q$ using p_questions;
  return 'ok';
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- What each question's counters gained since its snapshot, as one line: '<id>: <counter> +<n>, …' in the table's
-- column order, or '<id>: no change', the questions joined by '; '. Every counter is read, so one that moved where the
-- scenario expects nothing shows too.
create function pg_temp.stats_gain(variadic p_questions text[]) returns text language plpgsql as $$
declare
  v_question text;
  v_before jsonb;
  v_now jsonb;
  v_moved text;
  v_lines text[] := '{}';
begin
  if to_regclass('private.question_stats') is null then
    return 'no table private.question_stats';
  end if;
  foreach v_question in array p_questions loop
    select b.counters into v_before from pg_temp.stats_before b where b.question_id = v_question;
    if v_before is null then
      return 'no snapshot of ' || v_question;
    end if;
    execute 'select to_jsonb(s) from private.question_stats s where s.question_id = $1' into v_now using v_question;
    select string_agg(c.name || ' ' || case when d.gain > 0 then '+' else '' end || d.gain, ', ' order by c.place)
    into v_moved
    from unnest(array[
      'revealed', 'eligible', 'ballots', 'abstained', 'scored', 'scored_eligible', 'scored_votes', 'scored_top',
      'skipped', 'listed', 'removed', 'thumbs_up', 'thumbs_down'
    ]) with ordinality as c (name, place)
    cross join lateral (
      select coalesce((v_now ->> c.name)::integer, 0) - coalesce((v_before ->> c.name)::integer, 0) as gain
    ) d
    where d.gain <> 0;
    v_lines := v_lines || (v_question || ': ' || coalesce(v_moved, 'no change'));
  end loop;
  return array_to_string(v_lines, '; ');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-11: every version of a function of schema private, as versions_of does for schema public.
create function pg_temp.private_versions_of(p_name text) returns text language sql as $$
  select coalesce(
    string_agg(p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')', '; '),
    'no function private.' || p_name
  )
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname = p_name
$$;

-- S-07: the SQLSTATE a statement run as the owner raises, or 'no error'. Either way nothing it did stays: a statement
-- that succeeds is undone by the exception raised after it.
create function pg_temp.owner_error(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  raise exception 'statement ran' using errcode = 'P0001';
exception when others then
  return case when sqlstate = 'P0001' and sqlerrm = 'statement ran' then 'no error' else sqlstate end;
end;
$$;

-- players-only-live-channel: the channel keys of the rooms p_keys, as one line: how many of the rooms there are, how
-- many different keys they hold and how many of those have the link code's format (22 base64url characters); or why
-- there is none to give (no column channel_key, before *_players_channel_key.sql).
create function pg_temp.channel_keys(variadic p_keys text[]) returns text language plpgsql as $$
declare
  v_keys text;
begin
  execute $q$
    select count(*) || ' rooms, ' || count(distinct r.channel_key) || ' keys, '
      || count(*) filter (where r.channel_key ~ '^[A-Za-z0-9_-]{22}$') || ' of the format'
    from public.rooms r
    where r.id in (select pg_temp.room_of(k.room_key) from unnest($1) as k (room_key))
  $q$ into v_keys using p_keys;
  return v_keys;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-10: a guest of the room proposes with its own token. 'ok', or the whole answer.
create function pg_temp.guest_proposes(p_key text, p_nick text, p_text text) returns text language plpgsql as $$
declare
  v_token text;
begin
  select g.player_token into v_token from pg_temp.test_guests g where g.room_key = p_key and g.nick = p_nick;
  return pg_temp.outcome(pg_temp.call_as('anon', null, format(
    'select public.propose_question(%L, %L, %L)', pg_temp.room_of(p_key), p_text, v_token
  )));
end;
$$;

-- S-10: "Zatwierdź" by a number on the leader's list, as the room's host.
create function pg_temp.host_approves(p_key text, p_number integer) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.approve_proposal(%L, %s)', pg_temp.room_of(p_key), p_number
  ));
end;
$$;

-- S-10: "Odrzuć" by a number on the leader's list, as the room's host.
create function pg_temp.host_rejects(p_key text, p_number integer) returns text language plpgsql as $$
begin
  return pg_temp.host_moves(p_key, format(
    'select public.reject_proposal(%L, %s)', pg_temp.room_of(p_key), p_number
  ));
end;
$$;

-- S-10: the room's rows in private.question_proposals as one line ('2 rows, 1 waiting'), 'none', or why there is no
-- count to give.
create function pg_temp.proposal_rows(p_key text) returns text language plpgsql as $$
declare
  v_rows text;
begin
  if to_regclass('private.question_proposals') is null then
    return 'no table private.question_proposals';
  end if;
  if pg_temp.room_of(p_key) is null then
    return 'no room ' || p_key;
  end if;
  execute $q$
    select case when count(*) = 0 then 'none' else
      count(*)::text || ' rows, ' || (count(*) filter (where q.text is not null))::text || ' waiting'
    end
    from private.question_proposals q
    where q.room_id = $1
  $q$ into v_rows using pg_temp.room_of(p_key);
  return v_rows;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-10: the room's entries of private.game_questions with proposed set, as '<position>: <text>' joined by '; ', 'none',
-- or why there is nothing to give.
create function pg_temp.approved_rows(p_key text) returns text language plpgsql as $$
declare
  v_rows text;
begin
  execute $q$
    select string_agg(g.position || ': ' || g.text, '; ' order by g.position)
    from private.game_questions g
    where g.room_id = $1 and g.proposed
  $q$ into v_rows using pg_temp.room_of(p_key);
  return coalesce(v_rows, 'none');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-13: the room's players, remembered as its rounds are, so a count after the room is deleted cannot pass because the
-- players' rows went while rows tied to them stayed behind.
create temp table test_players (
  room_key text not null,
  player_id uuid not null,
  primary key (room_key, player_id)
);

-- Adds the room's players that exist now to test_players.
create function pg_temp.remember_players(p_key text) returns void language sql as $$
  insert into pg_temp.test_players (room_key, player_id)
  select p_key, p.id from public.players p where p.room_id = pg_temp.room_of(p_key)
  on conflict (room_key, player_id) do nothing
$$;

-- S-13: the rows the room's game has in every table a deletion of the game must empty, as one line ('rooms 1, players
-- 3, …'), or why there is no count to give. Rounds and players by the ids remembered so far, as urn_rows counts rounds,
-- so a row left behind by a parent row already gone is still counted.
create function pg_temp.game_rows(p_key text) returns text language plpgsql as $$
declare
  v_rounds uuid[];
  v_players uuid[];
  v_rows text;
begin
  perform pg_temp.remember_rounds(p_key);
  perform pg_temp.remember_players(p_key);
  select array_agg(t.round_id) into v_rounds from pg_temp.test_rounds t where t.room_key = p_key;
  select array_agg(t.player_id) into v_players from pg_temp.test_players t where t.room_key = p_key;
  execute $q$
    select concat_ws(', ',
      'rooms ' || (select count(*) from public.rooms r where r.id = $1),
      'players ' || (select count(*) from public.players p where p.room_id = $1 or p.id = any ($3)),
      'player_secrets ' || (select count(*) from public.player_secrets s where s.player_id = any ($3)),
      'join_requests ' || (select count(*) from public.join_requests q where q.room_id = $1),
      'rounds ' || (select count(*) from private.rounds r where r.room_id = $1 or r.id = any ($2)),
      'round_results ' || (select count(*) from private.round_results x where x.round_id = any ($2)),
      'game_questions ' || (select count(*) from private.game_questions g where g.room_id = $1),
      'question_proposals ' || (select count(*) from private.question_proposals q where q.room_id = $1),
      'round_voters ' || (select count(*) from private.round_voters v where v.round_id = any ($2)),
      'ballot_boxes ' || (select count(*) from private.ballot_boxes b where b.round_id = any ($2)),
      'round_reactions ' || (select count(*) from private.round_reactions x where x.round_id = any ($2))
    )
  $q$ into v_rows using pg_temp.room_of(p_key), v_rounds, v_players;
  return v_rows;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-13: the room's rounds as one line, '<number> <phase> at <position on the game's list>' ('at none' for a round from
-- no entry of the list) joined by ', ', 'no round', or why there is nothing to give.
create function pg_temp.round_sources(p_key text) returns text language plpgsql as $$
declare
  v_rounds text;
begin
  execute $q$
    select string_agg(
      r.number || ' ' || r.phase::text || ' at ' || coalesce(r.list_position::text, 'none'), ', ' order by r.number
    )
    from private.rounds r
    where r.room_id = $1
  $q$ into v_rounds using pg_temp.room_of(p_key);
  return coalesce(v_rounds, 'no round');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-13: whether host_games, called as the signed-in host p_host, lists the room p_key: 'listed', 'not listed', or the
-- whole answer when it is not a list (a refusal, or the error of a missing function).
create function pg_temp.lists_game(p_host uuid, p_key text) returns text language plpgsql as $$
declare
  v_answer jsonb := pg_temp.call_as('authenticated', p_host, 'select public.host_games()');
begin
  if jsonb_typeof(v_answer) is distinct from 'array' then
    return coalesce(v_answer::text, 'no answer');
  end if;
  return case
    when exists (
      select 1 from jsonb_array_elements(v_answer) as e (game) where e.game ->> 'id' = pg_temp.room_of(p_key)::text
    ) then 'listed'
    else 'not listed'
  end;
end;
$$;

-- S-13: "Usuń" on the list of games for the room p_key, as the signed-in host p_host (the room's own or another one),
-- with the room's rounds and players remembered first. The whole answer as text, so { ok: true } is checked exactly.
create function pg_temp.deletes_game(p_key text, p_host uuid) returns text language plpgsql as $$
begin
  perform pg_temp.remember_rounds(p_key);
  perform pg_temp.remember_players(p_key);
  return coalesce(
    pg_temp.call_as('authenticated', p_host, format('select public.delete_game(%L)', pg_temp.room_of(p_key)))::text,
    'no answer'
  );
end;
$$;

-- S-26: the history of the room p_key, game_history called as the signed-in p_user (the room's host, another host, or
-- null for a call with no caller). For an answer with ok: its rounds in its order as one line, each '<number> <phase>
-- <origin> <question_id, or the question_text in double quotes>', a reveal with ': <nick votes, …> | abstained <n> |
-- ballots <n>' added, its results in the answer's order, '; ' between rounds; 'no rounds' for none. Otherwise the whole
-- answer as text, so a refusal is checked exactly; or why there is nothing to give.
create function pg_temp.reads_history(p_key text, p_user uuid) returns text language plpgsql as $$
declare
  v_answer jsonb := pg_temp.call_as(
    'authenticated', p_user, format('select public.game_history(%L)', pg_temp.room_of(p_key))
  );
begin
  if v_answer ->> 'ok' is distinct from 'true' then
    return coalesce(v_answer::text, 'no answer');
  end if;
  return coalesce((
    select string_agg(
      concat_ws(' ',
        e.item ->> 'number', e.item ->> 'phase', e.item ->> 'origin',
        coalesce(e.item ->> 'question_id', '"' || (e.item ->> 'question_text') || '"')
      )
        || case
          when e.item -> 'results' is null then ''
          else ': ' || coalesce((
            select string_agg((x.result ->> 'nick') || ' ' || (x.result ->> 'votes'), ', ' order by x.ord)
            from jsonb_array_elements(e.item -> 'results') with ordinality as x (result, ord)
          ), 'no results')
            || ' | abstained ' || coalesce(e.item ->> 'abstained', 'none')
            || ' | ballots ' || coalesce(e.item ->> 'ballots', 'none')
        end,
      '; ' order by e.ord
    )
    from jsonb_array_elements(v_answer -> 'rounds') with ordinality as e (item, ord)
  ), 'no rounds');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-17: one fact about the rows of private.question_base, or why there is none to give. 'filled': 'filled' or 'empty'.
-- 'format': 'none', or the ids of the rows whose question id or category breaks the formats of src/data/questions.ts.
create function pg_temp.question_base_rows(p_check text) returns text language plpgsql as $$
declare
  v_fact text;
begin
  if to_regclass('private.question_base') is null then
    return 'no table private.question_base';
  end if;
  if p_check = 'filled' then
    execute $q$
      select case when exists (select 1 from private.question_base) then 'filled' else 'empty' end
    $q$ into v_fact;
  elsif p_check = 'format' then
    execute $q$
      select coalesce(string_agg(b.question_id, ', ' order by b.question_id), 'none')
      from private.question_base b
      where b.question_id !~ '^[a-z0-9-]+-[0-9]{3}$' or b.category !~ '^[a-z0-9-]+$'
    $q$ into v_fact;
  else
    return 'unknown check ' || p_check;
  end if;
  return v_fact;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-20: the order of the draw for room p_key, as one line: the question ids private.ordered_candidates gives for
-- p_candidates, by place, ', ' between them; 'none' when it gives none; or why there is none to give (no function
-- before *_no_recent_repeats.sql). Read as the owner: the function has no grants, only the definer functions call it.
create function pg_temp.draw_order(p_key text, p_candidates text[]) returns text language plpgsql as $$
declare
  v_order text;
begin
  execute $q$
    select string_agg(c.question_id, ', ' order by c.place)
    from private.ordered_candidates($1, $2) c
  $q$ into v_order using pg_temp.room_of(p_key), p_candidates;
  return coalesce(v_order, 'none');
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- security-hardening: a new host with p_count rooms the owner inserts past create_room, each closed and created now
-- (rooms.created_at by its default: the file's one now()). Remembered under p_key with one of them, so the host's moves
-- reach the host by that key. 'ok', or why not.
create function pg_temp.host_with_closed_rooms(p_key text, p_count integer) returns text language plpgsql as $$
declare
  v_host uuid := gen_random_uuid();
  v_room uuid;
begin
  insert into auth.users (id, email) values (v_host, 'pgtap-' || p_key || '@example.com');
  insert into public.rooms (host_id, link_token, categories, status)
  select v_host, substr(md5(random()::text || g.n::text), 1, 22), array['na-co-dzien'], 'closed'
  from generate_series(1, p_count) as g (n);
  select r.id into v_room from public.rooms r where r.host_id = v_host order by r.id limit 1;
  insert into pg_temp.test_rooms (key, host_id, room_id) values (p_key, v_host, v_room);
  return 'ok';
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- security-hardening: the rooms of the host of p_key as one line: how many there are, and how many of them are open (in
-- the lobby or in play), e.g. '60 rooms, 1 open'.
create function pg_temp.host_rooms(p_key text) returns text language sql as $$
  select count(*) || ' rooms, ' || count(*) filter (where r.status in ('lobby', 'playing')) || ' open'
  from public.rooms r
  where r.host_id = pg_temp.host_of(p_key)
$$;

-- S-31: "Za" in the vote to remove the guest with nick p_target, as the room's guest p_nick with its own token; with no
-- vote running it opens one. 'ok', or the whole answer.
create function pg_temp.guest_votes_to_remove(p_key text, p_nick text, p_target text) returns text
language plpgsql as $$
declare
  v_token text;
begin
  select g.player_token into v_token from pg_temp.test_guests g where g.room_key = p_key and g.nick = p_nick;
  return pg_temp.outcome(pg_temp.call_as('anon', null, format(
    'select public.vote_to_remove(%L, %L, %L)', pg_temp.room_of(p_key), p_target, v_token
  )));
end;
$$;

-- S-31: "Cofnij", the guest p_nick's "Za" in the vote over p_target taken back, with its own token. 'ok', or the whole
-- answer.
create function pg_temp.guest_withdraws(p_key text, p_nick text, p_target text) returns text language plpgsql as $$
declare
  v_token text;
begin
  select g.player_token into v_token from pg_temp.test_guests g where g.room_key = p_key and g.nick = p_nick;
  return pg_temp.outcome(pg_temp.call_as('anon', null, format(
    'select public.withdraw_removal_vote(%L, %L, %L)', pg_temp.room_of(p_key), p_target, v_token
  )));
end;
$$;

-- S-31: the room's rows of the vote to remove a player as one line, 'votes 1, backers 2, pauses: free from 4' (each
-- pause's free_from, in order) or '... pauses: none', or why there is no count to give. Counts only: never which
-- player a row names, so no voter and no target reaches the TAP output.
create function pg_temp.removal_rows(p_key text) returns text language plpgsql as $$
declare
  v_rows text;
begin
  if pg_temp.room_of(p_key) is null then
    return 'no room ' || p_key;
  end if;
  execute $q$
    select 'votes ' || (select count(*) from private.removal_votes v where v.room_id = $1)
      || ', backers ' || (select count(*) from private.removal_backers b where b.room_id = $1)
      || ', pauses: ' || coalesce(
        (
          select 'free from ' || string_agg(x.free_from::text, ', ' order by x.free_from)
          from private.removal_pauses x
          where x.room_id = $1
        ),
        'none'
      )
  $q$ into v_rows using pg_temp.room_of(p_key);
  return v_rows;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- S-31: the room's rows of private.removal_backers as one line, '2 rows, 0 of players gone': how many, and how many
-- name a player who is no longer in the room, which no foreign key deletes (private.remove_from_room must). Counts
-- only.
create function pg_temp.backer_rows(p_key text) returns text language plpgsql as $$
declare
  v_rows text;
begin
  execute $q$
    select count(*) || ' rows, ' || count(*) filter (
      where not exists (select 1 from public.players p where p.id = b.player_id and p.room_id = b.room_id)
    ) || ' of players gone'
    from private.removal_backers b
    where b.room_id = $1
  $q$ into v_rows using pg_temp.room_of(p_key);
  return v_rows;
exception when others then
  return 'error ' || sqlstate || ': ' || sqlerrm;
end;
$$;

-- Positive control (green from day one) -------------------------------------------------------------------------------

-- If this fails, the file reads the wrong database or the owner's view is broken: nothing below means anything.
select table_privs_are(
  'public', 'player_secrets', 'anon', array[]::name[],
  'positive control: anon has no privilege on public.player_secrets'
);

-- Catalog: the urn's tables ------------------------------------------------------------------------------------------

-- Unlogged: never written to the WAL, so no replica, logical decoding or backup holds a round in progress.
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.ballot_boxes')),
  'u',
  'private.ballot_boxes is unlogged'
);
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.round_voters')),
  'u',
  'private.round_voters is unlogged'
);

-- No API role reaches a round table directly: only the functions do.
select table_privs_are('private', 'rounds', 'anon', array[]::name[], 'anon has no privilege on private.rounds');
select table_privs_are(
  'private', 'rounds', 'authenticated', array[]::name[], 'authenticated has no privilege on private.rounds'
);
select table_privs_are(
  'private', 'round_results', 'anon', array[]::name[], 'anon has no privilege on private.round_results'
);
select table_privs_are(
  'private', 'round_results', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.round_results'
);
select table_privs_are(
  'private', 'ballot_boxes', 'anon', array[]::name[], 'anon has no privilege on private.ballot_boxes'
);
select table_privs_are(
  'private', 'ballot_boxes', 'authenticated', array[]::name[], 'authenticated has no privilege on private.ballot_boxes'
);
select table_privs_are(
  'private', 'round_voters', 'anon', array[]::name[], 'anon has no privilege on private.round_voters'
);
select table_privs_are(
  'private', 'round_voters', 'authenticated', array[]::name[], 'authenticated has no privilege on private.round_voters'
);
-- S-06: the game's question list, which a round of the game may come from, is reached only through the list's
-- functions too.
select table_privs_are(
  'private', 'game_questions', 'anon', array[]::name[], 'anon has no privilege on private.game_questions'
);
select table_privs_are(
  'private', 'game_questions', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.game_questions'
);

-- Postgres Changes would send every row to anyone holding the publishable key.
select is(pg_temp.publication_of('rounds'), 'not published', 'private.rounds is not in supabase_realtime');
select is(
  pg_temp.publication_of('round_results'), 'not published', 'private.round_results is not in supabase_realtime'
);
select is(pg_temp.publication_of('ballot_boxes'), 'not published', 'private.ballot_boxes is not in supabase_realtime');
select is(pg_temp.publication_of('round_voters'), 'not published', 'private.round_voters is not in supabase_realtime');
select is(
  pg_temp.publication_of('game_questions'), 'not published', 'private.game_questions is not in supabase_realtime'
);

-- A time or a sequence next to a vote would tell the order of voting, and with it who voted for whom.
select is(pg_temp.order_columns('rounds'), 'none', 'private.rounds has no time, serial or identity column');
select is(
  pg_temp.order_columns('round_results'), 'none', 'private.round_results has no time, serial or identity column'
);
select is(pg_temp.order_columns('ballot_boxes'), 'none', 'private.ballot_boxes has no time, serial or identity column');
select is(pg_temp.order_columns('round_voters'), 'none', 'private.round_voters has no time, serial or identity column');
select is(
  pg_temp.order_columns('game_questions'), 'none', 'private.game_questions has no time, serial or identity column'
);

-- What stays after the reveal is a count per target, with no voter; who voted is never stored next to a target.
select columns_are(
  'private', 'round_results', array['round_id', 'player_id', 'votes'],
  'private.round_results has only round_id, player_id (the target) and votes: no voter column'
);
select columns_are(
  'private', 'round_voters', array['round_id', 'player_id'],
  'private.round_voters has only round_id and player_id (the voter): no target column'
);

-- The schema is reached only through security definer functions.
select ok(
  not has_schema_privilege('authenticated', 'private', 'usage'),
  'authenticated has no usage on schema private'
);

-- The same, for every table of schema private: the ones above by name, and any later one by this scan (S-03 adds none,
-- so the scan holds from the start; S-06's private.game_questions is checked both ways).
select is(
  pg_temp.private_tables_failing('grants'), 'none',
  'no table of schema private grants anything to anon or authenticated'
);
select is(pg_temp.private_tables_failing('published'), 'none', 'no table of schema private is in supabase_realtime');
select is(
  pg_temp.private_tables_failing('order'), 'none', 'no table of schema private has a time, serial or identity column'
);

-- Catalog: the evening's functions -----------------------------------------------------------------------------------

-- A security definer function runs as its owner: postgres, with an empty search_path, and only the role the game needs
-- may call it. Positive control first: S-02's start_game passes the same check, so a red one below is the function's,
-- not the check's. S-07 (*_co_host_role.sql): the leader's moves take p_player_token and are granted to anon too, since
-- a co-host is a guest with no session; every check stays inside them. S-20 (*_no_recent_repeats.sql): start_game takes
-- p_candidates too, with the same owner and grants.
select is(
  pg_temp.function_facts('public.start_game(uuid, text, text, text[])'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'positive control of the check: start_game with p_player_token and p_candidates runs as postgres with an empty '
    || 'search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.next_round(uuid, integer, text[], text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'next_round with p_player_token runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.skip_round(uuid, integer, text[], text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'skip_round with p_player_token runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.end_game(uuid, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'end_game with p_player_token runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.cast_vote(uuid, text, text, integer)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'cast_vote with p_round runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.reveal_round(uuid, integer, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'reveal_round with p_round and p_player_token runs as postgres with an empty search_path, for anon and authenticated'
);

-- Two versions side by side would be a back door: the one without p_round would take a vote into a skipped round.
select is(
  (
    select string_agg(p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')', '; ')
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'cast_vote'
  ),
  'cast_vote(p_room_id uuid, p_target text, p_player_token text, p_round integer)',
  'cast_vote exists in exactly one version, the one with p_round'
);

-- The same for the reveal (deferred-review-fixes, F2): the one without p_round would reveal a question the host's
-- screen has not shown. S-07 adds p_player_token, in the same one version.
select is(
  (
    select string_agg(p.proname || '(' || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')', '; ')
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'reveal_round'
  ),
  'reveal_round(p_room_id uuid, p_round integer, p_player_token text)',
  'reveal_round exists in exactly one version, the one with p_round and p_player_token'
);

-- S-07: the version of a leader's move without p_player_token, beside the new one, would be a door the leader's check
-- does not guard.
select is(
  pg_temp.versions_of('next_round'),
  'next_round(p_room_id uuid, p_round integer, p_candidates text[], p_player_token text)',
  'next_round exists in exactly one version, the one with p_player_token'
);
select is(
  pg_temp.versions_of('skip_round'),
  'skip_round(p_room_id uuid, p_round integer, p_candidates text[], p_player_token text)',
  'skip_round exists in exactly one version, the one with p_player_token'
);
select is(
  pg_temp.versions_of('end_game'),
  'end_game(p_room_id uuid, p_player_token text)',
  'end_game exists in exactly one version, the one with p_player_token'
);

-- Catalog: requests to join a game in play (S-08) -------------------------------------------------------------------

-- A request holds a latecomer's token hash: like public.player_secrets, no API role reaches the table, only the
-- functions do, and Postgres Changes never sends its rows to anyone holding the publishable key.
select table_privs_are(
  'public', 'join_requests', 'anon', array[]::name[], 'anon has no privilege on public.join_requests'
);
select table_privs_are(
  'public', 'join_requests', 'authenticated', array[]::name[], 'authenticated has no privilege on public.join_requests'
);
select is(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = to_regclass('public.join_requests')),
  true,
  'public.join_requests has row level security on'
);
select is(
  case
    when to_regclass('public.join_requests') is null then 'no table public.join_requests'
    when exists (
      select 1 from pg_catalog.pg_publication_tables t
      where t.pubname = 'supabase_realtime' and t.schemaname = 'public' and t.tablename = 'join_requests'
    ) then 'in supabase_realtime'
    else 'not published'
  end,
  'not published',
  'public.join_requests is not in supabase_realtime'
);

-- The latecomer has no session: asking and its own request's state are public endpoints, with every check inside.
-- Letting in and turning away are the leader's: the signed-in host's, and since S-07 a co-host's by its player token,
-- so they are public endpoints too.
select is(
  pg_temp.function_facts('public.request_join(text, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'request_join runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.join_request_state(uuid, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'join_request_state runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.admit_latecomer(uuid, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'admit_latecomer with p_player_token runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.reject_latecomer(uuid, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'reject_latecomer with p_player_token runs as postgres with an empty search_path, for anon and authenticated'
);

-- A second version beside any of these would be a door its checks do not guard.
select is(
  pg_temp.versions_of('request_join'),
  'request_join(p_link_token text, p_nick text, p_player_token text)',
  'request_join exists in exactly one version'
);
select is(
  pg_temp.versions_of('join_request_state'),
  'join_request_state(p_room_id uuid, p_player_token text)',
  'join_request_state exists in exactly one version'
);
select is(
  pg_temp.versions_of('admit_latecomer'),
  'admit_latecomer(p_room_id uuid, p_nick text, p_player_token text)',
  'admit_latecomer exists in exactly one version, the one with p_player_token'
);
select is(
  pg_temp.versions_of('reject_latecomer'),
  'reject_latecomer(p_room_id uuid, p_nick text, p_player_token text)',
  'reject_latecomer exists in exactly one version, the one with p_player_token'
);

-- Catalog: the game's question list (S-06) ---------------------------------------------------------------------------

-- The list is the signed-in host's to review, in the lobby: every move on it runs as postgres with an empty
-- search_path, for authenticated only, and checks the host and the room's status inside.
select is(
  pg_temp.function_facts('public.open_question_list(uuid, text[])'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'open_question_list runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.function_facts('public.draw_list_question(uuid, text[])'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'draw_list_question runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.function_facts('public.remove_list_question(uuid, integer)'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'remove_list_question runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.function_facts('public.edit_list_question(uuid, integer, text)'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'edit_list_question runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.function_facts('public.add_own_question(uuid, text)'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'add_own_question runs as postgres with an empty search_path, for authenticated only'
);

-- A second version beside any of these would be a door its checks do not guard. start_game and room_lobby, replaced by
-- the same migration, keep their one version; start_game's is the one with p_player_token since S-07 and p_candidates
-- since S-20, and room_lobby, replaced again by S-15, S-07, S-18 and S-09, keeps the same signature.
select is(
  pg_temp.versions_of('open_question_list'),
  'open_question_list(p_room_id uuid, p_candidates text[])',
  'open_question_list exists in exactly one version'
);
select is(
  pg_temp.versions_of('draw_list_question'),
  'draw_list_question(p_room_id uuid, p_candidates text[])',
  'draw_list_question exists in exactly one version'
);
select is(
  pg_temp.versions_of('remove_list_question'),
  'remove_list_question(p_room_id uuid, p_position integer)',
  'remove_list_question exists in exactly one version'
);
select is(
  pg_temp.versions_of('edit_list_question'),
  'edit_list_question(p_room_id uuid, p_position integer, p_text text)',
  'edit_list_question exists in exactly one version'
);
select is(
  pg_temp.versions_of('add_own_question'),
  'add_own_question(p_room_id uuid, p_text text)',
  'add_own_question exists in exactly one version'
);
select is(
  pg_temp.versions_of('start_game'),
  'start_game(p_room_id uuid, p_question_id text, p_player_token text, p_candidates text[])',
  'start_game still exists in exactly one version, the one with p_player_token and p_candidates'
);
select is(
  pg_temp.versions_of('room_lobby'),
  'room_lobby(p_room_id uuid, p_player_token text)',
  'room_lobby still exists in exactly one version'
);

-- Catalog: the thumbs and the question counters (S-11) ---------------------------------------------------------------

-- A thumb is in-progress state like the urn: unlogged, so no replica, logical decoding or backup holds one. The
-- counters are what stays of the game's questions, so they are logged.
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.round_reactions')),
  'u',
  'private.round_reactions is unlogged'
);
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.question_stats')),
  'p',
  'private.question_stats is logged'
);

-- No API role reaches them: only the round functions do.
select table_privs_are(
  'private', 'round_reactions', 'anon', array[]::name[], 'anon has no privilege on private.round_reactions'
);
select table_privs_are(
  'private', 'round_reactions', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.round_reactions'
);
select table_privs_are(
  'private', 'question_stats', 'anon', array[]::name[], 'anon has no privilege on private.question_stats'
);
select table_privs_are(
  'private', 'question_stats', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.question_stats'
);
select table_privs_are(
  'private', 'stats_excluded_hosts', 'anon', array[]::name[], 'anon has no privilege on private.stats_excluded_hosts'
);
select table_privs_are(
  'private', 'stats_excluded_hosts', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.stats_excluded_hosts'
);

select is(
  pg_temp.publication_of('round_reactions'), 'not published', 'private.round_reactions is not in supabase_realtime'
);
select is(
  pg_temp.publication_of('question_stats'), 'not published', 'private.question_stats is not in supabase_realtime'
);
select is(
  pg_temp.publication_of('stats_excluded_hosts'), 'not published',
  'private.stats_excluded_hosts is not in supabase_realtime'
);

-- A time next to a thumb would order the thumbs, and one next to a counter would date a game.
select is(
  pg_temp.order_columns('round_reactions'), 'none', 'private.round_reactions has no time, serial or identity column'
);
select is(
  pg_temp.order_columns('question_stats'), 'none', 'private.question_stats has no time, serial or identity column'
);
select is(
  pg_temp.order_columns('stats_excluded_hosts'), 'none',
  'private.stats_excluded_hosts has no time, serial or identity column'
);

-- The counters keep a question id and numbers, with no room, round or player; a thumb keeps its round, its player and
-- its direction, and nothing else.
select columns_are(
  'private', 'question_stats',
  array[
    'question_id', 'revealed', 'eligible', 'ballots', 'abstained', 'scored', 'scored_eligible', 'scored_votes',
    'scored_top', 'skipped', 'listed', 'removed', 'thumbs_up', 'thumbs_down'
  ],
  'private.question_stats has only the question id and its counters: no room, round or player'
);
select columns_are(
  'private', 'round_reactions', array['round_id', 'player_id', 'up'],
  'private.round_reactions has only round_id, player_id and up'
);
select columns_are(
  'private', 'stats_excluded_hosts', array['user_id'], 'private.stats_excluded_hosts has only user_id'
);

-- The thumb is every player's, guests included: a public endpoint for anon, with every check inside. The helpers run
-- only inside the round functions, as their caller.
select is(
  pg_temp.function_facts('public.react_round(uuid, integer, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'react_round runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('private.fold_reactions(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.fold_reactions runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.function_facts('private.counts_for_stats(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.counts_for_stats runs as its caller with an empty search_path, and no API role may call it'
);

-- A second version beside any of these would be a door its checks do not guard.
select is(
  pg_temp.versions_of('react_round'),
  'react_round(p_room_id uuid, p_round integer, p_reaction text, p_player_token text)',
  'react_round exists in exactly one version'
);
select is(
  pg_temp.private_versions_of('fold_reactions'),
  'fold_reactions(p_room_id uuid)',
  'private.fold_reactions exists in exactly one version'
);
select is(
  pg_temp.private_versions_of('counts_for_stats'),
  'counts_for_stats(p_room_id uuid)',
  'private.counts_for_stats exists in exactly one version'
);

-- Catalog: the co-host (S-07) ----------------------------------------------------------------------------------------

-- Oracle: PRD FR-003 and Access Control (only the host gives and takes the role, to a guest of the room) and
-- context/changes/co-host-role/plan.md, Faza 1 #1 and #3. The role is a column of players that only set_cohost writes:
-- no API role gets more on players than before, and the host's own row never holds the role.
select is(
  (
    select c.data_type || ' | nullable ' || c.is_nullable || ' | default ' || coalesce(c.column_default, 'none')
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'players' and c.column_name = 'cohost'
  ),
  'boolean | nullable NO | default false',
  'public.players.cohost is a boolean, not null, false by default'
);
select table_privs_are(
  'public', 'players', 'anon', array[]::name[], 'anon has no privilege on public.players'
);
select table_privs_are(
  'public', 'players', 'authenticated', array['SELECT']::name[],
  'authenticated only reads public.players: the co-host role changes only through set_cohost'
);

select isnt(pg_temp.open_room('cohost-check', array['Ola']), null, 'setup: a host opens a room and Ola joins');
-- Positive control: the same update on a guest's row passes, so the refusal below is the check's, not the statement's.
select is(
  pg_temp.owner_error(format(
    'update public.players set cohost = true where room_id = %L and user_id is null', pg_temp.room_of('cohost-check')
  )),
  'no error',
  'positive control of the check: a guest''s row may hold the co-host role'
);
select is(
  pg_temp.owner_error(format(
    'update public.players set cohost = true where room_id = %L and user_id is not null',
    pg_temp.room_of('cohost-check')
  )),
  '23514',
  'the host''s own row never holds the co-host role: the check refuses it even to the owner'
);

-- Giving and taking the role is the signed-in host's. The leader's check runs only inside the definer functions, as
-- their caller.
select is(
  pg_temp.function_facts('public.set_cohost(uuid, text, boolean)'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'set_cohost runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.function_facts('private.leader_refusal(uuid, uuid, text)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.leader_refusal runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.versions_of('set_cohost'),
  'set_cohost(p_room_id uuid, p_nick text, p_cohost boolean)',
  'set_cohost exists in exactly one version'
);
select is(
  pg_temp.private_versions_of('leader_refusal'),
  'leader_refusal(p_room_id uuid, p_host uuid, p_player_token text)',
  'private.leader_refusal exists in exactly one version'
);

-- Catalog: the player's colour (S-18) --------------------------------------------------------------------------------

-- Oracle: PRD FR-025 and context/archive/2026-10-31-player-color-choice/plan.md, Faza 1 #1 and #3. A colour is a number
-- of the game's palette of 20, required and with no default, so a way of adding a player that forgets it fails instead
-- of giving colour 0. Only the definer functions write it: the two table_privs_are of S-07 above still hold, so no API
-- role gets more on players than authenticated's select.
select is(
  (
    select c.data_type || ' | nullable ' || c.is_nullable || ' | default ' || coalesce(c.column_default, 'none')
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'players' and c.column_name = 'color'
  ),
  'smallint | nullable NO | default none',
  'public.players.color is a smallint, not null, with no default'
);

select isnt(pg_temp.open_room('color-check', array['Ola']), null, 'setup: a host opens a room and Ola joins');
-- Positive control: the same update with the palette's last colour passes, so the refusals below are the check's.
select is(
  pg_temp.owner_error(format(
    'update public.players set color = 19 where room_id = %L and user_id is null', pg_temp.room_of('color-check')
  )),
  'no error',
  'positive control of the check: a player''s colour may be 19, the palette''s last'
);
select is(
  pg_temp.owner_error(format(
    'update public.players set color = 20 where room_id = %L and user_id is null', pg_temp.room_of('color-check')
  )),
  '23514',
  'a colour past the palette (20) is refused by the check, even to the owner'
);
select is(
  pg_temp.owner_error(format(
    'update public.players set color = -1 where room_id = %L and user_id is null', pg_temp.room_of('color-check')
  )),
  '23514',
  'a colour below the palette (-1) is refused by the check, even to the owner'
);

-- A guest has no session: changing one's own colour is a public endpoint, with every check inside. The first free
-- colour runs only inside the definer functions that add a player, as their caller.
select is(
  pg_temp.function_facts('public.set_player_color(uuid, integer, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'set_player_color runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('private.free_color(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.free_color runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.versions_of('set_player_color'),
  'set_player_color(p_room_id uuid, p_color integer, p_player_token text)',
  'set_player_color exists in exactly one version'
);
select is(
  pg_temp.private_versions_of('free_color'),
  'free_color(p_room_id uuid)',
  'private.free_color exists in exactly one version'
);

-- The ways in, replaced by the same migration, keep their one version and their grants: creating a room is the
-- signed-in host's, joining is anyone's with a link. admit_latecomer's version and grants and room_lobby's version are
-- checked above (S-08, S-06); room_lobby's grants here.
select is(
  pg_temp.function_facts('public.create_room(text, text, text[], text[], boolean)'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'create_room still runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.function_facts('public.join_room(text, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'join_room still runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.room_lobby(uuid, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'room_lobby still runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.versions_of('create_room'),
  'create_room(p_nick text, p_link_token text, p_categories text[], p_adult_categories text[], '
    || 'p_confirm_close boolean)',
  'create_room still exists in exactly one version'
);
select is(
  pg_temp.versions_of('join_room'),
  'join_room(p_link_token text, p_nick text, p_player_token text)',
  'join_room still exists in exactly one version'
);

-- Catalog: removing a player (S-09) ----------------------------------------------------------------------------------

-- Oracle: PRD FR-004 and Access Control (the host or a co-host removes a player) and
-- context/changes/remove-player-new-link/plan.md, Faza 1 #1 and #3. A co-host is a guest with no session, so removing a
-- player is a public endpoint, like the leader's other moves, with every check inside. room_lobby, replaced by the same
-- migration with the new link_token, keeps its one version and its grants: both are checked above (S-06, S-18).
select is(
  pg_temp.function_facts('public.remove_player(uuid, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'remove_player runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.versions_of('remove_player'),
  'remove_player(p_room_id uuid, p_nick text, p_player_token text)',
  'remove_player exists in exactly one version'
);

-- Catalog: coming back without the cookie (S-04) ---------------------------------------------------------------------

-- Oracle: PRD US-01 and FR-011 and context/archive/2026-11-03-rejoin-after-refresh/plan.md, Faza 3 #1 and #2. The one
-- who asks has no session, so asking to come back is a public endpoint like request_join, with every check inside. A
-- request names its place in public.join_requests.player_id, a table no API role reaches (its grants, S-08, above), and
-- goes with the place when the player is removed. request_join, join_request_state, admit_latecomer, reject_latecomer
-- and room_lobby, replaced by the same migration, keep their one version and their grants: all checked above.
select is(
  pg_temp.function_facts('public.request_return(text, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'request_return runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.versions_of('request_return'),
  'request_return(p_link_token text, p_nick text, p_player_token text)',
  'request_return exists in exactly one version'
);
select is(
  (
    select c.data_type || ' | nullable ' || c.is_nullable
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'join_requests' and c.column_name = 'player_id'
  ),
  'uuid | nullable YES',
  'public.join_requests.player_id is a uuid, null for a latecomer''s request and for a trace'
);
select is(
  (
    select string_agg(
      case when c.confrelid = to_regclass('public.players') then 'public.players' else 'another table' end
        || ' on delete ' || c.confdeltype::text,
      ', '
    )
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = to_regclass('public.join_requests') and c.contype = 'f' and a.attname = 'player_id'
  ),
  'public.players on delete c',
  'public.join_requests.player_id references public.players, and removing the player deletes the request (cascade)'
);

-- Catalog: proposals of questions (S-10) -----------------------------------------------------------------------------

-- Oracle: PRD FR-013, FR-014 and FR-021 and context/archive/2026-11-04-guest-question-proposals/plan.md, Faza 1 #1, #2
-- and #5. A proposal is the one place where an author meets a text: unlogged, so the pair never reaches the WAL, a
-- replica or a backup, reached only through the functions, never published, with no time and no sequence. The scans of
-- schema private above hold it too, whatever it is called; these check it by name.
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.question_proposals')),
  'u',
  'private.question_proposals is unlogged'
);
select table_privs_are(
  'private', 'question_proposals', 'anon', array[]::name[], 'anon has no privilege on private.question_proposals'
);
select table_privs_are(
  'private', 'question_proposals', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.question_proposals'
);
select is(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = to_regclass('private.question_proposals')),
  true,
  'private.question_proposals has row level security on'
);
select is(
  pg_temp.publication_of('question_proposals'), 'not published',
  'private.question_proposals is not in supabase_realtime'
);
select is(
  pg_temp.order_columns('question_proposals'), 'none',
  'private.question_proposals has no time, serial or identity column'
);
select columns_are(
  'private', 'question_proposals', array['room_id', 'number', 'player_id', 'text'],
  'private.question_proposals has only room_id, number, player_id (the author) and text'
);

-- An approved question stays with the room for the game's creator (FR-021), and no author goes with it: the list knows
-- only that the entry came from a proposal.
select hasnt_column(
  'private', 'game_questions', 'player_id', 'private.game_questions has no column for the author of a proposal'
);
select columns_are(
  'private', 'game_questions', array['room_id', 'position', 'question_id', 'text', 'removed', 'proposed'],
  'private.game_questions has only the entry''s columns and proposed: nothing that names a player'
);
select is(
  (
    select c.data_type || ' | nullable ' || c.is_nullable || ' | default ' || coalesce(c.column_default, 'none')
    from information_schema.columns c
    where c.table_schema = 'private' and c.table_name = 'game_questions' and c.column_name = 'proposed'
  ),
  'boolean | nullable NO | default false',
  'private.game_questions.proposed is a boolean, not null, false by default'
);

-- A guest has no session, and neither has a co-host: proposing and the leader's answers are public endpoints, with
-- every check inside. The limit and the replaced helpers run only inside the definer functions and the cron job.
select is(
  pg_temp.function_facts('public.propose_question(uuid, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'propose_question runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.approve_proposal(uuid, integer, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'approve_proposal runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.reject_proposal(uuid, integer, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'reject_proposal runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('private.proposals_left(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.proposals_left runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.function_facts('private.open_next_round(uuid, integer, text[])'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.open_next_round, replaced by the same migration, keeps its owner and no API role may call it'
);
select is(
  pg_temp.function_facts('private.drop_round_state(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.drop_round_state, replaced by the same migration, keeps its owner and no API role may call it'
);
select is(
  pg_temp.function_facts('private.close_stale_games()'),
  'security definer | owner postgres | search_path="" | execute: nobody',
  'private.close_stale_games, replaced by the same migration, stays a definer function no API role may call'
);
select is(
  pg_temp.versions_of('propose_question'),
  'propose_question(p_room_id uuid, p_text text, p_player_token text)',
  'propose_question exists in exactly one version'
);
select is(
  pg_temp.versions_of('approve_proposal'),
  'approve_proposal(p_room_id uuid, p_number integer, p_player_token text)',
  'approve_proposal exists in exactly one version'
);
select is(
  pg_temp.versions_of('reject_proposal'),
  'reject_proposal(p_room_id uuid, p_number integer, p_player_token text)',
  'reject_proposal exists in exactly one version'
);
select is(
  pg_temp.private_versions_of('proposals_left'),
  'proposals_left(p_player_id uuid)',
  'private.proposals_left exists in exactly one version'
);

-- Catalog: the length of a game (game-length) ------------------------------------------------------------------------

-- Oracle: context/archive/2026-11-07-game-length/plan.md, Faza 1 #1-#3 and #6, and Karol's decisions at its top. The
-- questions added with "Jeszcze 5 pytań" are a column of the room, 0 for a new one, bounded by a check, that no API
-- role writes: authenticated keeps only the select on public.rooms of *_first_live_round.sql, and only more_questions
-- changes it.
select is(
  (
    select c.data_type || ' | nullable ' || c.is_nullable || ' | default ' || coalesce(c.column_default, 'none')
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'rooms' and c.column_name = 'extra_questions'
  ),
  'integer | nullable NO | default 0',
  'public.rooms.extra_questions is an integer, not null, 0 by default'
);

select isnt(pg_temp.open_room('length-check', array[]::text[]), null, 'setup: a host opens a room with no guests');
-- Positive control: the same update with the check's highest number passes, so the refusals below are the check's.
select is(
  pg_temp.owner_error(format(
    'update public.rooms set extra_questions = 1000 where id = %L', pg_temp.room_of('length-check')
  )),
  'no error',
  'positive control of the check: a room may hold 1000 questions added'
);
select is(
  pg_temp.owner_error(format(
    'update public.rooms set extra_questions = 1001 where id = %L', pg_temp.room_of('length-check')
  )),
  '23514',
  'more than 1000 questions added (1001) are refused by the check, even to the owner'
);
select is(
  pg_temp.owner_error(format(
    'update public.rooms set extra_questions = -1 where id = %L', pg_temp.room_of('length-check')
  )),
  '23514',
  'fewer than 0 questions added (-1) are refused by the check, even to the owner'
);

-- A co-host is a guest with no session, so "Jeszcze 5 pytań" is a public endpoint like the leader's other moves, with
-- every check inside. The number and the candidates run only inside the definer functions, as their caller.
select is(
  pg_temp.function_facts('public.more_questions(uuid, integer, text[], text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'more_questions runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.versions_of('more_questions'),
  'more_questions(p_room_id uuid, p_round integer, p_candidates text[], p_player_token text)',
  'more_questions exists in exactly one version'
);
select is(
  pg_temp.function_facts('private.question_count(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.question_count runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.function_facts('private.unplayed_candidates(uuid, text[])'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.unplayed_candidates runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.private_versions_of('question_count'),
  'question_count(p_room_id uuid)',
  'private.question_count exists in exactly one version'
);
select is(
  pg_temp.private_versions_of('unplayed_candidates'),
  'unplayed_candidates(p_room_id uuid, p_candidates text[])',
  'private.unplayed_candidates exists in exactly one version'
);
-- room_lobby and private.open_next_round, replaced by the same migration, keep their owner and grants (room_lobby's
-- version, owner and grants and open_next_round's owner and grants are checked above: S-06, S-18, S-10); a second
-- version of the stop would be a way around it.
select is(
  pg_temp.private_versions_of('open_next_round'),
  'open_next_round(p_room_id uuid, p_number integer, p_candidates text[])',
  'private.open_next_round still exists in exactly one version'
);

-- Catalog: the host's games (S-13) -----------------------------------------------------------------------------------

-- Oracle: PRD FR-019 and Access Control (the host has a minimal list of its games and the right to delete its data; a
-- co-host has no host's panel) and context/archive/2026-11-10-host-game-history/plan.md, Faza 1 #1 and #3. The list and
-- the deletion are the signed-in host's, with the host checked inside. join_request_state, replaced by the same
-- migration with the state gone, keeps its one version and its grants: both are checked above (S-08).
select is(
  pg_temp.function_facts('public.host_games()'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'host_games runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.function_facts('public.delete_game(uuid)'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'delete_game runs as postgres with an empty search_path, for authenticated only'
);
select is(pg_temp.versions_of('host_games'), 'host_games()', 'host_games exists in exactly one version');
select is(
  pg_temp.versions_of('delete_game'), 'delete_game(p_room_id uuid)', 'delete_game exists in exactly one version'
);
-- S-26: the history of an ended game is the signed-in host's too, with the host checked inside (PRD FR-030 and Access
-- Control; context/changes/game-history-details/plan.md, Faza 1 #1 and #3).
select is(
  pg_temp.function_facts('public.game_history(uuid)'),
  'security definer | owner postgres | search_path="" | execute: authenticated',
  'game_history runs as postgres with an empty search_path, for authenticated only'
);
select is(
  pg_temp.versions_of('game_history'), 'game_history(p_room_id uuid)', 'game_history exists in exactly one version'
);

-- Catalog: the shared question base (S-17) --------------------------------------------------------------------------

-- Oracle: PRD FR-005 and context/archive/2026-11-13-question-pool-in-db/plan.md, Faza 1 #1 and #5 (Karol's decision W-A
-- at its top). The database's copy of the shared question base, each question's id, category and 18+ mark, is read only
-- by functions: row level security on, and no API role holds anything on it. The scans of schema private above hold it
-- too. A snapshot migration fills it; how many rows it must hold is the unit test's
-- (tests/unit/question-base-snapshot.test.ts), which reads src/data/questions.ts, so here only that it is filled and
-- that every row has the formats of that file.
select ok(to_regclass('private.question_base') is not null, 'private.question_base exists');
select is(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = to_regclass('private.question_base')),
  true,
  'private.question_base has row level security on'
);
select table_privs_are(
  'private', 'question_base', 'anon', array[]::name[], 'anon has no privilege on private.question_base'
);
select table_privs_are(
  'private', 'question_base', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.question_base'
);
select is(
  pg_temp.question_base_rows('filled'), 'filled', 'the snapshot migration filled private.question_base'
);
select is(
  pg_temp.question_base_rows('format'), 'none',
  'every row of private.question_base has a question id <category-id>-<NNN> and a category id'
);

-- Oracle: context/archive/2026-11-13-question-pool-in-db/plan.md, Faza 2 #1 and #3. The host's choice is one function
-- no API role calls, run inside the definer functions as their caller. The functions that check it, replaced by the
-- same migration with the same signatures, keep their one version; their owners and grants, and
-- private.unplayed_candidates' version, are checked above (S-06, S-07, S-18, game-length). A second version beside one
-- of them would be a door the check does not guard.
select is(
  pg_temp.function_facts('private.picked_candidates(uuid, text[])'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.picked_candidates runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.versions_of('start_game'),
  'start_game(p_room_id uuid, p_question_id text, p_player_token text, p_candidates text[])',
  'start_game, replaced by S-17 and S-20, still exists in exactly one version'
);
select is(
  pg_temp.versions_of('open_question_list'),
  'open_question_list(p_room_id uuid, p_candidates text[])',
  'open_question_list, replaced by S-17, still exists in exactly one version'
);
select is(
  pg_temp.versions_of('draw_list_question'),
  'draw_list_question(p_room_id uuid, p_candidates text[])',
  'draw_list_question, replaced by S-17, still exists in exactly one version'
);
select is(
  pg_temp.versions_of('create_room'),
  'create_room(p_nick text, p_link_token text, p_categories text[], p_adult_categories text[], '
    || 'p_confirm_close boolean)',
  'create_room, replaced by S-17, still exists in exactly one version'
);

-- Catalog: the players' channel key (players-only-live-channel) ------------------------------------------------------

-- Oracle: context/archive/2026-11-14-players-only-live-channel/plan.md, Faza 1 #1 and #3, and its Desired End State.
-- The topic of a room's emotes is a column of the room: text, required, made by its default as create_room makes the
-- link code (16 random bytes of gen_random_bytes, base64url without padding), and bounded by a check of that format. A
-- volatile default, so every room gets a key of its own. No API role gets more on public.rooms than before:
-- authenticated keeps the select of *_first_live_round.sql, and only remove_player writes the key. room_lobby and
-- remove_player, replaced by the same migration with the same signatures, keep their one version and their grants: both
-- are checked above (S-06, S-09, S-18).
select is(
  (
    -- The default as written in the diagnostics when it is another one.
    select c.data_type || ' | nullable ' || c.is_nullable || ' | default '
      || case
           when c.column_default like '%gen_random_bytes(16)%base64%' then 'from gen_random_bytes(16) in base64'
           else coalesce(c.column_default, 'none')
         end
    from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = 'rooms' and c.column_name = 'channel_key'
  ),
  'text | nullable NO | default from gen_random_bytes(16) in base64',
  'public.rooms.channel_key is a text, not null, made by default from gen_random_bytes(16) in base64'
);

select isnt(pg_temp.open_room('key-first', array[]::text[]), null, 'setup: a host opens a room with no guests');
select isnt(pg_temp.open_room('key-second', array[]::text[]), null, 'setup: another host opens a room with no guests');
select is(
  pg_temp.channel_keys('key-first', 'key-second'),
  '2 rooms, 2 keys, 2 of the format',
  'two rooms opened through create_room get two different keys, each of 22 base64url characters'
);

-- Positive control: the same update with a key of the format passes, so the refusals below are the check's.
select is(
  pg_temp.owner_error(format(
    'update public.rooms set channel_key = %L where id = %L', 'Aa0_-Aa0_-Aa0_-Aa0_-Aa', pg_temp.room_of('key-first')
  )),
  'no error',
  'positive control of the check: a room''s key may be any 22 base64url characters, - and _ included'
);
select is(
  pg_temp.owner_error(format(
    'update public.rooms set channel_key = %L where id = %L', 'Aa0_-Aa0_-Aa0_-Aa0_-A', pg_temp.room_of('key-first')
  )),
  '23514',
  'a key of 21 characters is refused by the check, even to the owner'
);
select is(
  pg_temp.owner_error(format(
    'update public.rooms set channel_key = %L where id = %L', 'Aa0+/Aa0+/Aa0+/Aa0+/Aa', pg_temp.room_of('key-first')
  )),
  '23514',
  'a key of 22 characters with + and / (base64, not base64url) is refused by the check, even to the owner'
);

-- Catalog: the order of the draw (S-20) -------------------------------------------------------------------------------

-- Oracle: context/archive/2026-11-15-no-recent-repeats/plan.md, Faza 1 #1 and #4. The order of the draw is one function
-- no API role calls, run inside the definer functions as their caller, as private.picked_candidates is. start_game,
-- with p_candidates since S-20, keeps one version and its owner and grants (checked above: the positive control, S-06
-- and S-17); open_question_list, draw_list_question and private.unplayed_candidates, replaced by the same migration
-- with the same signatures, keep theirs (S-06, S-17, game-length).
select is(
  pg_temp.function_facts('private.ordered_candidates(uuid, text[])'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.ordered_candidates runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.private_versions_of('ordered_candidates'),
  'ordered_candidates(p_room_id uuid, p_candidates text[])',
  'private.ordered_candidates exists in exactly one version'
);

-- Catalog: the vote to remove a player (S-31) -------------------------------------------------------------------------

-- Oracle: PRD FR-032 and the NFR of the anonymous vote to remove a player, and context/changes/removal-vote/plan.md,
-- Faza 1 #1 and #3 (decision 6). private.removal_backers is the one pair of a voter and a target the game keeps, and
-- only while the vote runs: like the urn, unlogged, so the pair never reaches the WAL, a replica or a backup, reached
-- only through the functions, never published, with no time and no sequence, and with no foreign key to
-- public.players, whose check would lock the voter's row. The vote and the pauses name only their target. The scans of
-- schema private above hold the three tables too, whatever they are called; these check them by name.
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.removal_votes')),
  'u',
  'private.removal_votes is unlogged'
);
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.removal_backers')),
  'u',
  'private.removal_backers is unlogged'
);
select is(
  (select c.relpersistence::text from pg_catalog.pg_class c where c.oid = to_regclass('private.removal_pauses')),
  'u',
  'private.removal_pauses is unlogged'
);
select table_privs_are(
  'private', 'removal_votes', 'anon', array[]::name[], 'anon has no privilege on private.removal_votes'
);
select table_privs_are(
  'private', 'removal_votes', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.removal_votes'
);
select table_privs_are(
  'private', 'removal_backers', 'anon', array[]::name[], 'anon has no privilege on private.removal_backers'
);
select table_privs_are(
  'private', 'removal_backers', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.removal_backers'
);
select table_privs_are(
  'private', 'removal_pauses', 'anon', array[]::name[], 'anon has no privilege on private.removal_pauses'
);
select table_privs_are(
  'private', 'removal_pauses', 'authenticated', array[]::name[],
  'authenticated has no privilege on private.removal_pauses'
);
select is(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = to_regclass('private.removal_votes')),
  true,
  'private.removal_votes has row level security on'
);
select is(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = to_regclass('private.removal_backers')),
  true,
  'private.removal_backers has row level security on'
);
select is(
  (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = to_regclass('private.removal_pauses')),
  true,
  'private.removal_pauses has row level security on'
);
select columns_are(
  'private', 'removal_votes', array['room_id', 'player_id', 'opened_round'],
  'private.removal_votes has only room_id, player_id (the target) and opened_round: nobody who opened it'
);
select columns_are(
  'private', 'removal_backers', array['room_id', 'player_id'],
  'private.removal_backers has only room_id and player_id (who gave "Za"): no target, no time, no order'
);
select columns_are(
  'private', 'removal_pauses', array['room_id', 'player_id', 'free_from'],
  'private.removal_pauses has only room_id, player_id (the target) and free_from: no voter'
);
select is(
  (
    select coalesce(
      string_agg(t.relnamespace::regnamespace::text || '.' || t.relname, ', ' order by t.relname),
      'none'
    )
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_class t on t.oid = k.confrelid
    where k.conrelid = to_regclass('private.removal_backers') and k.contype = 'f'
  ),
  'private.removal_votes',
  'private.removal_backers has one foreign key, to private.removal_votes, and none to public.players'
);

-- A guest has no session, and neither has a co-host: "Za" and "Cofnij" are every player's, so they are public
-- endpoints, with every check inside. remove_player, private.open_next_round, private.drop_round_state,
-- private.close_stale_games and room_lobby, replaced by the same migration with the same signatures, keep their owners
-- and grants (checked above: S-09, S-10, S-06 and S-18). The helpers run only inside the definer functions.
select is(
  pg_temp.function_facts('public.vote_to_remove(uuid, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'vote_to_remove runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.function_facts('public.withdraw_removal_vote(uuid, text, text)'),
  'security definer | owner postgres | search_path="" | execute: anon, authenticated',
  'withdraw_removal_vote runs as postgres with an empty search_path, for anon and authenticated'
);
select is(
  pg_temp.versions_of('vote_to_remove'),
  'vote_to_remove(p_room_id uuid, p_nick text, p_player_token text)',
  'vote_to_remove exists in exactly one version'
);
select is(
  pg_temp.versions_of('withdraw_removal_vote'),
  'withdraw_removal_vote(p_room_id uuid, p_nick text, p_player_token text)',
  'withdraw_removal_vote exists in exactly one version'
);
select is(
  pg_temp.function_facts('private.removal_needed(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.removal_needed runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.function_facts('private.current_round_number(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.current_round_number runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.function_facts('private.settle_removal_vote(uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.settle_removal_vote runs as its caller with an empty search_path, and no API role may call it'
);
select is(
  pg_temp.function_facts('private.remove_from_room(uuid, uuid)'),
  'security invoker | owner postgres | search_path="" | execute: nobody',
  'private.remove_from_room runs as its caller with an empty search_path, and no API role may call it'
);

-- The scenarios' own question ids (S-17) -----------------------------------------------------------------------------

-- The rule in the header: every pgtap-<scenario>-NNN id a scenario below plays becomes a question of na-co-dzien with
-- no 18+ mark, until the rollback. pgtap-outside-001, the id of risk 8 of S-11 at the end, is not among them.
select lives_ok(
  $sql$
    insert into private.question_base (question_id, category, adult)
    select q.id, 'na-co-dzien', false
    from unnest(array[
      'pgtap-thumbs-001', 'pgtap-thumbs-002',
      'pgtap-removed-001',
      'pgtap-new-001',
      'pgtap-stale-001',
      'pgtap-last-001',
      'pgtap-more-001', 'pgtap-more-002', 'pgtap-more-003',
      'pgtap-skip-001', 'pgtap-skip-002',
      'pgtap-list-001', 'pgtap-list-002', 'pgtap-list-003', 'pgtap-list-004', 'pgtap-list-005',
      'pgtap-lobby-001', 'pgtap-lobby-002',
      'pgtap-excluded-001', 'pgtap-excluded-002', 'pgtap-excluded-003', 'pgtap-excluded-004',
      'pgtap-deleted-001', 'pgtap-deleted-002', 'pgtap-deleted-003', 'pgtap-deleted-009',
      'pgtap-repeat-001', 'pgtap-repeat-002', 'pgtap-repeat-003', 'pgtap-repeat-004', 'pgtap-repeat-005',
      'pgtap-repeat-006'
    ]) as q (id)
  $sql$,
  'setup: the scenarios'' own question ids are questions of na-co-dzien in private.question_base until the rollback'
);

-- A round played to the reveal leaves only counts -------------------------------------------------------------------

-- Host, Ola and Bartek: the third vote reveals the round by itself.
select isnt(
  pg_temp.open_room('revealed', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.host_starts('revealed'), 'ok', 'start_game as the host starts the round');
select is(pg_temp.guest_votes('revealed', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola is accepted');
select is(pg_temp.guest_votes('revealed', 'Bartek', null, 1), 'ok', 'cast_vote as Bartek, an abstention, is accepted');
select is(pg_temp.urn_rows('round_voters', 'revealed'), '2', 'mid-round, private.round_voters lists the 2 voters');
select is(pg_temp.host_votes('revealed', 'Ola', 1), 'ok', 'cast_vote as the host, the last of 3, is accepted');
select is(pg_temp.round_phase('revealed', 1), 'revealed', 'the last vote revealed the round');
select is(pg_temp.urn_rows('ballot_boxes', 'revealed'), '0', 'after the reveal, no private.ballot_boxes row is left');
select is(pg_temp.urn_rows('round_voters', 'revealed'), '0', 'after the reveal, no private.round_voters row is left');

-- A round abandoned by "Nowa gra" leaves nothing ---------------------------------------------------------------------

select isnt(
  pg_temp.open_room('abandoned', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.host_starts('abandoned'), 'ok', 'start_game as the host starts the round to abandon');
select is(pg_temp.guest_votes('abandoned', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola is accepted');
select is(pg_temp.urn_rows('round_voters', 'abandoned'), '1', 'before Nowa gra, private.round_voters holds the vote');
-- S-08: a latecomer waiting and one turned away when the room closes; both requests go with it.
select is(
  pg_temp.latecomers_ask('abandoned'), 'ok', 'setup: Kuba asks to join, Wiktor asks and the host turns him away'
);
select is(
  pg_temp.join_request_rows('abandoned'), 'pending 1, rejected 1',
  'before Nowa gra, public.join_requests holds a pending and a rejected request of the room'
);
select is(
  pg_temp.host_opens_new_room('abandoned'), 'ok', 'setup: Nowa gra with confirmation closes the room mid-round'
);
select is(pg_temp.urn_rows('ballot_boxes', 'abandoned'), '0', 'after Nowa gra, no private.ballot_boxes row is left');
select is(pg_temp.urn_rows('round_voters', 'abandoned'), '0', 'after Nowa gra, no private.round_voters row is left');
select is(
  pg_temp.join_request_rows('abandoned'), 'none', 'after Nowa gra, no public.join_requests row of the room is left'
);

-- The game's question list stays with its closed room (S-06) ---------------------------------------------------------

-- Karol's decision in the plan: own questions and removals stay for S-11 and for the game's creator (FR-021), so
-- closing the room keeps its list whole; it goes only with the room itself. A list holds no voter and no count.
select isnt(pg_temp.open_room('listed', array[]::text[]), null, 'setup: a host opens a room with no guests');
select is(
  pg_temp.host_reviews_list('listed'), 'ok',
  'setup: the host opens the list of 15, removes position 2 and adds an own question'
);
select is(
  pg_temp.list_rows('listed'), '16 rows, 1 removed, 1 own',
  'before Nowa gra, private.game_questions holds the room''s list: 16 rows, 1 removed, 1 own'
);
select is(pg_temp.host_opens_new_room('listed'), 'ok', 'setup: Nowa gra closes the room in the lobby');
select is(pg_temp.room_status('listed'), 'closed', 'Nowa gra closed the room with the list');
select is(
  pg_temp.list_rows('listed'), '16 rows, 1 removed, 1 own',
  'after Nowa gra, private.game_questions keeps the closed room''s list: 16 rows, 1 removed, 1 own'
);

-- A round skipped while voting keeps nothing of its votes -------------------------------------------------------

-- D3: the skipped round stays as a row in phase skipped, with no urn and no count; the next round opens with its own
-- empty urn, so only round 2's rows are counted.
select isnt(pg_temp.open_room('skipped', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join');
select is(pg_temp.host_starts('skipped'), 'ok', 'start_game as the host starts the evening with a skip');
select is(pg_temp.host_reveals('skipped', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(
  pg_temp.host_next('skipped', 1, array['na-co-dzien-001', 'na-co-dzien-002']), 'ok',
  'next_round as the host opens round 2'
);
select is(pg_temp.guest_votes('skipped', 'Ola', 'Bartek', 2), 'ok', 'cast_vote as Ola in round 2 is accepted');
select is(
  pg_temp.urn_rows('round_voters', 'skipped', 2), '1', 'before the skip, private.round_voters of round 2 holds the vote'
);
select is(
  pg_temp.host_skips('skipped', 2, array['na-co-dzien-001', 'na-co-dzien-002', 'na-co-dzien-003']), 'ok',
  'skip_round as the host skips round 2 while it is voting'
);
select is(pg_temp.round_phase('skipped', 2), 'skipped', 'the skipped round stays as a row in phase skipped');
select is(
  pg_temp.urn_rows('ballot_boxes', 'skipped', 2), '0', 'after the skip, no private.ballot_boxes row of round 2 is left'
);
select is(
  pg_temp.urn_rows('round_voters', 'skipped', 2), '0', 'after the skip, no private.round_voters row of round 2 is left'
);
select is(
  pg_temp.round_counts('skipped', 2), 'abstained none | ballots none | results 0',
  'the skipped round keeps no count: no abstentions, no ballots, no results'
);

-- A game ended while a round is voting keeps nothing of that round ---------------------------------------------------

-- D4: "Zakończ grę" closes the room and drops the urn of the round in progress, as "Nowa gra" does.
select isnt(pg_temp.open_room('ended', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join');
select is(pg_temp.host_starts('ended'), 'ok', 'start_game as the host starts the evening to end');
select is(pg_temp.host_reveals('ended', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(
  pg_temp.host_next('ended', 1, array['na-co-dzien-001', 'na-co-dzien-002']), 'ok',
  'next_round as the host opens round 2'
);
select is(pg_temp.guest_votes('ended', 'Ola', 'Bartek', 2), 'ok', 'cast_vote as Ola in round 2 is accepted');
select is(
  pg_temp.urn_rows('round_voters', 'ended', 2), '1', 'before the end, private.round_voters of round 2 holds the vote'
);
select is(
  pg_temp.latecomers_ask('ended'), 'ok', 'setup: Kuba asks to join, Wiktor asks and the host turns him away'
);
select is(
  pg_temp.join_request_rows('ended'), 'pending 1, rejected 1',
  'before the end, public.join_requests holds a pending and a rejected request of the room'
);
select is(pg_temp.host_ends('ended'), 'ok', 'end_game as the host ends the game while round 2 is voting');
select is(pg_temp.room_status('ended'), 'closed', 'end_game closes the room');
select is(
  pg_temp.urn_rows('ballot_boxes', 'ended', 2), '0', 'after the end, no private.ballot_boxes row of round 2 is left'
);
select is(
  pg_temp.urn_rows('round_voters', 'ended', 2), '0', 'after the end, no private.round_voters row of round 2 is left'
);
select is(
  pg_temp.round_counts('ended', 2), 'abstained none | ballots none | results 0',
  'the round ended without a reveal keeps no count'
);
select is(
  pg_temp.join_request_rows('ended'), 'none', 'after the end, no public.join_requests row of the room is left'
);

-- A round revealed by removing a player keeps nothing of its urn (S-09) ---------------------------------------------

-- Decision 1 of context/changes/remove-player-new-link/research.md: a round still waiting for a removed player who has
-- not voted stops waiting, so removing the last one reveals it, and that end of a round, like every other one, leaves
-- no urn (N2, context/domain/02-invariant-aggregate-refactor.md). Host, Ola, Bartek and Kuba: everyone but Kuba votes,
-- then the host removes him. Oracle written out from the votes: Ola for Bartek, Bartek abstains, the host for Ola; Kuba,
-- gone, is not in the result.
select isnt(
  pg_temp.open_room('removed', array['Ola', 'Bartek', 'Kuba']), null, 'setup: a host opens a room and 3 guests join'
);
select is(pg_temp.host_starts('removed'), 'ok', 'start_game as the host starts the round to remove Kuba from');
select is(pg_temp.guest_votes('removed', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola is accepted');
select is(pg_temp.guest_votes('removed', 'Bartek', null, 1), 'ok', 'cast_vote as Bartek, an abstention, is accepted');
select is(pg_temp.host_votes('removed', 'Ola', 1), 'ok', 'cast_vote as the host, the third of 4, is accepted');
select is(
  pg_temp.urn_rows('round_voters', 'removed', 1), '3',
  'before the removal, private.round_voters of round 1 lists the 3 voters'
);
select is(
  pg_temp.host_removes('removed', 'Kuba'), 'ok',
  'remove_player as the host removes Kuba, the only one who has not voted'
);
select is(pg_temp.round_phase('removed', 1), 'revealed', 'removing Kuba revealed the round');
select is(
  pg_temp.urn_rows('ballot_boxes', 'removed', 1), '0',
  'after the reveal by the removal, no private.ballot_boxes row of round 1 is left'
);
select is(
  pg_temp.urn_rows('round_voters', 'removed', 1), '0',
  'after the reveal by the removal, no private.round_voters row of round 1 is left'
);
select is(
  pg_temp.results_of('removed', 1),
  'Bartek 1, Host 0, Ola 1 | abstained 1 | ballots 3',
  'the reveal by the removal counts the 3 ballots cast, and Kuba, removed, is not in the result'
);

-- Coming back moves a place's one token and leaves one trace, which goes with the room (S-04) -----------------------

-- Oracle: context/archive/2026-11-03-rejoin-after-refresh/plan.md, Faza 3 #1 (Critical Implementation Details:
-- "Przepięcie miejsca"). "Wpuść" for a request to come back moves the place to the request's token in one move: the
-- place keeps one row in public.player_secrets, the request is deleted, and the old token stays only as a trace (status
-- moved) that names no place. The place's vote stays where it was, in the urn, under the same player. Every closing of
-- the room deletes the trace with its other requests (private.drop_round_state).
select isnt(
  pg_temp.open_room('returned', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.host_starts('returned'), 'ok', 'start_game as the host starts the game Ola comes back to');
select is(pg_temp.guest_votes('returned', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola before she comes back');
select is(
  pg_temp.secret_rows('returned'), '2', 'before Ola comes back, public.player_secrets holds one token per guest'
);
select is(
  pg_temp.guest_asks_to_return('returned', 'Ola'), 'ok', 'request_return as Ola on a new browser is accepted'
);
select is(pg_temp.join_request_rows('returned'), 'pending 1', 'Ola''s request to come back waits');
select is(pg_temp.host_lets_in('returned', 'Ola'), 'ok', 'admit_latecomer as the host lets Ola back');
select is(
  pg_temp.secret_rows('returned'), '2',
  'after Ola came back, public.player_secrets still holds one token per guest: her place moved, none was added'
);
select is(
  pg_temp.join_request_rows('returned'), 'moved 1',
  'after Wpuść the request is gone, and only the old token''s trace is left'
);
select is(
  pg_temp.urn_rows('round_voters', 'returned', 1), '1',
  'Ola''s vote stays in private.round_voters of round 1: the place moved, the vote did not'
);
-- Positive control: a trace with no place passes, so the refusal below is the check's, not the statement's.
select is(
  pg_temp.owner_error(format(
    'insert into public.join_requests (room_id, nick, token_hash, status) '
      || 'values (%L, %L, sha256(convert_to(gen_random_uuid()::text, %L)), %L)',
    pg_temp.room_of('returned'), 'Ola', 'UTF8', 'moved'
  )),
  'no error',
  'positive control of the check: a trace that names no place may be written'
);
select is(
  pg_temp.owner_error(format(
    'insert into public.join_requests (room_id, nick, token_hash, status, player_id) '
      || 'select p.room_id, p.nick, sha256(convert_to(gen_random_uuid()::text, %L)), %L, p.id '
      || 'from public.players p where p.room_id = %L and p.user_id is null',
    'UTF8', 'moved', pg_temp.room_of('returned')
  )),
  '23514',
  'a trace never names a place: the check refuses it even to the owner'
);
select is(pg_temp.host_ends('returned'), 'ok', 'end_game as the host ends the game Ola came back to');
select is(
  pg_temp.join_request_rows('returned'), 'none',
  'after the end, no public.join_requests row of the room is left, the trace included'
);

-- A crash mid-round loses the votes cast before it, and only those -------------------------------------------------

-- The urn is unlogged, so a crash empties it while the logged round stays in voting. The votes cast before the crash
-- are lost and their voters may vote again (D1, plan Migration Notes); every vote after it must count. Oracle written
-- out from the votes after the crash: Ola for Bartek, Bartek abstains, the host for Ola.
select isnt(
  pg_temp.open_room('crashed', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.host_starts('crashed'), 'ok', 'start_game as the host starts the round to crash');
select is(pg_temp.guest_votes('crashed', 'Ola', 'Ola', 1), 'ok', 'cast_vote as Ola before the crash is accepted');
select is(pg_temp.crash_urn('crashed'), 'emptied', 'setup: a crash empties the urn of the round in progress');
select is(
  pg_temp.guest_votes('crashed', 'Ola', 'Bartek', 1), 'ok', 'after the crash, Ola, whose vote it lost, votes again'
);
select is(pg_temp.guest_votes('crashed', 'Bartek', null, 1), 'ok', 'after the crash, Bartek abstains');
select is(pg_temp.host_votes('crashed', 'Ola', 1), 'ok', 'after the crash, the host votes, the last of 3');
select is(pg_temp.round_phase('crashed', 1), 'revealed', 'the last vote after the crash revealed the round');
select is(
  pg_temp.results_of('crashed', 1),
  'Bartek 1, Host 0, Ola 1 | abstained 1 | ballots 3',
  'the reveal after a crash counts every vote cast after it'
);

-- The hourly sweep closes games started over 12 hours ago, and only those -------------------------------------------

-- Called directly: the schedule is checked by its row in cron.job, not by waiting for it.
select isnt(pg_temp.open_room('stale', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join');
select is(pg_temp.host_starts('stale'), 'ok', 'start_game as the host starts the stale game');
select is(pg_temp.guest_votes('stale', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola in the stale game is accepted');
select is(
  pg_temp.latecomers_ask('stale'), 'ok', 'setup: Kuba asks to join the stale game, Wiktor asks and is turned away'
);
select lives_ok(
  format(
    'update public.rooms set started_at = now() - interval %L where id = %L', '13 hours', pg_temp.room_of('stale')
  ),
  'setup: the stale game started 13 hours ago (rooms.started_at)'
);

select isnt(pg_temp.open_room('fresh', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join');
select is(pg_temp.host_starts('fresh'), 'ok', 'start_game as the host starts a game now');
select is(pg_temp.guest_votes('fresh', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola in the fresh game is accepted');

-- The clock runs from the start of the game, not from the room: an old lobby is not a stale game.
select isnt(pg_temp.open_room('old-lobby', array[]::text[]), null, 'setup: a host opens a room with no guests');
update public.rooms set created_at = now() - interval '13 hours' where id = pg_temp.room_of('old-lobby');

-- S-03: an evening abandoned in its second round, whose urn only a sweep that reads every round of the room drops.
select isnt(
  pg_temp.open_room('stale-round-2', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.host_starts('stale-round-2'), 'ok', 'start_game as the host starts the stale evening');
select is(pg_temp.host_reveals('stale-round-2', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(
  pg_temp.host_next('stale-round-2', 1, array['na-co-dzien-001', 'na-co-dzien-002']), 'ok',
  'next_round as the host opens round 2 of the stale evening'
);
select is(
  pg_temp.guest_votes('stale-round-2', 'Ola', 'Bartek', 2), 'ok',
  'cast_vote as Ola in round 2 of the stale evening is accepted'
);
select lives_ok(
  format(
    'update public.rooms set started_at = now() - interval %L where id = %L',
    '13 hours', pg_temp.room_of('stale-round-2')
  ),
  'setup: the stale evening started 13 hours ago (rooms.started_at)'
);

select is(pg_temp.urn_rows('round_voters', 'stale'), '1', 'before the sweep, the stale game holds its vote');
select is(
  pg_temp.urn_rows('round_voters', 'stale-round-2', 2), '1',
  'before the sweep, round 2 of the stale evening holds its vote'
);
select is(
  pg_temp.join_request_rows('stale'), 'pending 1, rejected 1',
  'before the sweep, public.join_requests holds a pending and a rejected request of the stale game'
);
select lives_ok('select private.close_stale_games()', 'private.close_stale_games() runs as the owner');

select is(pg_temp.room_status('stale'), 'closed', 'the sweep closes a game started 13 hours ago');
select is(pg_temp.urn_rows('ballot_boxes', 'stale'), '0', 'the sweep leaves no private.ballot_boxes row of it');
select is(pg_temp.urn_rows('round_voters', 'stale'), '0', 'the sweep leaves no private.round_voters row of it');
select is(pg_temp.join_request_rows('stale'), 'none', 'the sweep leaves no public.join_requests row of it');
select is(
  pg_temp.urn_rows('ballot_boxes', 'stale-round-2', 2), '0',
  'the sweep leaves no private.ballot_boxes row of the stale evening''s round 2'
);
select is(
  pg_temp.urn_rows('round_voters', 'stale-round-2', 2), '0',
  'the sweep leaves no private.round_voters row of the stale evening''s round 2'
);

select is(pg_temp.room_status('fresh'), 'playing', 'the sweep leaves a game started now in play');
select is(pg_temp.urn_rows('ballot_boxes', 'fresh'), '1', 'the sweep leaves the urn of a game started now');
select is(pg_temp.urn_rows('round_voters', 'fresh'), '1', 'the sweep leaves the voters of a game started now');

-- Needs the sweep itself: without it, an untouched lobby would prove nothing.
select ok(
  to_regprocedure('private.close_stale_games()') is not null and pg_temp.room_status('old-lobby') = 'lobby',
  'the sweep leaves alone a lobby created 13 hours ago'
);

select is(
  pg_temp.cron_job('close-stale-games'),
  '0 * * * * | select private.close_stale_games()',
  'cron.job runs select private.close_stale_games() every hour as close-stale-games'
);

-- S-11: a reveal with thumbs, folded by "Następne pytanie" --------------------------------------------------------

-- Five players, four ballots and the host's reveal. Oracle written out from the votes: Ola for Bartek, Bartek for
-- Bartek, Ewa for Ola, Kasia abstains, the host does not vote; so 5 eligible, 4 ballots, 1 abstention, 3 votes for
-- persons (at least 2: a scored reveal) and 2 for the most voted one (Bartek). Thumbs: the host up, Ola down, Bartek up
-- and then none, so 1 up and 1 down reach the counters at the fold, and none before it.
select isnt(
  pg_temp.open_room('thumbs', array['Ola', 'Bartek', 'Ewa', 'Kasia']), null,
  'setup: a host opens a room and 4 guests join'
);
select is(
  pg_temp.snapshot_stats('pgtap-thumbs-001', 'pgtap-thumbs-002'), 'ok',
  'setup: the counters of the game''s two questions before the game'
);
select is(
  pg_temp.host_starts_with('thumbs', 'pgtap-thumbs-001'), 'ok', 'start_game as the host starts round 1 with thumbs'
);
select is(pg_temp.guest_votes('thumbs', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola is accepted');
select is(pg_temp.guest_votes('thumbs', 'Bartek', 'Bartek', 1), 'ok', 'cast_vote as Bartek, for himself, is accepted');
select is(pg_temp.guest_votes('thumbs', 'Ewa', 'Ola', 1), 'ok', 'cast_vote as Ewa is accepted');
select is(pg_temp.guest_votes('thumbs', 'Kasia', null, 1), 'ok', 'cast_vote as Kasia, an abstention, is accepted');
select is(pg_temp.host_reveals('thumbs', 1), 'ok', 'reveal_round as the host reveals round 1 with 4 of 5 ballots');
select is(
  pg_temp.stats_gain('pgtap-thumbs-001'),
  'pgtap-thumbs-001: revealed +1, eligible +5, ballots +4, abstained +1, scored +1, scored_eligible +5, '
    || 'scored_votes +3, scored_top +2',
  'the reveal adds its numbers to the question''s counters: 5 eligible, 4 ballots, 1 abstention, scored with 3 and 2'
);
select is(pg_temp.host_reacts('thumbs', 'up', 1), 'ok', 'react_round as the host, up, is accepted');
select is(pg_temp.guest_reacts('thumbs', 'Ola', 'down', 1), 'ok', 'react_round as Ola, down, is accepted');
select is(pg_temp.guest_reacts('thumbs', 'Bartek', 'up', 1), 'ok', 'react_round as Bartek, up, is accepted');
select is(pg_temp.guest_reacts('thumbs', 'Bartek', 'none', 1), 'ok', 'react_round as Bartek, none, takes his back');
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs', 1), '2',
  'before Następne pytanie, private.round_reactions of round 1 holds 2 thumbs'
);
-- A thumb is never counted in the player's own transaction: its id would sit next to the question.
select is(
  pg_temp.stats_gain('pgtap-thumbs-001'),
  'pgtap-thumbs-001: revealed +1, eligible +5, ballots +4, abstained +1, scored +1, scored_eligible +5, '
    || 'scored_votes +3, scored_top +2',
  'before the fold the thumbs add nothing to the counters'
);
select is(
  pg_temp.host_next('thumbs', 1, array['pgtap-thumbs-001', 'pgtap-thumbs-002']), 'ok',
  'next_round as the host opens round 2'
);
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs', 1), '0',
  'after Następne pytanie, no private.round_reactions row of round 1 is left'
);
select is(
  pg_temp.stats_gain('pgtap-thumbs-001'),
  'pgtap-thumbs-001: revealed +1, eligible +5, ballots +4, abstained +1, scored +1, scored_eligible +5, '
    || 'scored_votes +3, scored_top +2, thumbs_up +1, thumbs_down +1',
  'Następne pytanie folds round 1''s thumbs: 1 up (the host), 1 down (Ola), none from Bartek, who took his back'
);

-- One vote for a person says nothing about how the votes gather: the reveal counts, the scored counters do not.
select is(pg_temp.guest_votes('thumbs', 'Ola', 'Bartek', 2), 'ok', 'cast_vote as Ola in round 2 is accepted');
select is(pg_temp.host_reveals('thumbs', 2), 'ok', 'reveal_round as the host reveals round 2 with 1 ballot');
select is(
  pg_temp.stats_gain('pgtap-thumbs-002'),
  'pgtap-thumbs-002: revealed +1, eligible +5, ballots +1',
  'a reveal with 1 vote for a person adds the reveal, its 5 eligible and 1 ballot, and nothing to the scored counters'
);

-- "Zakończ grę" on a reveal folds its thumbs too.
select is(
  pg_temp.snapshot_stats('pgtap-thumbs-002'), 'ok', 'setup: the counters of question 2 after its reveal'
);
select is(pg_temp.guest_reacts('thumbs', 'Ewa', 'down', 2), 'ok', 'react_round as Ewa on round 2, down, is accepted');
select is(pg_temp.host_ends('thumbs'), 'ok', 'end_game as the host ends the game on the reveal of round 2');
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs'), '0',
  'after the end, no private.round_reactions row of the room is left'
);
select is(
  pg_temp.stats_gain('pgtap-thumbs-002'), 'pgtap-thumbs-002: thumbs_down +1', 'Zakończ grę folds the thumb of round 2'
);

-- S-09: a removed player's thumb is deleted, never folded ------------------------------------------------------------

-- Decision 4 of context/changes/remove-player-new-link/research.md: nothing of a removed player is left, a thumb on the
-- reveal neither (remove_player deletes it; review of S-09, F5). Thumbs: the host up, Ola down, Kuba up; the host then
-- removes Kuba, so only the host's and Ola's reach the counters at the fold.
select isnt(
  pg_temp.open_room('thumbs-removed', array['Ola', 'Bartek', 'Kuba']), null,
  'setup: a host opens a room and 3 guests join'
);
select is(
  pg_temp.host_starts_with('thumbs-removed', 'pgtap-removed-001'), 'ok',
  'start_game as the host starts the round whose thumbs Kuba leaves'
);
select is(pg_temp.host_reveals('thumbs-removed', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(pg_temp.snapshot_stats('pgtap-removed-001'), 'ok', 'setup: the counters of the question after its reveal');
select is(pg_temp.host_reacts('thumbs-removed', 'up', 1), 'ok', 'react_round as the host, up, is accepted');
select is(pg_temp.guest_reacts('thumbs-removed', 'Ola', 'down', 1), 'ok', 'react_round as Ola, down, is accepted');
select is(pg_temp.guest_reacts('thumbs-removed', 'Kuba', 'up', 1), 'ok', 'react_round as Kuba, up, is accepted');
select is(
  pg_temp.host_removes('thumbs-removed', 'Kuba'), 'ok', 'remove_player as the host removes Kuba on the reveal'
);
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs-removed', 1), '2',
  'after the removal, private.round_reactions of round 1 keeps the 2 thumbs of the host and Ola, not Kuba''s'
);
select is(pg_temp.host_ends('thumbs-removed'), 'ok', 'end_game as the host ends the game on the reveal');
select is(
  pg_temp.stats_gain('pgtap-removed-001'), 'pgtap-removed-001: thumbs_up +1, thumbs_down +1',
  'Zakończ grę folds the host''s thumb up and Ola''s down, and nothing of Kuba, removed'
);

-- S-11: "Nowa gra" and the sweep fold the thumbs of a reveal --------------------------------------------------------

select isnt(
  pg_temp.open_room('thumbs-new', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.host_starts_with('thumbs-new', 'pgtap-new-001'), 'ok', 'start_game as the host starts the round to leave'
);
select is(pg_temp.host_reveals('thumbs-new', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(pg_temp.snapshot_stats('pgtap-new-001'), 'ok', 'setup: the counters of the question after its reveal');
select is(pg_temp.guest_reacts('thumbs-new', 'Ola', 'up', 1), 'ok', 'react_round as Ola, up, is accepted');
select is(
  pg_temp.host_opens_new_room('thumbs-new'), 'ok', 'setup: Nowa gra with confirmation closes the room on the reveal'
);
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs-new'), '0',
  'after Nowa gra, no private.round_reactions row of the room is left'
);
select is(pg_temp.stats_gain('pgtap-new-001'), 'pgtap-new-001: thumbs_up +1', 'Nowa gra folds the thumb');

select isnt(
  pg_temp.open_room('thumbs-stale', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.host_starts_with('thumbs-stale', 'pgtap-stale-001'), 'ok',
  'start_game as the host starts the round to abandon'
);
select is(pg_temp.host_reveals('thumbs-stale', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(pg_temp.guest_reacts('thumbs-stale', 'Bartek', 'down', 1), 'ok', 'react_round as Bartek, down, is accepted');
select lives_ok(
  format(
    'update public.rooms set started_at = now() - interval %L where id = %L',
    '13 hours', pg_temp.room_of('thumbs-stale')
  ),
  'setup: the game abandoned on its reveal started 13 hours ago (rooms.started_at)'
);
select is(pg_temp.snapshot_stats('pgtap-stale-001'), 'ok', 'setup: the counters of the question before the sweep');
select lives_ok('select private.close_stale_games()', 'private.close_stale_games() runs as the owner again');
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs-stale'), '0',
  'the sweep leaves no private.round_reactions row of the game abandoned on its reveal'
);
select is(pg_temp.stats_gain('pgtap-stale-001'), 'pgtap-stale-001: thumbs_down +1', 'the sweep folds the thumb');

-- S-11: after no_questions the thumbs wait for the end, and count once ---------------------------------------------

-- "Następne pytanie" that opens no round folds nothing: Ola's thumb stays, she turns it down, and only the down counts
-- at the end.
select isnt(
  pg_temp.open_room('thumbs-last', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.host_starts_with('thumbs-last', 'pgtap-last-001'), 'ok', 'start_game as the host starts the only question'
);
select is(pg_temp.host_reveals('thumbs-last', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(pg_temp.snapshot_stats('pgtap-last-001'), 'ok', 'setup: the counters of the question after its reveal');
select is(pg_temp.guest_reacts('thumbs-last', 'Ola', 'up', 1), 'ok', 'react_round as Ola, up, is accepted');
select is(
  pg_temp.host_next('thumbs-last', 1, array['pgtap-last-001']), '{"ok": false, "reason": "no_questions"}',
  'next_round with every candidate played answers no_questions'
);
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs-last', 1), '1',
  'after no_questions, Ola''s thumb waits in private.round_reactions'
);
select is(
  pg_temp.stats_gain('pgtap-last-001'), 'pgtap-last-001: no change', 'next_round with no_questions folds nothing'
);
select is(
  pg_temp.guest_reacts('thumbs-last', 'Ola', 'down', 1), 'ok',
  'react_round as Ola after no_questions, down, is accepted'
);
select is(pg_temp.host_ends('thumbs-last'), 'ok', 'end_game as the host ends the game');
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs-last'), '0',
  'after the end, no private.round_reactions row of the room is left'
);
select is(
  pg_temp.stats_gain('pgtap-last-001'), 'pgtap-last-001: thumbs_down +1',
  'the end folds Ola''s thumb once, as it stood: 1 down and no up'
);

-- game-length: "Jeszcze 5 pytań" folds the thumbs once, as "Następne pytanie" does ------------------------------------

-- Oracle: context/archive/2026-11-07-game-length/plan.md, Faza 1 #3 (step 5: the next round opens, then the thumbs are
-- folded, as in next_round) and the S-11 rule above. A list of 2 questions is the game's 2 questions, so round 2 is the
-- last one and "Następne pytanie" after it opens nothing; Ola's thumb on round 2 waits, and "Jeszcze 5 pytań" adds
-- pgtap-more-003, opens round 3 and folds the thumb: 1 up, counted once, and nothing more at the end.
select isnt(
  pg_temp.open_room('thumbs-more', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.host_prepares_list(
    'thumbs-more', array['pgtap-more-001', 'pgtap-more-002'], array[]::integer[], array[]::integer[], false
  ),
  'ok',
  'setup: the host lists 2 questions, the game''s 2 questions'
);
select is(pg_temp.host_starts('thumbs-more'), 'ok', 'start_game as the host starts the game of 2 questions');
select is(pg_temp.host_reveals('thumbs-more', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(
  pg_temp.host_next('thumbs-more', 1, array['pgtap-more-003']), 'ok',
  'next_round as the host opens round 2, the list''s last entry'
);
select is(pg_temp.host_reveals('thumbs-more', 2), 'ok', 'setup: reveal_round as the host reveals round 2');
select is(
  pg_temp.snapshot_stats('pgtap-more-002'), 'ok', 'setup: the counters of the last question after its reveal'
);
select is(pg_temp.guest_reacts('thumbs-more', 'Ola', 'up', 2), 'ok', 'react_round as Ola on round 2, up, is accepted');
select is(
  pg_temp.host_next('thumbs-more', 2, array['pgtap-more-003']), '{"ok": false, "reason": "no_questions"}',
  'next_round after the game''s last question answers no_questions, with pgtap-more-003 still in the pool'
);
select is(
  pg_temp.host_more('thumbs-more', 2, array['pgtap-more-003']), 'ok',
  'more_questions as the host adds pgtap-more-003 and opens round 3'
);
select is(pg_temp.round_phase('thumbs-more', 3), 'voting', 'round 3, the question added, is voting');
select is(
  pg_temp.urn_rows('round_reactions', 'thumbs-more', 2), '0',
  'after Jeszcze 5 pytań, no private.round_reactions row of round 2 is left'
);
select is(
  pg_temp.stats_gain('pgtap-more-002'), 'pgtap-more-002: thumbs_up +1', 'Jeszcze 5 pytań folds Ola''s thumb on round 2'
);
select is(pg_temp.host_ends('thumbs-more'), 'ok', 'end_game as the host ends the game while round 3 votes');
select is(
  pg_temp.stats_gain('pgtap-more-002'), 'pgtap-more-002: thumbs_up +1',
  'the end adds nothing more: the thumb on round 2 counts once'
);

-- S-11: a skip counts itself and nothing of its urn -----------------------------------------------------------------

select isnt(
  pg_temp.open_room('stats-skip', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.snapshot_stats('pgtap-skip-001'), 'ok', 'setup: the counters of the question before the game');
select is(
  pg_temp.host_starts_with('stats-skip', 'pgtap-skip-001'), 'ok', 'start_game as the host starts the round to skip'
);
select is(pg_temp.guest_votes('stats-skip', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola is accepted');
select is(
  pg_temp.host_skips('stats-skip', 1, array['pgtap-skip-002']), 'ok',
  'skip_round as the host skips round 1 while it is voting'
);
select is(
  pg_temp.stats_gain('pgtap-skip-001'), 'pgtap-skip-001: skipped +1',
  'the skip adds only skipped: no reveal, no ballot of its urn (D3)'
);

-- S-11: the start counts the list; an own or reworded question counts nothing -----------------------------------------

-- The list: position 1 reworded, 2 removed, 3 reworded and then removed, 4 and 5 as in the base, 6 the host's own. Only
-- entries of the base with no text of their own count: 2 (listed and removed), 4 and 5 (listed). Round 1 is position
-- 1, reworded, so it has no question id: its reveal and its thumb count nowhere, not even under position 1's id.
select isnt(
  pg_temp.open_room('stats-list', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.host_prepares_list(
    'stats-list',
    array['pgtap-list-001', 'pgtap-list-002', 'pgtap-list-003', 'pgtap-list-004', 'pgtap-list-005'],
    array[1, 3], array[2, 3], true
  ),
  'ok',
  'setup: the host lists 5 questions, rewords 1, removes 2, rewords and removes 3, and adds an own question'
);
select is(
  pg_temp.snapshot_stats('pgtap-list-001', 'pgtap-list-002', 'pgtap-list-003', 'pgtap-list-004', 'pgtap-list-005'),
  'ok',
  'setup: the counters of the listed questions before the start'
);
select is(pg_temp.host_starts('stats-list'), 'ok', 'start_game as the host starts the game with the list');
select is(
  pg_temp.stats_gain('pgtap-list-001', 'pgtap-list-002', 'pgtap-list-003', 'pgtap-list-004', 'pgtap-list-005'),
  'pgtap-list-001: no change; pgtap-list-002: listed +1, removed +1; pgtap-list-003: no change; '
    || 'pgtap-list-004: listed +1; pgtap-list-005: listed +1',
  'start_game counts only the entries of the base with no text of their own: listed, and removed for the removed one'
);
select is(pg_temp.host_reveals('stats-list', 1), 'ok', 'reveal_round as the host reveals the reworded round 1');
select is(pg_temp.host_reacts('stats-list', 'up', 1), 'ok', 'react_round as the host on the reworded round, up');
select is(
  pg_temp.urn_rows('round_reactions', 'stats-list', 1), '1',
  'before Następne pytanie, private.round_reactions holds the thumb on the reworded round'
);
select is(
  pg_temp.host_next('stats-list', 1, array[]::text[]), 'ok', 'next_round as the host opens round 2 from the list'
);
select is(
  pg_temp.urn_rows('round_reactions', 'stats-list', 1), '0',
  'after Następne pytanie, the thumb on the reworded round is deleted'
);
select is(
  pg_temp.stats_gain('pgtap-list-001', 'pgtap-list-002', 'pgtap-list-003', 'pgtap-list-004', 'pgtap-list-005'),
  'pgtap-list-001: no change; pgtap-list-002: listed +1, removed +1; pgtap-list-003: no change; '
    || 'pgtap-list-004: listed +1; pgtap-list-005: listed +1',
  'the reworded round''s reveal and thumb add nothing to any counter'
);

-- A list of a room closed in the lobby counts nothing, its removal included: the list is final only at the start.
select isnt(pg_temp.open_room('stats-lobby', array[]::text[]), null, 'setup: a host opens a room with no guests');
select is(
  pg_temp.snapshot_stats('pgtap-lobby-001', 'pgtap-lobby-002'), 'ok',
  'setup: the counters of the questions before the list'
);
select is(
  pg_temp.host_prepares_list(
    'stats-lobby', array['pgtap-lobby-001', 'pgtap-lobby-002'], array[]::integer[], array[2], false
  ),
  'ok',
  'setup: the host lists 2 questions and removes the second'
);
select is(pg_temp.host_opens_new_room('stats-lobby'), 'ok', 'setup: Nowa gra closes the room in the lobby');
select is(
  pg_temp.stats_gain('pgtap-lobby-001', 'pgtap-lobby-002'),
  'pgtap-lobby-001: no change; pgtap-lobby-002: no change',
  'a room closed in the lobby counts nothing of its list, its removal included'
);

-- S-11: an excluded host's game counts nothing, and its thumbs still go ---------------------------------------------

-- The row the migration adds for the smoke account names an account the throwaway database does not have, so the test
-- adds this room's host itself. Everything that counts elsewhere happens here: a list with a removal, a reveal with a
-- thumb, a skip, a second reveal with a thumb, the end. Since game-length a list's entries not removed are the game's
-- questions, so the list holds all 3 rounds: 001, 003 and 004, with 002 removed.
select isnt(
  pg_temp.open_room('stats-excluded', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select lives_ok(
  format(
    'insert into private.stats_excluded_hosts (user_id) values (%L)', pg_temp.host_of('stats-excluded')
  ),
  'setup: the room''s host is in private.stats_excluded_hosts, as the smoke account is'
);
select is(
  pg_temp.snapshot_stats('pgtap-excluded-001', 'pgtap-excluded-002', 'pgtap-excluded-003', 'pgtap-excluded-004'),
  'ok',
  'setup: the counters of the excluded host''s questions before the game'
);
select is(
  pg_temp.host_prepares_list(
    'stats-excluded',
    array['pgtap-excluded-001', 'pgtap-excluded-002', 'pgtap-excluded-003', 'pgtap-excluded-004'],
    array[]::integer[], array[2], false
  ),
  'ok',
  'setup: the excluded host lists 4 questions and removes the second'
);
select is(pg_temp.host_starts('stats-excluded'), 'ok', 'start_game as the excluded host starts the game');
select is(pg_temp.host_reveals('stats-excluded', 1), 'ok', 'reveal_round as the excluded host reveals round 1');
select is(pg_temp.host_reacts('stats-excluded', 'up', 1), 'ok', 'react_round as the excluded host, up, is accepted');
select is(
  pg_temp.host_next('stats-excluded', 1, array['pgtap-excluded-003']), 'ok',
  'next_round as the excluded host opens round 2'
);
select is(
  pg_temp.host_skips('stats-excluded', 2, array['pgtap-excluded-004']), 'ok',
  'skip_round as the excluded host skips round 2 and opens round 3'
);
select is(pg_temp.host_reveals('stats-excluded', 3), 'ok', 'reveal_round as the excluded host reveals round 3');
select is(
  pg_temp.guest_reacts('stats-excluded', 'Ola', 'down', 3), 'ok', 'react_round as Ola on round 3, down, is accepted'
);
select is(pg_temp.host_ends('stats-excluded'), 'ok', 'end_game as the excluded host ends the game');
select is(
  pg_temp.urn_rows('round_reactions', 'stats-excluded'), '0',
  'after the end, no private.round_reactions row of the excluded host''s room is left'
);
select is(
  pg_temp.stats_gain('pgtap-excluded-001', 'pgtap-excluded-002', 'pgtap-excluded-003', 'pgtap-excluded-004'),
  'pgtap-excluded-001: no change; pgtap-excluded-002: no change; pgtap-excluded-003: no change; '
    || 'pgtap-excluded-004: no change',
  'the excluded host''s game adds nothing: no list, no reveal, no skip, no thumb'
);

-- S-10: a closed room keeps no proposal, and an approved question stays with no author --------------------------------

-- Oracle: context/archive/2026-11-04-guest-question-proposals/plan.md, Faza 1 #3 and Desired End State: once the room
-- closes, no pair of an author and a text is left, used rows included, and the approved question stays on the list for
-- the game's creator (FR-021). Ola's number 1 is approved and Bartek's number 2 still waits when the game ends.
select isnt(
  pg_temp.open_room('proposed-ended', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.guest_proposes('proposed-ended', 'Ola', 'zasnąłby w kinie'), 'ok',
  'propose_question as Ola, in the lobby, is accepted'
);
select is(
  pg_temp.guest_proposes('proposed-ended', 'Bartek', 'zjadłby pizzę z ananasem'), 'ok',
  'propose_question as Bartek, in the lobby, is accepted'
);
select is(pg_temp.host_starts('proposed-ended'), 'ok', 'start_game as the host starts the game with proposals');
select is(pg_temp.host_approves('proposed-ended', 1), 'ok', 'approve_proposal as the host approves Ola''s number 1');
select is(
  pg_temp.proposal_rows('proposed-ended'), '2 rows, 1 waiting',
  'after the approval, the row of number 1 stays as a used proposal, with no text'
);
select is(
  pg_temp.approved_rows('proposed-ended'), '1: zasnąłby w kinie',
  'the approved text is an entry of private.game_questions with proposed set'
);
select is(pg_temp.host_ends('proposed-ended'), 'ok', 'end_game as the host ends the game');
select is(
  pg_temp.proposal_rows('proposed-ended'), 'none',
  'after the end, no private.question_proposals row of the room is left, used ones included'
);
select is(
  pg_temp.approved_rows('proposed-ended'), '1: zasnąłby w kinie',
  'after the end, the approved question stays in private.game_questions with proposed set'
);
select is(
  pg_temp.list_rows('proposed-ended'), '1 rows, 0 removed, 1 own',
  'after the end, the room''s list holds that one row, with no question id'
);

select isnt(
  pg_temp.open_room('proposed-new', array['Ola']), null, 'setup: a host opens a room and Ola joins'
);
select is(
  pg_temp.guest_proposes('proposed-new', 'Ola', 'zasnąłby w kinie'), 'ok',
  'propose_question as Ola, in the room to close, is accepted'
);
select is(
  pg_temp.proposal_rows('proposed-new'), '1 rows, 1 waiting', 'before Nowa gra, the proposal waits'
);
select is(pg_temp.host_opens_new_room('proposed-new'), 'ok', 'setup: Nowa gra with confirmation closes the room');
select is(
  pg_temp.proposal_rows('proposed-new'), 'none', 'after Nowa gra, no private.question_proposals row of the room is left'
);

-- S-10: the hourly sweep: stale games, and lobbies left for 12 hours --------------------------------------------------

-- A lobby never closes by itself, so the sweep deletes its proposals, used ones included, and leaves the room in the
-- lobby (the limit of such a room starts over: accepted in the plan). The clock of a lobby runs from rooms.created_at.
select isnt(
  pg_temp.open_room('proposed-stale', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.host_starts('proposed-stale'), 'ok', 'start_game as the host starts the stale game with a proposal');
select is(
  pg_temp.guest_proposes('proposed-stale', 'Ola', 'zasnąłby w kinie'), 'ok',
  'propose_question as Ola in the stale game is accepted'
);
select lives_ok(
  format(
    'update public.rooms set started_at = now() - interval %L where id = %L',
    '13 hours', pg_temp.room_of('proposed-stale')
  ),
  'setup: the stale game with a proposal started 13 hours ago (rooms.started_at)'
);

select isnt(
  pg_temp.open_room('proposed-old-lobby', array['Ola']), null, 'setup: a host opens a room and Ola joins'
);
select is(
  pg_temp.guest_proposes('proposed-old-lobby', 'Ola', 'zasnąłby w kinie'), 'ok',
  'propose_question as Ola in the lobby to abandon is accepted'
);
select is(
  pg_temp.guest_proposes('proposed-old-lobby', 'Ola', 'zjadłby pizzę z ananasem'), 'ok',
  'a second propose_question as Ola in the lobby to abandon is accepted'
);
select is(
  pg_temp.host_rejects('proposed-old-lobby', 2), 'ok', 'reject_proposal as the host rejects number 2 in the lobby'
);
select is(
  pg_temp.proposal_rows('proposed-old-lobby'), '2 rows, 1 waiting',
  'before the sweep, the old lobby holds a waiting proposal and a used one'
);
select lives_ok(
  format(
    'update public.rooms set created_at = now() - interval %L where id = %L',
    '13 hours', pg_temp.room_of('proposed-old-lobby')
  ),
  'setup: the old lobby was created 13 hours ago (rooms.created_at)'
);

select isnt(
  pg_temp.open_room('proposed-new-lobby', array['Ola']), null, 'setup: a host opens a room and Ola joins'
);
select is(
  pg_temp.guest_proposes('proposed-new-lobby', 'Ola', 'zasnąłby w kinie'), 'ok',
  'propose_question as Ola in a lobby created now is accepted'
);

select lives_ok('select private.close_stale_games()', 'private.close_stale_games() runs as the owner over proposals');
select is(pg_temp.room_status('proposed-stale'), 'closed', 'the sweep closes the stale game with a proposal');
select is(
  pg_temp.proposal_rows('proposed-stale'), 'none',
  'the sweep leaves no private.question_proposals row of the stale game'
);
select is(
  pg_temp.proposal_rows('proposed-old-lobby'), 'none',
  'the sweep leaves no private.question_proposals row of a lobby created 13 hours ago, the used one included'
);
select is(pg_temp.room_status('proposed-old-lobby'), 'lobby', 'the sweep leaves that room in the lobby');
select is(
  pg_temp.proposal_rows('proposed-new-lobby'), '1 rows, 1 waiting',
  'the sweep keeps the proposals of a lobby created now'
);
select is(pg_temp.room_status('proposed-new-lobby'), 'lobby', 'the sweep leaves a lobby created now in the lobby');

-- S-10: a full list refuses an approval, and the proposal goes on waiting ---------------------------------------------

-- 100 rows take a host's long work through the screens, so the owner writes them. Oracle: the plan, Faza 1 #2:
-- list_full at 100 rows of the list, as in add_own_question, with the proposal untouched.
select isnt(
  pg_temp.open_room('proposed-full', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.guest_proposes('proposed-full', 'Ola', 'zasnąłby w kinie'), 'ok',
  'propose_question as Ola, before the list fills, is accepted'
);
select is(pg_temp.host_starts('proposed-full'), 'ok', 'start_game as the host starts the game whose list fills');
select lives_ok(
  format(
    'insert into private.game_questions (room_id, position, text) '
      || 'select %L, n, %L || n from generate_series(1, 100) as n',
    pg_temp.room_of('proposed-full'), 'pytanie numer '
  ),
  'setup: the owner writes 100 rows on the list of the game in play'
);
select is(
  pg_temp.host_approves('proposed-full', 1), '{"ok": false, "reason": "list_full"}',
  'approve_proposal with 100 rows on the list answers list_full'
);
select is(pg_temp.proposal_rows('proposed-full'), '1 rows, 1 waiting', 'after list_full, the proposal goes on waiting');
select is(
  pg_temp.list_rows('proposed-full'), '100 rows, 0 removed, 100 own', 'after list_full, the list still holds 100 rows'
);
select is(pg_temp.approved_rows('proposed-full'), 'none', 'after list_full, no entry of the list has proposed set');

-- S-13: deleting an ended game leaves no row of it, and the question counters as they were --------------------------

-- Oracle: PRD FR-019 (deleting a game removes everything tied to nicks, and the anonymous per-question aggregates stay)
-- and context/archive/2026-11-10-host-game-history/plan.md, Faza 1 #3, with Karol's decisions 1 and 2: only an ended
-- game is deleted, with the approved proposals and the rest of its list. The game holds every kind of row a game
-- leaves: a reviewed list of 3 questions of its own (pgtap-deleted-001 to 003) and Ola's approved proposal at position
-- 4, so every round comes from an entry of the list and the key rounds -> game_questions, which has no on delete, holds
-- each of them (review of S-06, F2); round 1 revealed, with its results and Ola's thumb, folded by "Następne pytanie";
-- round 2, the approved question, skipped; round 3 voting when the game ends; a latecomer waiting, one turned away and
-- the trace of Ola's old token, her place moved to a new browser. The end drops the urn, the requests and the proposals
-- (checked above for every closing), so the deletion meets what a closed room keeps; every table is counted after it
-- anyway.
select isnt(
  pg_temp.open_room('deleted', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.snapshot_stats('pgtap-deleted-001', 'pgtap-deleted-002', 'pgtap-deleted-003'), 'ok',
  'setup: the counters of the game''s 3 questions before the game'
);
select is(
  pg_temp.host_prepares_list(
    'deleted', array['pgtap-deleted-001', 'pgtap-deleted-002', 'pgtap-deleted-003'],
    array[]::integer[], array[]::integer[], false
  ),
  'ok',
  'setup: the host lists 3 questions'
);
select is(
  pg_temp.guest_proposes('deleted', 'Ola', 'zasnąłby w kinie'), 'ok',
  'propose_question as Ola, in the lobby of the game to delete, is accepted'
);
select is(pg_temp.host_starts('deleted'), 'ok', 'start_game as the host starts the game to delete, from its list');
select is(pg_temp.host_approves('deleted', 1), 'ok', 'approve_proposal as the host approves Ola''s number 1');
select is(pg_temp.guest_votes('deleted', 'Ola', 'Bartek', 1), 'ok', 'cast_vote as Ola in round 1 is accepted');
select is(pg_temp.guest_votes('deleted', 'Bartek', 'Ola', 1), 'ok', 'cast_vote as Bartek in round 1 is accepted');
select is(pg_temp.host_reveals('deleted', 1), 'ok', 'reveal_round as the host reveals round 1 with 2 of 3 ballots');
select is(pg_temp.guest_reacts('deleted', 'Ola', 'up', 1), 'ok', 'react_round as Ola on round 1, up, is accepted');
select is(
  pg_temp.host_next('deleted', 1, array['pgtap-deleted-009']), 'ok',
  'next_round as the host opens round 2, the approved question, and folds Ola''s thumb'
);
select is(
  pg_temp.host_skips('deleted', 2, array['pgtap-deleted-009']), 'ok',
  'skip_round as the host skips round 2 and opens round 3 from the list'
);
select is(
  pg_temp.latecomers_ask('deleted'), 'ok', 'setup: Kuba asks to join, Wiktor asks and the host turns him away'
);
select is(
  pg_temp.guest_asks_to_return('deleted', 'Ola'), 'ok', 'request_return as Ola on a new browser is accepted'
);
select is(pg_temp.host_lets_in('deleted', 'Ola'), 'ok', 'admit_latecomer as the host lets Ola back to her place');
select is(
  pg_temp.join_request_rows('deleted'), 'moved 1, pending 1, rejected 1',
  'before the end, public.join_requests holds a pending and a rejected request and the trace of Ola''s old token'
);
select is(pg_temp.host_ends('deleted'), 'ok', 'end_game as the host ends the game while round 3 votes');
select is(
  pg_temp.round_sources('deleted'), '1 revealed at 1, 2 skipped at 4, 3 voting at 2',
  'every round of the ended game came from an entry of its list, round 2 from the approved question at position 4'
);
select is(
  pg_temp.approved_rows('deleted'), '4: zasnąłby w kinie',
  'the ended game''s list keeps the approved question at position 4, with proposed set'
);
select is(
  pg_temp.stats_gain('pgtap-deleted-001', 'pgtap-deleted-002', 'pgtap-deleted-003'),
  'pgtap-deleted-001: revealed +1, eligible +3, ballots +2, scored +1, scored_eligible +3, scored_votes +2, '
    || 'scored_top +1, listed +1, thumbs_up +1; pgtap-deleted-002: listed +1; pgtap-deleted-003: listed +1',
  'the game counted its list at the start, round 1''s reveal and Ola''s thumb, so its questions have counters to lose'
);
select is(
  pg_temp.game_rows('deleted'),
  'rooms 1, players 3, player_secrets 2, join_requests 0, rounds 3, round_results 3, game_questions 4, '
    || 'question_proposals 0, round_voters 0, ballot_boxes 0, round_reactions 0',
  'before the deletion, the ended game keeps its room, 3 players, the 2 guests'' tokens, 3 rounds, round 1''s 3 '
    || 'results and its list of 4'
);
select is(
  pg_temp.snapshot_stats('pgtap-deleted-001', 'pgtap-deleted-002', 'pgtap-deleted-003'), 'ok',
  'setup: the counters of the game''s 3 questions right before the deletion'
);

-- Another host, inserted into auth.users like every host here (no sign-up), neither sees the game nor deletes it.
-- Positive control first: the game's own host has it on the list.
select isnt(
  pg_temp.open_room('deleted-other', array[]::text[]), null, 'setup: another host opens a room with no guests'
);
select is(
  pg_temp.lists_game(pg_temp.host_of('deleted'), 'deleted'), 'listed',
  'positive control: host_games as the game''s host lists the ended game'
);
select is(
  pg_temp.lists_game(pg_temp.host_of('deleted-other'), 'deleted'), 'not listed',
  'host_games as another host does not list the game'
);
select is(
  pg_temp.deletes_game('deleted', pg_temp.host_of('deleted-other')), '{"ok": false, "reason": "room_unknown"}',
  'delete_game of the game as another host answers room_unknown'
);
select is(
  pg_temp.game_rows('deleted'),
  'rooms 1, players 3, player_secrets 2, join_requests 0, rounds 3, round_results 3, game_questions 4, '
    || 'question_proposals 0, round_voters 0, ballot_boxes 0, round_reactions 0',
  'after another host''s refused try, the game is whole'
);

-- S-26: the history of the ended game, before its deletion. Oracle: PRD FR-030 and Access Control (only the host sees
-- the history of its game) and context/changes/game-history-details/plan.md, Faza 1 #1 and #3: the rounds in the order
-- they were played, each with how it ended, its question and where it came from, a reveal with its counts; another
-- host's game and a call with no caller look like no game; reading it writes nothing. Positive control first: the
-- game's own host gets the rounds round_sources gave above, round 1 with what its reveal showed (Ola for Bartek, Bartek
-- for Ola, 2 ballots of 3), round 2 Ola's approved proposal with its text and no author.
select is(
  pg_temp.reads_history('deleted', pg_temp.host_of('deleted')),
  '1 revealed base pgtap-deleted-001: Host 0, Ola 1, Bartek 1 | abstained 0 | ballots 2; '
    || '2 skipped proposal "zasnąłby w kinie"; 3 voting base pgtap-deleted-002',
  'positive control: game_history as the game''s host gives round 1 revealed, round 2 the approved question skipped '
    || 'and round 3 cut short by the end'
);
select is(
  pg_temp.reads_history('deleted', pg_temp.host_of('deleted-other')), '{"ok": false, "reason": "room_unknown"}',
  'game_history of the game as another host answers room_unknown'
);
select is(
  pg_temp.reads_history('deleted', null), '{"ok": false, "reason": "room_unknown"}',
  'game_history of the game with no caller (authenticated with no user) answers room_unknown'
);
select is(
  pg_temp.game_rows('deleted'),
  'rooms 1, players 3, player_secrets 2, join_requests 0, rounds 3, round_results 3, game_questions 4, '
    || 'question_proposals 0, round_voters 0, ballot_boxes 0, round_reactions 0',
  'after the reads of its history, the game is whole: game_history writes nothing'
);

select is(
  pg_temp.deletes_game('deleted', pg_temp.host_of('deleted')), '{"ok": true}',
  'delete_game of the ended game as its host answers exactly { ok: true }'
);
select is(
  pg_temp.game_rows('deleted'),
  'rooms 0, players 0, player_secrets 0, join_requests 0, rounds 0, round_results 0, game_questions 0, '
    || 'question_proposals 0, round_voters 0, ballot_boxes 0, round_reactions 0',
  'after the deletion, no row of the game is left in any table: one delete took its rounds and its list together'
);
select is(
  pg_temp.stats_gain('pgtap-deleted-001', 'pgtap-deleted-002', 'pgtap-deleted-003'),
  'pgtap-deleted-001: no change; pgtap-deleted-002: no change; pgtap-deleted-003: no change',
  'the deletion leaves the question counters as they were'
);

-- S-17: an id outside the shared question base opens no round and adds to no counter --------------------------------

-- Oracle: risk 8 of context/archive/2026-10-26-question-reactions-play-data/research.md (a host calling the database
-- directly could play any id in the format and add to its counters; accepted then) and its closing in
-- context/archive/2026-11-13-question-pool-in-db/plan.md, Faza 2 #3: a candidate private.question_base does not hold
-- drops out. pgtap-outside-001 has the format and is the only candidate after round 1, so "Następne pytanie" opens
-- nothing, there is no round 2 to reveal, and the id's counters gain nothing.
select isnt(
  pg_temp.open_room('outside', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(
  pg_temp.snapshot_stats('pgtap-outside-001'), 'ok', 'setup: the counters of the id outside the base before the game'
);
select is(
  pg_temp.host_starts('outside'), 'ok', 'start_game as the host starts round 1, before the id outside the base'
);
select is(pg_temp.host_reveals('outside', 1), 'ok', 'setup: reveal_round as the host reveals round 1');
select is(
  pg_temp.host_next('outside', 1, array['pgtap-outside-001']), '{"ok": false, "reason": "no_questions"}',
  'next_round as the host with only an id outside private.question_base answers no_questions'
);
select is(
  pg_temp.host_reveals('outside', 2), '{"ok": false, "reason": "round_over"}',
  'reveal_round of round 2 as the host answers round_over: the id outside the base opened no round'
);
select is(
  pg_temp.stats_gain('pgtap-outside-001'), 'pgtap-outside-001: no change',
  'the id outside the base adds to no counter of private.question_stats'
);

-- S-20: the questions a host knows from its other games come last, the longest known first ---------------------------

-- Oracle: Karol's decisions 1-5 at the top of context/archive/2026-11-15-no-recent-repeats/plan.md, with the order
-- written out by hand. Host P plays two games and closes them: the old one, with round 1 from its list
-- (pgtap-repeat-001) and the removed entry pgtap-repeat-002, and the new one, with round 1 on pgtap-repeat-003. Host Q
-- plays pgtap-repeat-004. P's current room, in the lobby, has a list of its own with pgtap-repeat-005; pgtap-repeat-006
-- no game had. The file is one transaction, so now() is the same for every room in it and every game would tie: the
-- owner turns the clock of the old game back by 30 minutes and of the new one by 10, its creation and its start
-- together, since the rule reads coalesce(started_at, created_at); minutes, and in closed rooms, so no sweep would
-- close anything. For P's current room the candidates [003, 001, 004, 005, 002, 006] then come as: the ones P does not
-- know, in the given order (004, Q's; 005, the room's own; 006, never met), then the old game's (001 and 002, a tie, in
-- the given order), then the new game's (003).
select isnt(
  pg_temp.open_room('repeat-old', array['Ola', 'Bartek']), null, 'setup: host P opens the old room and 2 guests join'
);
select is(
  pg_temp.host_prepares_list(
    'repeat-old', array['pgtap-repeat-002', 'pgtap-repeat-001'], array[]::integer[], array[1], false
  ),
  'ok',
  'setup: host P lists pgtap-repeat-002 and pgtap-repeat-001 in the old room and removes the first'
);
select is(
  pg_temp.host_starts('repeat-old'), 'ok', 'start_game as host P opens round 1 of the old room on pgtap-repeat-001'
);
select is(pg_temp.host_ends('repeat-old'), 'ok', 'end_game as host P closes the old room');
select lives_ok(
  format(
    'update public.rooms set created_at = created_at - interval %L, started_at = started_at - interval %L '
      || 'where id = %L',
    '30 minutes', '30 minutes', pg_temp.room_of('repeat-old')
  ),
  'setup: the old room was created and started 30 minutes ago (rooms.created_at and rooms.started_at)'
);
select isnt(
  pg_temp.open_next_room('repeat-old', 'repeat-new', array['Ola', 'Bartek']), null,
  'setup: host P opens the new room and 2 guests join'
);
select is(
  pg_temp.host_starts_with('repeat-new', 'pgtap-repeat-003'), 'ok',
  'start_game as host P opens round 1 of the new room on pgtap-repeat-003'
);
select is(pg_temp.host_ends('repeat-new'), 'ok', 'end_game as host P closes the new room');
select lives_ok(
  format(
    'update public.rooms set created_at = created_at - interval %L, started_at = started_at - interval %L '
      || 'where id = %L',
    '10 minutes', '10 minutes', pg_temp.room_of('repeat-new')
  ),
  'setup: the new room was created and started 10 minutes ago (rooms.created_at and rooms.started_at)'
);
select isnt(
  pg_temp.open_room('repeat-other', array['Ola', 'Bartek']), null, 'setup: host Q opens a room and 2 guests join'
);
select is(
  pg_temp.host_starts_with('repeat-other', 'pgtap-repeat-004'), 'ok',
  'start_game as host Q opens round 1 on pgtap-repeat-004'
);
select isnt(
  pg_temp.open_next_room('repeat-old', 'repeat-current', array[]::text[]), null,
  'setup: host P opens its current room, with no guests'
);
select is(
  pg_temp.host_prepares_list(
    'repeat-current', array['pgtap-repeat-005'], array[]::integer[], array[]::integer[], false
  ),
  'ok',
  'setup: host P lists pgtap-repeat-005 in its current room, which stays in the lobby'
);
select is(
  pg_temp.draw_order(
    'repeat-current',
    array[
      'pgtap-repeat-003', 'pgtap-repeat-001', 'pgtap-repeat-004', 'pgtap-repeat-005', 'pgtap-repeat-002',
      'pgtap-repeat-006'
    ]
  ),
  'pgtap-repeat-004, pgtap-repeat-005, pgtap-repeat-006, pgtap-repeat-001, pgtap-repeat-002, pgtap-repeat-003',
  'the order of the draw in host P''s current room: first the questions P does not know (another host''s, the room''s '
    || 'own, never met) in the given order, then the old game''s in the given order, then the new game''s'
);

-- security-hardening: at most 60 new games per account within an hour -------------------------------------------------

-- Oracle: Karol's decision of 2026-11-16 in context/archive/2026-11-16-security-hardening/change.md and the contract of
-- context/archive/2026-11-16-security-hardening/plan.md, Faza 1 #1 and #4 (DB-1 of its security-review.md): create_room
-- answers too_many_games once the host has 60 rooms created in the last hour (rooms.created_at), open and closed alike,
-- and before it closes anything. Only the creator's view can put a room in the past, so the limit is checked here. Host
-- L has 59 closed rooms the owner inserts, created now (the file's one now()); its 60th game opens through create_room,
-- its 61st is refused and changes nothing; once the owner moves one of the closed rooms 61 minutes back, that room no
-- longer counts, and the next game opens.
select is(
  pg_temp.host_with_closed_rooms('games-limit', 59), 'ok',
  'setup: host L has 59 closed rooms, inserted by the owner and created now'
);
select is(
  pg_temp.host_opens_new_room('games-limit'), 'ok', 'create_room as host L opens its 60th game within the hour'
);
select is(
  pg_temp.host_opens_new_room('games-limit'), '{"ok": false, "reason": "too_many_games"}',
  'create_room as host L, a 61st game within the hour, answers too_many_games'
);
select is(
  pg_temp.host_rooms('games-limit'), '60 rooms, 1 open',
  'after the refusal host L still has 60 rooms and its 60th game is still open: the refusal closed and opened nothing'
);
select lives_ok(
  format(
    'update public.rooms set created_at = created_at - interval %L where id = %L',
    '61 minutes', pg_temp.room_of('games-limit')
  ),
  'setup: one of host L''s closed rooms was created 61 minutes ago (rooms.created_at)'
);
select is(
  pg_temp.host_opens_new_room('games-limit'), 'ok',
  'create_room as host L opens a game again: a room created 61 minutes ago no longer counts'
);

-- S-31: a removal by vote leaves no row of the vote ----------------------------------------------------------------

-- Oracle: context/changes/removal-vote/plan.md, Faza 1 #3, and the anonymity boundary of decision 6: the pair of a
-- voter and a target lives in private.removal_backers only while the vote runs. Host, Ola, Bartek and Kuba: 2 of the 3
-- others remove Kuba (decision 2).
select isnt(
  pg_temp.open_room('removal-voted', array['Ola', 'Bartek', 'Kuba']), null,
  'setup: a host opens a room and 3 guests join'
);
select is(
  pg_temp.guest_votes_to_remove('removal-voted', 'Ola', 'Kuba'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Kuba'
);
select is(
  pg_temp.removal_rows('removal-voted'), 'votes 1, backers 1, pauses: none',
  'while the vote runs, the room holds the vote and its one "Za"'
);
select is(
  pg_temp.guest_votes_to_remove('removal-voted', 'Bartek', 'Kuba'), 'ok',
  'vote_to_remove as Bartek gives the second "Za", which removes Kuba'
);
select is(
  (select count(*)::integer from public.players p where p.room_id = pg_temp.room_of('removal-voted')),
  3,
  'the second "Za" removed Kuba: 3 players are left'
);
select is(
  pg_temp.removal_rows('removal-voted'), 'votes 0, backers 0, pauses: none',
  'after the removal by vote, no row of the vote, its "Za" or a pause is left'
);

-- S-31: a vote lapses two questions after it opened, with its "Za", and leaves a pause -------------------------------

-- Decisions 4 and 11: a vote opened at question 1 lasts through question 2 and goes when question 3 opens, a skip
-- counting as a question; its target gets a pause until question 5. Host, Ola and Bartek.
select isnt(
  pg_temp.open_room('removal-lapsed', array['Ola', 'Bartek']), null, 'setup: a host opens a room and 2 guests join'
);
select is(pg_temp.host_starts('removal-lapsed'), 'ok', 'start_game as the host starts the game with a vote to lapse');
select is(
  pg_temp.guest_votes_to_remove('removal-lapsed', 'Ola', 'Bartek'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Bartek at question 1'
);
select is(
  pg_temp.removal_rows('removal-lapsed'), 'votes 1, backers 1, pauses: none',
  'at question 1, the room holds the vote and its one "Za"'
);
select is(
  pg_temp.host_skips('removal-lapsed', 1, array['na-co-dzien-001', 'na-co-dzien-002']), 'ok',
  'skip_round as the host opens question 2'
);
select is(
  pg_temp.removal_rows('removal-lapsed'), 'votes 1, backers 1, pauses: none',
  'at question 2, the vote opened at question 1 still holds its row and its one "Za"'
);
select is(
  pg_temp.host_skips('removal-lapsed', 2, array['na-co-dzien-001', 'na-co-dzien-002', 'na-co-dzien-003']), 'ok',
  'skip_round as the host opens question 3'
);
select is(
  pg_temp.removal_rows('removal-lapsed'), 'votes 0, backers 0, pauses: free from 5',
  'leftover rows after the lapse: when question 3 opens no row of the vote or its "Za" is left, only a pause to 5'
);

-- S-31: the last "Cofnij" leaves a pause, and "Zakończ grę" leaves nothing ------------------------------------------

-- Decisions 4, 7 and 11. Host, Ola, Bartek and Kuba: in the lobby Ola opens a vote over Kuba and takes her "Za" back,
-- so Kuba is on a pause until question 2; at question 1 she opens one over Bartek; then the host ends the game.
select isnt(
  pg_temp.open_room('removal-withdrawn', array['Ola', 'Bartek', 'Kuba']), null,
  'setup: a host opens a room and 3 guests join'
);
select is(
  pg_temp.guest_votes_to_remove('removal-withdrawn', 'Ola', 'Kuba'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Kuba in the lobby'
);
select is(
  pg_temp.guest_withdraws('removal-withdrawn', 'Ola', 'Kuba'), 'ok',
  'withdraw_removal_vote as Ola takes back the vote''s only "Za"'
);
select is(
  pg_temp.removal_rows('removal-withdrawn'), 'votes 0, backers 0, pauses: free from 2',
  'after the last "Cofnij", no row of the vote or its "Za" is left, only a pause to question 2'
);
select is(pg_temp.host_starts('removal-withdrawn'), 'ok', 'start_game as the host starts the game');
select is(
  pg_temp.guest_votes_to_remove('removal-withdrawn', 'Ola', 'Bartek'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Bartek at question 1'
);
select is(
  pg_temp.removal_rows('removal-withdrawn'), 'votes 1, backers 1, pauses: free from 2',
  'before Zakończ grę, the room holds the vote, its one "Za" and the pause'
);
select is(pg_temp.host_ends('removal-withdrawn'), 'ok', 'end_game as the host ends the game while the vote runs');
select is(
  pg_temp.removal_rows('removal-withdrawn'), 'votes 0, backers 0, pauses: none',
  'after Zakończ grę, no row of the vote, its "Za" or a pause is left, and no new pause'
);

-- S-31: "Nowa gra" leaves nothing of the vote -----------------------------------------------------------------------

select isnt(
  pg_temp.open_room('removal-new', array['Ola', 'Bartek', 'Kuba']), null, 'setup: a host opens a room and 3 guests join'
);
select is(
  pg_temp.guest_votes_to_remove('removal-new', 'Ola', 'Kuba'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Kuba in the lobby'
);
select is(
  pg_temp.guest_withdraws('removal-new', 'Ola', 'Kuba'), 'ok', 'withdraw_removal_vote as Ola takes back her "Za"'
);
select is(
  pg_temp.guest_votes_to_remove('removal-new', 'Ola', 'Bartek'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Bartek in the lobby'
);
select is(
  pg_temp.removal_rows('removal-new'), 'votes 1, backers 1, pauses: free from 2',
  'before Nowa gra, the lobby holds the vote, its one "Za" and the pause'
);
select is(
  pg_temp.host_opens_new_room('removal-new'), 'ok', 'setup: Nowa gra with confirmation closes the room'
);
select is(pg_temp.room_status('removal-new'), 'closed', 'Nowa gra closed the room with the vote');
select is(
  pg_temp.removal_rows('removal-new'), 'votes 0, backers 0, pauses: none',
  'after Nowa gra, no row of the vote, its "Za" or a pause is left'
);

-- S-31: the hourly sweep: a stale game and a lobby left for 12 hours keep nothing of the vote -----------------------

-- A vote opened in a lobby lapses at no question while the room stays there, so the sweep's lobby branch deletes it.
-- Each room: in the lobby Ola opens a vote over Kuba and takes her "Za" back (a pause), then opens one over Bartek.
select isnt(
  pg_temp.open_room('removal-stale', array['Ola', 'Bartek', 'Kuba']), null,
  'setup: a host opens a room and 3 guests join'
);
select is(
  pg_temp.guest_votes_to_remove('removal-stale', 'Ola', 'Kuba'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Kuba in the room to go stale'
);
select is(
  pg_temp.guest_withdraws('removal-stale', 'Ola', 'Kuba'), 'ok', 'withdraw_removal_vote as Ola takes back her "Za"'
);
select is(pg_temp.host_starts('removal-stale'), 'ok', 'start_game as the host starts the game to go stale');
select is(
  pg_temp.guest_votes_to_remove('removal-stale', 'Ola', 'Bartek'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Bartek at question 1'
);
select is(
  pg_temp.removal_rows('removal-stale'), 'votes 1, backers 1, pauses: free from 2',
  'before the sweep, the stale game holds the vote, its one "Za" and the pause'
);
select lives_ok(
  format(
    'update public.rooms set started_at = now() - interval %L where id = %L',
    '13 hours', pg_temp.room_of('removal-stale')
  ),
  'setup: the game with the vote started 13 hours ago (rooms.started_at)'
);

select isnt(
  pg_temp.open_room('removal-old-lobby', array['Ola', 'Bartek', 'Kuba']), null,
  'setup: a host opens a room and 3 guests join'
);
select is(
  pg_temp.guest_votes_to_remove('removal-old-lobby', 'Ola', 'Kuba'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Kuba in the lobby to abandon'
);
select is(
  pg_temp.guest_withdraws('removal-old-lobby', 'Ola', 'Kuba'), 'ok',
  'withdraw_removal_vote as Ola takes back her "Za"'
);
select is(
  pg_temp.guest_votes_to_remove('removal-old-lobby', 'Ola', 'Bartek'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Bartek in the lobby to abandon'
);
select is(
  pg_temp.removal_rows('removal-old-lobby'), 'votes 1, backers 1, pauses: free from 2',
  'before the sweep, the old lobby holds the vote, its one "Za" and the pause'
);
select lives_ok(
  format(
    'update public.rooms set created_at = now() - interval %L where id = %L',
    '13 hours', pg_temp.room_of('removal-old-lobby')
  ),
  'setup: the lobby with the vote was created 13 hours ago (rooms.created_at)'
);

select lives_ok('select private.close_stale_games()', 'private.close_stale_games() runs as the owner over votes');
select is(pg_temp.room_status('removal-stale'), 'closed', 'the sweep closes the stale game with the vote');
select is(
  pg_temp.removal_rows('removal-stale'), 'votes 0, backers 0, pauses: none',
  'the sweep leaves no row of the stale game''s vote, its "Za" or a pause'
);
select is(pg_temp.room_status('removal-old-lobby'), 'lobby', 'the sweep leaves the old lobby in the lobby');
select is(
  pg_temp.removal_rows('removal-old-lobby'), 'votes 0, backers 0, pauses: none',
  'the sweep leaves no row of the old lobby''s vote, its "Za" or a pause'
);

-- S-31: a leader removing a voter deletes that voter's "Za" ---------------------------------------------------------

-- Plan, Faza 1 #2: private.removal_backers has no foreign key to public.players, so private.remove_from_room deletes
-- the removed player's "Za" itself; a row left behind would count a "Za" of nobody in the room. Host, Ola, Bartek,
-- Kuba, Ewa and Zosia: Ola opens a vote over Zosia and Bartek gives the second "Za" (3 needed); the host removes Ola,
-- then Bartek, the last voter, which ends the vote with a pause.
select isnt(
  pg_temp.open_room('removal-backer', array['Ola', 'Bartek', 'Kuba', 'Ewa', 'Zosia']), null,
  'setup: a host opens a room and 5 guests join'
);
select is(
  pg_temp.guest_votes_to_remove('removal-backer', 'Ola', 'Zosia'), 'ok',
  'vote_to_remove as Ola opens a vote to remove Zosia'
);
select is(
  pg_temp.guest_votes_to_remove('removal-backer', 'Bartek', 'Zosia'), 'ok',
  'vote_to_remove as Bartek gives the second "Za" of the 3 needed'
);
select is(
  pg_temp.backer_rows('removal-backer'), '2 rows, 0 of players gone', 'the vote holds the 2 "Za" of players in the room'
);
select is(
  pg_temp.host_removes('removal-backer', 'Ola'), 'ok', 'remove_player as the host removes Ola, a voter not the last'
);
select is(
  pg_temp.backer_rows('removal-backer'), '1 rows, 0 of players gone',
  'removal of a backer by the leader: Ola''s "Za" went with her, and no "Za" of a removed player is left'
);
select is(
  pg_temp.removal_rows('removal-backer'), 'votes 1, backers 1, pauses: none',
  'the vote over Zosia goes on with Bartek''s one "Za"'
);
select is(
  pg_temp.host_removes('removal-backer', 'Bartek'), 'ok', 'remove_player as the host removes Bartek, the last voter'
);
select is(
  pg_temp.removal_rows('removal-backer'), 'votes 0, backers 0, pauses: free from 2',
  'removal of the last backer by the leader: the vote ends with no row of it or its "Za" left, only a pause to 2'
);

select * from finish();

rollback;
