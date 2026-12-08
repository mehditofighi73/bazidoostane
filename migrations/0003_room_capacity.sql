alter table rooms add column if not exists player_count int not null default 0;

update rooms r
set player_count = (
  select count(*)::int from players p where p.room_code = r.code
)
where player_count = 0;
