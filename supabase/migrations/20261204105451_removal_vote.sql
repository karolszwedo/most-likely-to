-- S-31 removal-vote: the room votes to remove a player (context/changes/removal-vote/plan.md, Faza 1; Karol's decisions
-- 1-13 in context/changes/removal-vote/change.md; PRD FR-032 and the NFR of the anonymous vote to remove a player).
--
-- Who can be removed and who votes (decisions 1 and 2). Any player of the room, the host, a co-host and a guest with no
-- role alike, opens a vote to remove a guest with no role or a co-host, never the host, and opening it is their "Za".
-- Every player but the one to be removed (the target) has one "Za"; there is no vote against, so a player who does not
-- vote counts as against. The target is removed once the "Za" reach more than half of the other players:
-- floor((players - 1) / 2) + 1, every player on the list counted, a phone asleep too, a latecomer still waiting not
-- (private.removal_needed). No leader stops a vote. The threshold is read anew at every read and after every move that
-- shortens the list of players, so a leader's removal of someone else may bring it down to the "Za" gathered, and the
-- target goes in the same move. A longer list (a latecomer let in) never removes anyone.
--
-- The vote's life (decisions 4, 7, 8 and 11). At most one vote runs in a room (private.removal_votes, keyed by the
-- room). It keeps the number of the room's latest round when it opened (0 in the lobby) and lapses when round
-- number + 2 opens (private.open_next_round: next_round, skip_round and more_questions; a skipped question uses up a
-- number too), so a vote opened at question 5 lasts through question 6 and goes when question 7 opens, and one opened
-- in the lobby goes at question 2. A "Za" can be taken back ("Cofnij", withdraw_removal_vote) while the vote lasts,
-- and taking back the last one ends it. A vote that ends without a removal (it lapsed, its last "Za" was taken back,
-- or a leader removed its last voter) gives its target a pause (private.removal_pauses): no new vote over that player
-- before question number + 2, with number the room's latest round when the vote ended. The end of the game ("Zakończ
-- grę", "Nowa gra" and the hourly sweep, all through private.drop_round_state, and the sweep's branch for a lobby left
-- for 12 hours) drops the vote and every pause, and gives no pause.
--
-- A removal by vote is remove_player's (decisions 5 and 10): its steps (a)-(d) of *_players_channel_key.sql move into
-- private.remove_from_room, which both ways call, so the room gets a new link code and a new channel key, a voting
-- round still waiting for the removed player stops waiting, and the removed player's screen is the same. After every
-- removal, by either way, the vote still running is settled again (private.settle_removal_vote).
--
-- The anonymity boundary (decision 6; context/changes/removal-vote/research.md, Summary 1). A vote has one target and
-- only "Za", so "player P has voted" is already the pair P -> target, and the game must know it to count each player
-- once. So while the vote lasts, and only then, private.removal_backers holds who has given "Za": unlogged (never in
-- the WAL, a replica or a backup), no grants, outside the publication, no time or order column, and no foreign key to
-- public.players, whose check would lock the voter's row (*_first_live_round.sql: a lock writes the locker's
-- transaction id into the row). Its rows go at the removal, the lapse, the last "Cofnij", the voter's own removal
-- (explicitly, in private.remove_from_room: no cascade reaches them), the end of the game and the sweep. No answer
-- says who voted: both moves answer exactly { ok: true }, whether or not anyone was removed; a refusal is data,
-- decided before the first write; and room_lobby gives every player the target's nick, the count of "Za" and the
-- threshold, and only the voter's own screen whether it has given "Za" (me_for, for its "Cofnij"). A vote and a pause
-- name only their target, whom every screen sees anyway, never a voter or who opened; their foreign keys to
-- public.players, which make the target's removal take them, lock only the target's row. Accepted, as for a round:
-- the game's creator watching the database while a vote runs, and the host's account in Supabase's gateway log for
-- about a day when the host votes (the host votes by its session; decision 6).
--
-- The game out of questions (plan review, F6, accepted): with no question number + 2 to open (next_round answers
-- no_questions, and a skip of the last question opens nothing) a vote and its "Za" last until "Zakończ grę", "Jeszcze 5
-- pytań" (which opens the next number, so the vote lapses at its own) or the sweep of games started over 12 hours ago.
--
-- The invariants of every round function in *_first_live_round.sql hold here too: the room's row is locked first,
-- everything is checked before the first write, an expected refusal is data ({ok: false, reason}), never an exception,
-- whose DETAIL could carry a row's values, and no function returns who voted. remove_player still answers exactly
-- { ok: true }.
--
-- Copied from their latest definitions and changed only where a comment says removal-vote: remove_player (its steps
-- moved out) and room_lobby from *_players_channel_key.sql, private.open_next_round from *_game_length.sql,
-- private.drop_round_state and private.close_stale_games from *_guest_question_proposals.sql. Same signatures.
--
-- Deployment order (plan, Critical Implementation Details): this migration ships before the Worker that uses it. For
-- the Worker deployed before it, it only adds: that Worker copies only the keys of its own contract from room_lobby, so
-- removal passes it by, and remove_player answers as before. The new Worker requires removal, which only this migration
-- gives, so merging it before the push would stop every room from opening.
--
-- Never edit this file once it has been pushed; a fix is a new migration.

-- The vote, its "Za" and the pauses -----------------------------------------------------------------------------------

-- The room's one vote (decision 8), over one guest of the room, the target, whom every screen sees. opened_round: the
-- number of the room's latest round when the vote opened, 0 in the lobby; the vote lapses when round opened_round + 2
-- opens. Unlogged, like the urn, and with no time and no sequence, as every table of schema private. The target's
-- removal deletes the vote, and with it its "Za" (private.removal_backers' foreign key).
create unlogged table private.removal_votes (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  opened_round integer not null check (opened_round >= 0)
);

-- The foreign key's lookups (removing a player), without a scan of the table.
create index removal_votes_player_id on private.removal_votes (player_id);

-- Who has given "Za" in the room's vote: the one pair of a voter and a target the game keeps, and only while the vote
-- lasts (the anonymity boundary in the header). The target is not here: it is the vote's. No foreign key to
-- public.players on purpose, as in private.round_voters: its check would lock the voter's row in players. So nothing
-- deletes a removed voter's row by itself; private.remove_from_room does. The vote's key deletes every "Za" with it.
create unlogged table private.removal_backers (
  room_id uuid not null references private.removal_votes (room_id) on delete cascade,
  player_id uuid not null,
  primary key (room_id, player_id)
);

-- A guest of the room over whom no vote opens before question free_from (decision 11), after a vote over them that
-- ended without a removal. It names the guest only: no voter and nobody who opened. The guest's removal deletes it.
create unlogged table private.removal_pauses (
  room_id uuid not null references public.rooms (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  free_from integer not null check (free_from >= 2),
  primary key (room_id, player_id)
);

create index removal_pauses_player_id on private.removal_pauses (player_id);

alter table private.removal_votes enable row level security;
alter table private.removal_backers enable row level security;
alter table private.removal_pauses enable row level security;

-- Reached only through the definer functions below, like the round tables: no grants and no policies.
revoke all on table private.removal_votes, private.removal_backers, private.removal_pauses
  from public, anon, authenticated;

-- Helpers -------------------------------------------------------------------------------------------------------------

-- How many "Za" remove the target (decision 2): more than half of the other players, everyone on the list but the
-- target, so floor((players - 1) / 2) + 1: 3 players 2, 5 players 3, 8 players 4, 12 players 6, 2 players 1. The
-- integer division floors, as players - 1 is never negative in a room with a vote. The list of players as it is now.
create or replace function private.removal_needed(p_room_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select ((count(*) - 1) / 2 + 1)::integer
  from public.players p
  where p.room_id = p_room_id
$$;

-- The number of the room's latest round, a skipped one included; 0 before the game starts.
create or replace function private.current_round_number(p_room_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(max(r.number), 0)
  from private.rounds r
  where r.room_id = p_room_id
$$;

-- Settles the room's vote, if one runs, after a move that changed its "Za" or the list of players. With no "Za" left
-- it ends without a removal, and its target gets a pause until the latest round's number + 2 (decisions 7 and 11).
-- With as many "Za" as private.removal_needed asks for, the target is removed. Otherwise nothing changes. The caller
-- holds the room's lock.
create or replace function private.settle_removal_vote(p_room_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_target uuid;
  v_for integer;
begin
  select v.player_id into v_target
  from private.removal_votes v
  where v.room_id = p_room_id;

  if v_target is null then
    return;
  end if;

  select count(*) into v_for
  from private.removal_backers b
  where b.room_id = p_room_id;

  if v_for = 0 then
    delete from private.removal_votes v
    where v.room_id = p_room_id;

    insert into private.removal_pauses (room_id, player_id, free_from)
    values (p_room_id, v_target, private.current_round_number(p_room_id) + 2)
    on conflict (room_id, player_id) do update set free_from = excluded.free_from;
  elsif v_for >= private.removal_needed(p_room_id) then
    -- The target's row goes, and with it, by the foreign keys, the vote and its "Za": the settling at the end of
    -- private.remove_from_room finds no vote, so the calls end there.
    perform private.remove_from_room(p_room_id, v_target);
  end if;
end;
$$;

-- A guest leaves the room, by a leader's "Usuń" (remove_player) or by a vote (private.settle_removal_vote): the steps
-- (a)-(d) of remove_player in *_players_channel_key.sql, with the guest's own "Za" deleted before the guest's row. Then
-- the vote still running is settled again, since the list of players is one shorter: its threshold may now be met, or
-- its last "Za" may be gone. The caller holds the room's lock and has found p_player_id among the room's guests.
create or replace function private.remove_from_room(p_room_id uuid, p_player_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
  v_round uuid;
  v_phase text;
  v_eligible uuid[];
  v_left integer;
  v_voters integer;
begin
  select r.status into v_status
  from public.rooms r
  where r.id = p_room_id;

  -- (a) Decision 1 of S-09: the latest round, while it is voting, stops waiting for a player who has not voted. Whether
  -- the player has voted is read from private.round_voters only; a player who has voted stays in eligible.
  if v_status = 'playing' then
    select r.id, r.phase, r.eligible into v_round, v_phase, v_eligible
    from private.rounds r
    where r.room_id = p_room_id
    order by r.number desc
    limit 1;
  end if;

  if v_phase = 'voting'
    and p_player_id = any (v_eligible)
    and not exists (select 1 from private.round_voters v where v.round_id = v_round and v.player_id = p_player_id) then
    update private.rounds r
    set eligible = array_remove(r.eligible, p_player_id)
    where r.id = v_round
    returning cardinality(r.eligible) into v_left;

    -- The threshold of cast_vote: once every eligible player left has voted, the removal reveals the round.
    select count(*) into v_voters
    from private.round_voters v
    where v.round_id = v_round;

    if v_voters >= v_left then
      perform private.finish_round(v_round);
    end if;
  end if;

  -- (b) The player's thumb on a reveal, which no fold will count now.
  delete from private.round_reactions t
  using private.rounds r
  where r.id = t.round_id and r.room_id = p_room_id and t.player_id = p_player_id;

  -- removal-vote: the player's own "Za" in the room's vote. No foreign key reaches it (private.removal_backers), so
  -- without this the vote would go on counting a "Za" of nobody in the room.
  delete from private.removal_backers b
  where b.room_id = p_room_id and b.player_id = p_player_id;

  -- (c) The player, and by the foreign keys their token's hash (player_secrets), their results (round_results) and,
  -- removal-vote, the vote over them with its "Za" and their pause.
  delete from public.players where id = p_player_id;

  -- (d) A new link code, as create_room makes one: 16 random bytes, base64url without padding, 22 characters. In the
  -- same update a new channel key, made the same way (players-only-live-channel): the removed player's screen knew the
  -- old one, so the topic of the players' channel moves with it.
  update public.rooms
  set link_token = translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_'),
      channel_key = translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/=', '-_')
  where id = p_room_id;

  -- removal-vote: one player fewer. A removal this settling makes changes the link code once more in the same
  -- transaction, which nothing outside it sees.
  perform private.settle_removal_vote(p_room_id);
end;
$$;

-- Leader: remove a player ---------------------------------------------------------------------------------------------

-- Definer, the leader's: "Usuń" by a guest's nick on the list of players, in the lobby and while the game is in play.
-- p_nick is a nick of the room (as compared, as in set_cohost). { ok: true } and nothing else, or { ok: false, reason }
-- with reason in room_unknown (no room, or not a player of this room: no token, another room's token, a player removed
-- already, a latecomer still waiting), not_leader (a player of the room with no role), room_closed, player_unknown (no
-- guest with that nick: a nick in no room, the host's own, or one removed already), cohost_protected (a co-host
-- removing a co-host, itself included). A malformed token raises 22023, in private.leader_refusal. Every refusal comes
-- before the first write. removal-vote: the same refusals in the same order; the removal itself is
-- private.remove_from_room, which also settles a vote running in the room (one player fewer).
create or replace function public.remove_player(p_room_id uuid, p_nick text, p_player_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_host uuid;
  v_status text;
  v_refusal text;
  v_player uuid;
  v_player_cohost boolean;
begin
  -- The room's row first: a vote, a way in or another leader's move right now waits for this one, so the last vote and
  -- the removal never race for the round's threshold, and nobody comes in with the old code once it is replaced.
  select r.host_id, r.status into v_host, v_status
  from public.rooms r
  where r.id = p_room_id
  for update;

  -- Only the room's leader removes a player; anyone else learns nothing about the room.
  v_refusal := private.leader_refusal(p_room_id, v_host, p_player_token);
  if v_refusal is not null then
    return jsonb_build_object('ok', false, 'reason', v_refusal);
  end if;

  if v_status = 'closed' then
    return jsonb_build_object('ok', false, 'reason', 'room_closed');
  end if;

  -- A guest of the room: the host's own row (user_id set) is never one. A nick over the nick rule's cap is no player's,
  -- and its regular expressions never run on it.
  if char_length(p_nick) <= 100 then
    select p.id, p.cohost into v_player, v_player_cohost
    from public.players p
    where p.room_id = p_room_id and p.user_id is null and p.nick_key = private.nick_key(p_nick);
  end if;

  if v_player is null then
    return jsonb_build_object('ok', false, 'reason', 'player_unknown');
  end if;

  -- Decision 2: only the host decides about co-hosts. A leader who is not the host is a co-host, known by its token.
  if v_player_cohost and v_user is distinct from v_host then
    return jsonb_build_object('ok', false, 'reason', 'cohost_protected');
  end if;

  -- removal-vote: the steps (a)-(d), now one way out of the room for both kinds of removal, and the vote settled again.
  perform private.remove_from_room(p_room_id, v_player);

  return jsonb_build_object('ok', true);
end;
$$;

-- Every player: "Za" and "Cofnij" -------------------------------------------------------------------------------------

-- Definer, every player's: "Za" in the vote to remove the guest with nick p_nick (as compared, as in remove_player), in
-- the lobby and while the game is in play. The caller is the host by auth.uid() or a guest by the token, as in
-- cast_vote. With no vote running it opens one over that guest, and opening is the caller's "Za"; with the vote over
-- that guest running, it adds the caller's "Za". Then the vote is settled: with enough "Za" the guest is removed in the
-- same transaction. { ok: true } and nothing else, whether or not anyone was removed, or { ok: false, reason } with
-- reason, in this order, in room_unknown (no room, or not a player of this room: no token, another room's token, a
-- player removed already, a latecomer still waiting), room_closed, player_unknown (no guest with that nick: a nick in
-- no room, the host's own, one over 100 characters, one removed already), removal_self (the caller's own nick: the
-- target never votes), removal_busy (a vote over another guest runs), removal_paused (no vote runs, and the guest's
-- pause lasts past the latest round), removal_already_for (the caller's "Za" is in the vote already). A malformed token
-- raises 22023, as in cast_vote. Every refusal comes before the first write.
create or replace function public.vote_to_remove(p_room_id uuid, p_nick text, p_player_token text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_host uuid;
  v_status text;
  v_voter uuid;
  v_target uuid;
  v_vote_target uuid;
  v_current integer;
begin
  -- The server sends either no token (the host) or the cookie's 32-byte token; anything else is not our client.
  if p_player_token is not null and p_player_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'invalid player token' using errcode = '22023';
  end if;

  -- The room's row first: every "Za", "Cofnij", removal, way in and next question of the room takes its turn, so the
  -- count and the threshold are read as they stand.
  select r.host_id, r.status into v_host, v_status
  from public.rooms r
  where r.id = p_room_id
  for update;

  if v_host is null then
    return jsonb_build_object('ok', false, 'reason', 'room_unknown');
  end if;

  if v_user is not null and v_user = v_host then
    select p.id into v_voter
    from public.players p
    where p.room_id = p_room_id and p.user_id = v_user;
  elsif p_player_token is not null then
    select p.id into v_voter
    from public.player_secrets s
    join public.players p on p.id = s.player_id
    where s.token_hash = sha256(convert_to(p_player_token, 'UTF8')) and p.room_id = p_room_id;
  end if;

  -- Someone who is not in this room learns nothing about it.
  if v_voter is null then
    return jsonb_build_object('ok', false, 'reason', 'room_unknown');
  end if;

  if v_status = 'closed' then
    return jsonb_build_object('ok', false, 'reason', 'room_closed');
  end if;

  -- Decision 1: a guest of the room, a co-host included; the host's own row (user_id set) is never one. A nick over the
  -- nick rule's cap is no player's, and its regular expressions never run on it.
  if char_length(p_nick) <= 100 then
    select p.id into v_target
    from public.players p
    where p.room_id = p_room_id and p.user_id is null and p.nick_key = private.nick_key(p_nick);
  end if;

  if v_target is null then
    return jsonb_build_object('ok', false, 'reason', 'player_unknown');
  end if;

  -- Decision 2: the target does not vote in its own vote.
  if v_target = v_voter then
    return jsonb_build_object('ok', false, 'reason', 'removal_self');
  end if;

  select v.player_id into v_vote_target
  from private.removal_votes v
  where v.room_id = p_room_id;

  -- Decision 8: one vote at a time.
  if v_vote_target is not null and v_vote_target <> v_target then
    return jsonb_build_object('ok', false, 'reason', 'removal_busy');
  end if;

  v_current := private.current_round_number(p_room_id);

  -- Decision 11: a pause blocks only opening a vote; one that has run out (free_from up to the latest round) does not.
  if v_vote_target is null and exists (
    select 1
    from private.removal_pauses x
    where x.room_id = p_room_id and x.player_id = v_target and x.free_from > v_current
  ) then
    return jsonb_build_object('ok', false, 'reason', 'removal_paused');
  end if;

  if v_vote_target is not null and exists (
    select 1 from private.removal_backers b where b.room_id = p_room_id and b.player_id = v_voter
  ) then
    return jsonb_build_object('ok', false, 'reason', 'removal_already_for');
  end if;

  if v_vote_target is null then
    insert into private.removal_votes (room_id, player_id, opened_round)
    values (p_room_id, v_target, v_current);
  end if;

  insert into private.removal_backers (room_id, player_id)
  values (p_room_id, v_voter);

  perform private.settle_removal_vote(p_room_id);

  return jsonb_build_object('ok', true);
end;
$$;

-- Definer, every player's: "Cofnij", the caller's "Za" in the vote over the guest with nick p_nick taken back (decision
-- 7). The caller, the lock and the first refusals as in vote_to_remove. Then the vote is settled: with the last "Za"
-- gone it ends without a removal, and its target gets a pause. { ok: true } and nothing else, or { ok: false, reason }
-- with reason in room_unknown, room_closed, removal_not_for (no vote over that nick runs, or the caller has no "Za" in
-- it). A malformed token raises 22023. Every refusal comes before the first write.
create or replace function public.withdraw_removal_vote(
  p_room_id uuid,
  p_nick text,
  p_player_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_host uuid;
  v_status text;
  v_voter uuid;
  v_for boolean := false;
begin
  if p_player_token is not null and p_player_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'invalid player token' using errcode = '22023';
  end if;

  select r.host_id, r.status into v_host, v_status
  from public.rooms r
  where r.id = p_room_id
  for update;

  if v_host is null then
    return jsonb_build_object('ok', false, 'reason', 'room_unknown');
  end if;

  if v_user is not null and v_user = v_host then
    select p.id into v_voter
    from public.players p
    where p.room_id = p_room_id and p.user_id = v_user;
  elsif p_player_token is not null then
    select p.id into v_voter
    from public.player_secrets s
    join public.players p on p.id = s.player_id
    where s.token_hash = sha256(convert_to(p_player_token, 'UTF8')) and p.room_id = p_room_id;
  end if;

  if v_voter is null then
    return jsonb_build_object('ok', false, 'reason', 'room_unknown');
  end if;

  if v_status = 'closed' then
    return jsonb_build_object('ok', false, 'reason', 'room_closed');
  end if;

  -- The vote running over that nick, with the caller's "Za" in it. A nick over the nick rule's cap is no player's.
  if char_length(p_nick) <= 100 then
    select exists (
      select 1
      from private.removal_votes v
      join public.players p on p.id = v.player_id
      join private.removal_backers b on b.room_id = v.room_id
      where v.room_id = p_room_id and p.nick_key = private.nick_key(p_nick) and b.player_id = v_voter
    ) into v_for;
  end if;

  if not v_for then
    return jsonb_build_object('ok', false, 'reason', 'removal_not_for');
  end if;

  delete from private.removal_backers b
  where b.room_id = p_room_id and b.player_id = v_voter;

  perform private.settle_removal_vote(p_room_id);

  return jsonb_build_object('ok', true);
end;
$$;

-- The next question, up to the game's last one ------------------------------------------------------------------------

-- Opens round p_number of the room, with an empty urn: the list's first entry that is not removed and has no round yet,
-- the approved proposals before the rest and, among each, in the order of positions; after the list, the first
-- candidate, in the given order, that has the question id format, was not played in this room yet and is on no row of
-- the list (removed and reworded entries included; private.unplayed_candidates). Checked before the insert, so a repeat
-- is never a 23505 with the row's values in DETAIL. Who may vote: the players in the room now, in seat order. false
-- past the game's last question (p_number over private.question_count: the stop of game-length, the one place for
-- next_round and skip_round) and when nothing is left; nothing is written then. The caller holds the room's lock and
-- has checked the room and its latest round.
-- More than 1000 candidates raises an exception, not a refusal, also while the list lasts: the game sends at most 216
-- ids, so such a list is malformed input from a client calling the database directly, as a malformed player token is.
-- The exception also rolls back what the caller wrote before the call (the urn skip_round deletes), and its message
-- holds no value of the list.
-- removal-vote (decisions 4 and 11): once round p_number is open, the room's vote opened at round p_number - 2 or
-- before lapses, with its "Za", and its target gets a pause until round p_number + 2; the pauses that end at p_number
-- go. The one place for every next question, so a skip counts as one; only after the round has opened, so a false
-- changes nothing of the vote.
create or replace function private.open_next_round(p_room_id uuid, p_number integer, p_candidates text[])
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_position integer;
  v_question text;
  v_eligible uuid[];
  v_round uuid;
  v_lapsed uuid;
begin
  if coalesce(cardinality(p_candidates), 0) > 1000 then
    raise exception 'too many candidates' using errcode = '22023';
  end if;

  -- game-length: after the game's last question a leader goes on only with "Jeszcze 5 pytań" (more_questions), which
  -- adds to the number first, or ends the game.
  if p_number > private.question_count(p_room_id) then
    return false;
  end if;

  -- The list first, the approved proposals ahead of the rest of it (S-10). The entry's question id only when it has no
  -- text of its own.
  select g.position, case when g.text is null then g.question_id end into v_position, v_question
  from private.game_questions g
  where g.room_id = p_room_id
    and not g.removed
    and not exists (
      select 1 from private.rounds r where r.room_id = p_room_id and r.list_position = g.position
    )
  order by g.proposed desc, g.position
  limit 1;

  if v_position is null then
    select c.question_id into v_question
    from private.unplayed_candidates(p_room_id, p_candidates) c
    order by c.place
    limit 1;

    if v_question is null then
      return false;
    end if;
  end if;

  select array_agg(p.id order by p.seat) into v_eligible
  from public.players p
  where p.room_id = p_room_id;

  insert into private.rounds (room_id, number, question_id, list_position, eligible)
  values (p_room_id, p_number, v_question, v_position, v_eligible)
  returning id into v_round;

  insert into private.ballot_boxes (round_id) values (v_round);

  -- removal-vote: the pauses that end with this question, then the vote that lapses at it (its "Za" go by the foreign
  -- key's cascade), whose target gets a pause until two questions on (decision 11).
  delete from private.removal_pauses x
  where x.room_id = p_room_id and x.free_from <= p_number;

  delete from private.removal_votes v
  where v.room_id = p_room_id and v.opened_round + 2 <= p_number
  returning v.player_id into v_lapsed;

  if v_lapsed is not null then
    insert into private.removal_pauses (room_id, player_id, free_from)
    values (p_room_id, v_lapsed, p_number + 2)
    on conflict (room_id, player_id) do update set free_from = excluded.free_from;
  end if;

  return true;
end;
$$;

-- Cleaning up ---------------------------------------------------------------------------------------------------------

-- Everything a game in play keeps apart from its players, dropped whenever the room closes (end_game, "Nowa gra" in
-- create_room, private.close_stale_games): the urn of a round that ends without a reveal, so no voter and no count
-- stays (D1 of S-02), the room's requests to join, pending or rejected, and its proposals, waiting or used, so no pair
-- of an author and a text stays (S-10). Results already revealed and the approved questions, which have no author,
-- stay. Never at a reveal: a request and a proposal wait for a leader's answer through every round. S-11: the thumbs
-- are folded first. removal-vote: the end of the game ends the room's vote, so no voter stays, and drops its pauses;
-- it gives no pause.
create or replace function private.drop_round_state(p_room_id uuid)
returns void
language sql
set search_path = ''
as $$
  -- S-11: the thumbs of the room's last reveal go into the counters, and go.
  select private.fold_reactions(p_room_id);

  delete from private.round_voters v
  using private.rounds r
  where r.id = v.round_id and r.room_id = p_room_id;

  delete from private.ballot_boxes b
  using private.rounds r
  where r.id = b.round_id and r.room_id = p_room_id;

  delete from public.join_requests q
  where q.room_id = p_room_id;

  -- S-10: the only place where an author meets a text.
  delete from private.question_proposals q
  where q.room_id = p_room_id;

  -- removal-vote: the room's vote, with its "Za" by the foreign key's cascade, and its pauses.
  delete from private.removal_votes v
  where v.room_id = p_room_id;

  delete from private.removal_pauses x
  where x.room_id = p_room_id;
$$;

-- Definer, owned by postgres, no grants: only the cron job and the owner run it. The room's row first, as in every
-- round function; a room locked by a vote in progress is skipped and closed an hour later. S-10: a room left in the
-- lobby never closes by itself, so a second loop deletes the proposals of every lobby created more than 12 hours ago,
-- used ones included, under the same lock; the room stays in the lobby, and one skipped here goes an hour later. Raises
-- nothing of its own, so no row's values reach cron.job_run_details, which keeps the text of any error.
-- removal-vote: a game in play drops its vote and pauses through private.drop_round_state; a vote opened in a lobby
-- lapses at no question while the room stays there, so the second loop deletes it too, with its "Za", and the
-- lobby's pauses.
create or replace function private.close_stale_games()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  for v_room in
    select r.id
    from public.rooms r
    where r.status = 'playing' and r.started_at < now() - interval '12 hours'
    for update skip locked
  loop
    update public.rooms set status = 'closed' where id = v_room;
    perform private.drop_round_state(v_room);
  end loop;

  for v_room in
    select r.id
    from public.rooms r
    where r.status = 'lobby' and r.created_at < now() - interval '12 hours'
    for update skip locked
  loop
    delete from private.question_proposals q where q.room_id = v_room;
    delete from private.removal_votes v where v.room_id = v_room;
    delete from private.removal_pauses x where x.room_id = v_room;
  end loop;
end;
$$;

-- State for the screens -----------------------------------------------------------------------------------------------

-- Definer: the room's state for its host (auth.uid()) or for a player whose token hash is in this room; null for anyone
-- else, whether or not the room exists, a latecomer still waiting and a token whose place moved included. Returns nicks
-- in seat order and no ids, user ids or hashes, and the link code only to a leader (link_token, below), plus the latest
-- round of a game in play: who may vote in it (eligible: the players when it opened, in seat order, so someone let in
-- since then is among the players but not here until the next question), who has voted while it is open (never how,
-- never a count) and whether the round before it was skipped (after_skip); the counts per nick once it is revealed;
-- only its number and phase once it is skipped. A voting or revealed round says its question by question_id, or, for
-- an entry of the list with a text of its own, by question_text (null otherwise). No round in the lobby, and none once
-- the room is closed: a round that ended without a reveal has no counts to show. players: { nick, host, cohost, color }
-- each, so everyone sees who leads and each player's colour (S-18: players.color, 0-19, the same all game unless its
-- player changes it; only here, never in a round's data). A leader is the host or a co-host (S-07). requests: the nicks
-- of every pending request, a latecomer's or one to come back, in the order of asking, for a leader; [] for anyone
-- else, and in every status (none once the room is closed). returning (S-04): the nicks of the pending requests to come
-- back to a place, in the same order, for a leader; a subset of requests; [] for anyone else. question_list: for the
-- host of a room with a list, in every status, its entries not removed in the order of positions and the number of its
-- rows with a question id of the base (base_count, removed and reworded entries included); null for a guest, a co-host
-- included, and for a room with no list. leader_draw: for a leader, in every status, what the leader's moves need, for
-- the Worker only: the room's categories and its 18+ ones, the number of the list's entries not removed (list_entries)
-- and its base_count (list_base_count), both 0 with no list; never the list itself; null for anyone else. link_token:
-- for a leader, in every status, the room's link code, for the Worker, which makes the players' link of it (S-09:
-- removing a player replaces the code, and every leader's screen gets the new one with the next fetch); null for anyone
-- else. game_totals: for a closed room with a revealed round, the number of its revealed rounds (revealed) and the sums
-- of their results (totals: every player with a result in at least one of them, as nick and votes, in seat order, zeros
-- included); only counts per nick from the reveals, never a voter; null in the lobby, while the game is in play and for
-- a closed room with no revealed round. proposals (S-10): the proposals waiting, as { number, nick, text } in the order
-- of numbers, for a leader, in every status; [] for anyone else, and none once the room is closed. own_proposals
-- (S-10): for every player, in every status, how many proposals they may still send (left) and how many of theirs wait
-- (waiting); never how a decided one was decided. A question approved in a game with no list makes that game have one:
-- list_entries counts it too, list_base_count does not, since it has no question id, and the host's question_list stops
-- being null with the first approval. The Worker gives a screen the list only in the lobby, so nothing shows it.
-- question_count (game-length): for every player, in every status, the number of the game's questions
-- (private.question_count); a number, never the list, so a guest learns how long the game is and no question of it.
-- channel_key (players-only-live-channel): for every player, a co-host and a guest with no role included, in every
-- status, the room's channel key, with which the player's screen listens to the room's emotes and the Worker sends
-- them (live-players:<channel_key>); removing a player replaces it, and every screen left gets the new one with the
-- next fetch. Never anyone else's: whoever gets null here gets no key either.
-- removal (removal-vote): for every player, the target included, in every status, the room's vote to remove a player
-- and its pauses, as { vote, paused }. vote: null with no vote running, else exactly
-- { nick, votes_for, needed, me_for }: the target's nick, the number of "Za" so far, how many remove the target
-- (private.removal_needed, the list of players as it is now) and whether this screen's own player has given "Za", for
-- its "Cofnij" (decisions 3, 7 and 9). Never who gave them, nor anyone else's me_for. paused: the guests over whom no
-- vote may open yet, each exactly { nick, free_from } (the number of the question from which it may), in seat order;
-- a pause that has run out (up to the latest round) is not there. { vote: null, paused: [] } once the room is closed.
create or replace function public.room_lobby(p_room_id uuid, p_player_token text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_host uuid;
  v_status text;
  v_categories text[];
  v_adult_categories text[];
  v_link_token text;
  v_channel_key text;
  v_role text;
  v_leader boolean;
  v_me text;
  v_me_id uuid;
  v_me_cohost boolean;
  v_round uuid;
  v_number integer;
  v_question text;
  v_list_position integer;
  v_question_text text;
  v_phase text;
  v_eligible uuid[];
  v_abstained integer;
  v_ballots integer;
  v_round_state jsonb;
  v_requests jsonb := '[]'::jsonb;
  v_returning jsonb := '[]'::jsonb;
  v_question_list jsonb;
  v_leader_draw jsonb;
  v_revealed integer;
  v_game_totals jsonb;
  v_proposals jsonb := '[]'::jsonb;
  v_current integer;
  v_removal_vote jsonb;
  v_removal jsonb;
begin
  select r.host_id, r.status, r.categories, r.adult_categories, r.link_token, r.channel_key
  into v_host, v_status, v_categories, v_adult_categories, v_link_token, v_channel_key
  from public.rooms r
  where r.id = p_room_id;

  if v_host is null then
    return null;
  end if;

  if v_user is not null and v_user = v_host then
    v_role := 'host';
    select p.id, p.nick into v_me_id, v_me
    from public.players p
    where p.room_id = p_room_id and p.user_id = v_user;
  elsif p_player_token ~ '^[A-Za-z0-9_-]{43}$' then
    select p.id, p.nick, p.cohost into v_me_id, v_me, v_me_cohost
    from public.player_secrets s
    join public.players p on p.id = s.player_id
    where s.token_hash = sha256(convert_to(p_player_token, 'UTF8')) and p.room_id = p_room_id;

    if v_me is null then
      return null;
    end if;
    v_role := 'guest';
  else
    return null;
  end if;

  -- The leader is the host or a co-host, as in private.leader_refusal.
  v_leader := v_role = 'host' or coalesce(v_me_cohost, false);

  -- Only a leader decides who comes in or back, so only a leader sees who asks, and which of them asks to come back.
  if v_leader then
    select
      coalesce(jsonb_agg(q.nick order by q.created_at, q.id), '[]'::jsonb),
      coalesce(jsonb_agg(q.nick order by q.created_at, q.id) filter (where q.player_id is not null), '[]'::jsonb)
    into v_requests, v_returning
    from public.join_requests q
    where q.room_id = p_room_id and q.status = 'pending';
  end if;

  -- S-10: only a leader decides on a proposal, so only a leader sees its text and who sent it (decision 3): anyone else
  -- learns a question when its round opens, and never who proposed it.
  if v_leader then
    select coalesce(
      jsonb_agg(jsonb_build_object('number', q.number, 'nick', p.nick, 'text', q.text) order by q.number),
      '[]'::jsonb
    )
    into v_proposals
    from private.question_proposals q
    join public.players p on p.id = q.player_id
    where q.room_id = p_room_id and q.text is not null;
  end if;

  -- Only the host reviews the list, so only the host sees it: a guest, a co-host included, learns a question when its
  -- round opens.
  if v_role = 'host' and exists (select 1 from private.game_questions g where g.room_id = p_room_id) then
    v_question_list := jsonb_build_object(
      'entries', (
        select coalesce(
          jsonb_agg(
            jsonb_build_object('position', g.position, 'question_id', g.question_id, 'text', g.text)
            order by g.position
          ),
          '[]'::jsonb
        )
        from private.game_questions g
        where g.room_id = p_room_id and not g.removed
      ),
      'base_count', (
        select count(*) from private.game_questions g where g.room_id = p_room_id and g.question_id is not null
      )
    );
  end if;

  -- What a leader's moves need from the room, for the Worker only (it never goes to a screen): the picked categories
  -- and their 18+ ones, to draw the next question, and two numbers of the game's question list, to count the questions
  -- left: its entries not removed (list_entries) and its rows with a question id of the base (list_base_count, removed
  -- and reworded entries included), both 0 with no list. Never the list itself, which stays the host's.
  if v_leader then
    v_leader_draw := jsonb_build_object(
      'categories', to_jsonb(v_categories),
      'adult_categories', to_jsonb(v_adult_categories),
      'list_entries', (
        select count(*)::integer from private.game_questions g where g.room_id = p_room_id and not g.removed
      ),
      'list_base_count', (
        select count(*)::integer
        from private.game_questions g
        where g.room_id = p_room_id and g.question_id is not null
      )
    );
  end if;

  if v_status = 'playing' then
    select r.id, r.number, r.question_id, r.list_position, r.phase, r.eligible, r.abstained, r.ballots
    into v_round, v_number, v_question, v_list_position, v_phase, v_eligible, v_abstained, v_ballots
    from private.rounds r
    where r.room_id = p_room_id
    order by r.number desc
    limit 1;
  end if;

  -- An own or reworded question has no question id: its text comes from its entry of the list.
  if v_round is not null and v_phase <> 'skipped' and v_question is null then
    select g.text into v_question_text
    from private.game_questions g
    where g.room_id = p_room_id and g.position = v_list_position;
  end if;

  if v_round is not null and v_phase = 'voting' then
    -- Who may vote and who has voted, both in seat order: never the order of voting.
    v_round_state := jsonb_build_object(
      'number', v_number,
      'question_id', v_question,
      'question_text', v_question_text,
      'phase', v_phase,
      'eligible', (
        select coalesce(jsonb_agg(p.nick order by p.seat), '[]'::jsonb)
        from public.players p
        where p.room_id = p_room_id and p.id = any (v_eligible)
      ),
      'voted', (
        select coalesce(jsonb_agg(p.nick order by p.seat), '[]'::jsonb)
        from private.round_voters v
        join public.players p on p.id = v.player_id
        where v.round_id = v_round
      ),
      'me_voted', exists (
        select 1 from private.round_voters v where v.round_id = v_round and v.player_id = v_me_id
      ),
      'after_skip', exists (
        select 1 from private.rounds r
        where r.room_id = p_room_id and r.number = v_number - 1 and r.phase = 'skipped'
      )
    );
  elsif v_round is not null and v_phase = 'skipped' then
    -- Its votes are gone: no count, no question, not even who voted.
    v_round_state := jsonb_build_object('number', v_number, 'phase', v_phase);
  elsif v_round is not null then
    -- Every eligible player in seat order, zeros included: counts per nick and nothing more.
    v_round_state := jsonb_build_object(
      'number', v_number,
      'question_id', v_question,
      'question_text', v_question_text,
      'phase', v_phase,
      'results', (
        select coalesce(
          jsonb_agg(jsonb_build_object('nick', p.nick, 'votes', rr.votes) order by p.seat),
          '[]'::jsonb
        )
        from private.round_results rr
        join public.players p on p.id = rr.player_id
        where rr.round_id = v_round
      ),
      'abstained', v_abstained,
      'ballots', v_ballots
    );
  end if;

  -- The sums of the reveals, only once the room is closed: every count in them is one a reveal already showed the room.
  -- Skipped rounds and a round ended without a reveal have no results, and are not counted.
  if v_status = 'closed' then
    select count(*) into v_revealed
    from private.rounds r
    where r.room_id = p_room_id and r.phase = 'revealed';

    if v_revealed > 0 then
      -- Every player with a result in a revealed round, in seat order, zeros included: a sum per nick and nothing more.
      -- A latecomer who could vote in no revealed round has no result, so is not here.
      v_game_totals := jsonb_build_object(
        'revealed', v_revealed,
        'totals', (
          select coalesce(
            jsonb_agg(jsonb_build_object('nick', t.nick, 'votes', t.votes) order by t.seat),
            '[]'::jsonb
          )
          from (
            select p.nick, p.seat, sum(rr.votes)::integer as votes
            from private.rounds r
            join private.round_results rr on rr.round_id = r.id
            join public.players p on p.id = rr.player_id
            where r.room_id = p_room_id and r.phase = 'revealed'
            group by p.id, p.nick, p.seat
          ) t
        )
      );
    end if;
  end if;

  -- removal-vote: the room's vote, the same for every player, the target included (decisions 3 and 9), but for
  -- me_for, which says only whether this screen's own player has given "Za". A count, never who gave them.
  v_current := private.current_round_number(p_room_id);

  select jsonb_build_object(
    'nick', p.nick,
    'votes_for', (select count(*)::integer from private.removal_backers b where b.room_id = p_room_id),
    'needed', private.removal_needed(p_room_id),
    'me_for', exists (
      select 1 from private.removal_backers b where b.room_id = p_room_id and b.player_id = v_me_id
    )
  )
  into v_removal_vote
  from private.removal_votes v
  join public.players p on p.id = v.player_id
  where v.room_id = p_room_id;

  -- The pauses that still hold a vote back, in seat order: a guest's nick and the question it ends at, no voter.
  v_removal := jsonb_build_object(
    'vote', v_removal_vote,
    'paused', (
      select coalesce(
        jsonb_agg(jsonb_build_object('nick', p.nick, 'free_from', x.free_from) order by p.seat),
        '[]'::jsonb
      )
      from private.removal_pauses x
      join public.players p on p.id = x.player_id
      where x.room_id = p_room_id and x.free_from > v_current
    )
  );

  return jsonb_build_object(
    'status', v_status,
    'role', v_role,
    'me', v_me,
    'players', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('nick', p.nick, 'host', p.user_id is not null, 'cohost', p.cohost, 'color', p.color)
          order by p.seat
        ),
        '[]'::jsonb
      )
      from public.players p
      where p.room_id = p_room_id
    ),
    'round', v_round_state,
    'requests', v_requests,
    -- S-04: which of the requests ask to come back, so a leader's screen says "chce wrócić" by their nick.
    'returning', v_returning,
    'question_list', v_question_list,
    'leader_draw', v_leader_draw,
    -- S-09: the players' link is the leaders' to share, so only a leader gets its code; nobody else learns it here.
    'link_token', case when v_leader then v_link_token end,
    -- players-only-live-channel: the topic of the room's emotes is every player's, so every player gets its key; this
    -- point is past every null above, so nobody outside the room learns it here.
    'channel_key', v_channel_key,
    'game_totals', v_game_totals,
    -- S-10: the text and its author, a leader's only.
    'proposals', v_proposals,
    -- S-10: the player's own counts, with no text and nothing about a decision (decision 5).
    'own_proposals', jsonb_build_object(
      'left', private.proposals_left(v_me_id),
      'waiting', (
        select count(*)::integer
        from private.question_proposals q
        where q.player_id = v_me_id and q.text is not null
      )
    ),
    -- game-length: the number of the game's questions, every player's: "Pytanie 7 z 15", and the lobby's count.
    'question_count', private.question_count(p_room_id),
    -- removal-vote: the vote and the pauses, every player's; who gave "Za" is nobody's.
    'removal', v_removal
  );
end;
$$;

-- Function owners and grants ------------------------------------------------------------------------------------------

-- A security definer function runs with its owner's rights; on Supabase that must be postgres. The helpers are run as
-- their caller, the definer functions, so they are postgres's too.
alter function private.removal_needed(uuid) owner to postgres;
alter function private.current_round_number(uuid) owner to postgres;
alter function private.settle_removal_vote(uuid) owner to postgres;
alter function private.remove_from_room(uuid, uuid) owner to postgres;
alter function public.remove_player(uuid, text, text) owner to postgres;
alter function public.vote_to_remove(uuid, text, text) owner to postgres;
alter function public.withdraw_removal_vote(uuid, text, text) owner to postgres;
alter function private.open_next_round(uuid, integer, text[]) owner to postgres;
alter function private.drop_round_state(uuid) owner to postgres;
alter function private.close_stale_games() owner to postgres;
alter function public.room_lobby(uuid, text) owner to postgres;

-- As in *_players_channel_key.sql: create or replace keeps a function's grants, and the revokes are repeated for every
-- function this file creates or replaces, so each one's grants read in one place.
revoke execute on function private.removal_needed(uuid) from public, anon, authenticated;
revoke execute on function private.current_round_number(uuid) from public, anon, authenticated;
revoke execute on function private.settle_removal_vote(uuid) from public, anon, authenticated;
revoke execute on function private.remove_from_room(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.remove_player(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.vote_to_remove(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.withdraw_removal_vote(uuid, text, text) from public, anon, authenticated;
revoke execute on function private.open_next_round(uuid, integer, text[]) from public, anon, authenticated;
revoke execute on function private.drop_round_state(uuid) from public, anon, authenticated;
revoke execute on function private.close_stale_games() from public, anon, authenticated;
revoke execute on function public.room_lobby(uuid, text) from public, anon, authenticated;

-- A guest has no session, and neither has a co-host: "Za" and "Cofnij" are every player's, so they are public
-- endpoints, with every check inside, as is removing a player, a co-host's move too. The room's state stays readable by
-- its guests. The helpers, private.open_next_round, private.drop_round_state and private.close_stale_games keep no
-- grant: only the definer functions and the cron job run them.
grant execute on function public.remove_player(uuid, text, text) to anon, authenticated;
grant execute on function public.vote_to_remove(uuid, text, text) to anon, authenticated;
grant execute on function public.withdraw_removal_vote(uuid, text, text) to anon, authenticated;
grant execute on function public.room_lobby(uuid, text) to anon, authenticated;
