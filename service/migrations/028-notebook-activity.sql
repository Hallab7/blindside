-- Preserve unknown dates for older records. Their change cursors and source
-- dates still order the notebook without inventing an activity at migration.
ALTER TABLE sessions ADD COLUMN edited_at timestamptz;
ALTER TABLE sessions ALTER COLUMN edited_at SET DEFAULT now();
ALTER TABLE lessons ADD COLUMN published_at timestamptz;
ALTER TABLE lessons ALTER COLUMN published_at SET DEFAULT now();
ALTER TABLE lesson_attempts ADD COLUMN edited_at timestamptz;

CREATE FUNCTION stamp_notebook_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.edited_at = now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER session_activity BEFORE UPDATE OF draft ON sessions
FOR EACH ROW WHEN (OLD.draft IS DISTINCT FROM NEW.draft) EXECUTE FUNCTION stamp_notebook_edit();
CREATE TRIGGER reflection_activity BEFORE UPDATE OF reflection ON lesson_attempts
FOR EACH ROW WHEN (OLD.reflection IS DISTINCT FROM NEW.reflection) EXECUTE FUNCTION stamp_notebook_edit();
