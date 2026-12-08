-- Practice uploads that were later deleted left players behind with no games
-- (e.g. first-name-only "Kelsey" next to CPL's "Kelsey Miller"). Remove them.
DELETE FROM players WHERE id NOT IN (
  SELECT a1 FROM games UNION SELECT a2 FROM games UNION SELECT b1 FROM games UNION SELECT b2 FROM games);
