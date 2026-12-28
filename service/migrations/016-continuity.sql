CREATE TABLE lesson_checkpoints (
  owner_id uuid REFERENCES accounts,lesson_id uuid REFERENCES lessons,revision integer NOT NULL,
  phase text NOT NULL,position_ms integer NOT NULL,operation_id uuid NOT NULL,PRIMARY KEY(owner_id,lesson_id)
);
CREATE TABLE reflection_receipts (
  owner_id uuid REFERENCES accounts,operation_id uuid NOT NULL,lesson_id uuid REFERENCES lessons,
  original text NOT NULL,edited text NOT NULL,PRIMARY KEY(owner_id,operation_id)
);
