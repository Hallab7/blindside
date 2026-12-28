CREATE TABLE assigned_history (
  player_id uuid REFERENCES accounts ON DELETE CASCADE,lesson_id uuid NOT NULL,
  opened boolean NOT NULL DEFAULT false,committed boolean NOT NULL DEFAULT false,reviewed boolean NOT NULL DEFAULT false,
  PRIMARY KEY(player_id,lesson_id)
);
INSERT INTO assigned_history(player_id,lesson_id,opened,committed,reviewed)
SELECT r.account_id,r.lesson_id,a.id IS NOT NULL,a.id IS NOT NULL,a.reflection<>''
FROM lesson_audience r JOIN lesson_attempts a ON a.account_id=r.account_id AND a.lesson_id=r.lesson_id;
INSERT INTO assigned_history(player_id,lesson_id) SELECT account_id,lesson_id FROM lesson_audience ON CONFLICT DO NOTHING;
