ALTER TABLE lesson_drawings ADD COLUMN revision integer NOT NULL DEFAULT 1;
CREATE TABLE drawing_history (
  drawing_id uuid NOT NULL REFERENCES lesson_drawings ON DELETE CASCADE,
  revision integer NOT NULL,
  points jsonb NOT NULL,
  note text NOT NULL,
  PRIMARY KEY (drawing_id, revision)
);

CREATE FUNCTION retain_drawing_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO drawing_history VALUES (OLD.id, OLD.revision, OLD.points, OLD.note);
  NEW.revision := OLD.revision + 1;
  RETURN NEW;
END;
$$;

CREATE TRIGGER retain_prior_drawing BEFORE UPDATE OF points, note ON lesson_drawings
FOR EACH ROW WHEN ((OLD.points, OLD.note) IS DISTINCT FROM (NEW.points, NEW.note))
EXECUTE FUNCTION retain_drawing_edit();
