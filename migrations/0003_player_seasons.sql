-- Every player's record per CPL season, so history survives after CPL moves on to a new season.
-- One row per player, division and team (a sub can show up on more than one team).
CREATE TABLE IF NOT EXISTS player_seasons (
  cpl_player_id TEXT NOT NULL,
  division_id   TEXT NOT NULL,
  team          TEXT NOT NULL,
  name          TEXT NOT NULL,
  gender        TEXT CHECK (gender IN ('M', 'F')),
  season        TEXT NOT NULL,
  division      TEXT NOT NULL,
  is_captain    INTEGER NOT NULL DEFAULT 0,
  wins          INTEGER NOT NULL DEFAULT 0,
  losses        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (cpl_player_id, division_id, team)
);
