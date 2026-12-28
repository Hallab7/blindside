CREATE TABLE session_invitations (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES accounts,
  recipient_email text NOT NULL,
  session_id uuid NOT NULL REFERENCES sessions,
  purpose text NOT NULL CHECK (purpose = 'contribute'),
  expires_at timestamptz NOT NULL,
  claimed_by uuid REFERENCES accounts,
  operation_id uuid NOT NULL,
  UNIQUE(owner_id, operation_id)
);
