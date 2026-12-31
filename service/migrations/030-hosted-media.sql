ALTER TABLE original_parts ADD COLUMN payload bytea;

CREATE TABLE media_objects (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  object_key text NOT NULL UNIQUE,
  review_id uuid REFERENCES review_jobs ON DELETE CASCADE,
  byte_count bigint NOT NULL CHECK (byte_count > 0)
);
CREATE INDEX media_objects_review ON media_objects(review_id);
CREATE TABLE media_blocks (
  object_id bigint REFERENCES media_objects ON DELETE CASCADE,
  ordinal integer NOT NULL,
  payload bytea NOT NULL,
  PRIMARY KEY(object_id, ordinal)
);
CREATE TABLE removal_journal (
  id uuid PRIMARY KEY,
  marker jsonb NOT NULL
);

CREATE TABLE attachment_parts (
  owner_id uuid REFERENCES accounts ON DELETE CASCADE,
  target text NOT NULL, batch uuid NOT NULL, ordinal int NOT NULL,
  total int NOT NULL, payload bytea NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '1 hour',
  PRIMARY KEY(owner_id,target,batch,ordinal)
);
