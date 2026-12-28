ALTER TABLE team_memberships
  ADD COLUMN squad text NOT NULL DEFAULT '',
  ADD COLUMN groups text[] NOT NULL DEFAULT '{}';
