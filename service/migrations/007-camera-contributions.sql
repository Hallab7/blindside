ALTER TABLE session_invitations ADD COLUMN period text NOT NULL DEFAULT 'First period';
ALTER TABLE session_invitations ADD COLUMN angle text NOT NULL DEFAULT 'Touchline';
ALTER TABLE session_invitations ADD COLUMN cancelled boolean NOT NULL DEFAULT false;
CREATE TABLE camera_contributions (
  id uuid PRIMARY KEY,
  invitation_id uuid NOT NULL UNIQUE REFERENCES session_invitations,
  created_at timestamptz NOT NULL DEFAULT now(),
  session_id uuid NOT NULL REFERENCES sessions,
  host_id uuid NOT NULL REFERENCES accounts,
  contributor_id uuid NOT NULL REFERENCES accounts,
  state text NOT NULL DEFAULT 'claimed' CHECK(state IN ('claimed','ready','pending','accepted','declined','withdrawn','disputed')),
  terms jsonb,
  expires_at timestamptz,
  private_movie bytea,
  input_digest text,
  CHECK(octet_length(private_movie) BETWEEN 1 AND 33554432),
  CHECK((state IN ('pending','accepted')) = (private_movie IS NOT NULL))
);
CREATE VIEW reviewable_camera_sources AS
  SELECT c.id,c.session_id,c.host_id::text AS owner_id,'video/mp4'::text AS content_type,
         octet_length(c.private_movie) AS byte_count,c.created_at
  FROM camera_contributions c WHERE c.state='accepted' AND c.expires_at>now();
CREATE VIEW notebook_sources AS
  SELECT id,session_id,owner_id,content_type,byte_count,created_at,'owner'::text AS origin FROM session_sources
  UNION ALL
  SELECT id,session_id,owner_id,content_type,byte_count,created_at,'contributor'::text AS origin FROM reviewable_camera_sources;
CREATE INDEX camera_session ON camera_contributions(session_id);
CREATE INDEX camera_contributor ON camera_contributions(contributor_id);
