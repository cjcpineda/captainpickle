-- Winter 2026: CPL switched to gender leagues (separate men's and women's divisions).
-- Pickleball Kingdom Tinton Falls fields a 4.0 Women's and a 4.0 Men's team.
INSERT INTO teams (name, division_id, division) VALUES
  ('Pickleball Kingdom Tinton Falls', 'a0d5ca8d-87ff-4306-aca7-92f246aac972', 'NJ / PA 4.0 Womens'),
  ('Pickleball Kingdom Tinton Falls', '022234f5-69a1-4844-b9a2-4b5b4714fe37', 'NJ / PA 4.0 Mens')
  ON CONFLICT (name, division_id) DO UPDATE SET division = excluded.division;

-- CJ and Gabby captain the women's team this season. Passwords are unchanged.
UPDATE captains
  SET team_id = (SELECT id FROM teams WHERE name = 'Pickleball Kingdom Tinton Falls'
                   AND division_id = 'a0d5ca8d-87ff-4306-aca7-92f246aac972')
  WHERE email = 'cjcpineda@gmail.com' OR name LIKE 'Gabby%' OR email LIKE 'gabby%';
