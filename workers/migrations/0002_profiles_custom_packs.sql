-- Applied to bazidoostane-db for the v2 player profile and custom-pack model.
ALTER TABLE players ADD COLUMN avatar TEXT NOT NULL DEFAULT '✨';
ALTER TABLE rooms ADD COLUMN pack_name TEXT NOT NULL DEFAULT '';
