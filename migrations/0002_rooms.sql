create table if not exists rooms (
  code text primary key,
  pack_id text not null,
  question_count int not null,
  player_count int not null default 0,
  question_ids text not null default '',
  status text not null default 'lobby',
  question_index int not null default 0,
  deadline_ms bigint,
  duration_seconds int not null default 30,
  results_json text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists players (
  id text primary key,
  room_code text not null references rooms (code) on delete cascade,
  token text not null,
  nickname text not null,
  is_host boolean not null default false,
  is_bot boolean not null default false,
  joined_at timestamptz not null default now()
);

create index if not exists players_room_idx on players (room_code);
create unique index if not exists players_room_nick_idx on players (room_code, lower(nickname));

create table if not exists votes (
  room_code text not null references rooms (code) on delete cascade,
  question_index int not null,
  voter_id text not null,
  target_id text not null,
  primary key (room_code, question_index, voter_id)
);

create index if not exists votes_room_idx on votes (room_code);
