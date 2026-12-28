CREATE TABLE removal_records (
  id uuid PRIMARY KEY, category text NOT NULL, completed_at timestamptz NOT NULL DEFAULT now(),
  partner_followup boolean NOT NULL DEFAULT false
);
CREATE TABLE reported_sources (
  source_id uuid NOT NULL,case_id uuid REFERENCES support_cases,PRIMARY KEY(source_id,case_id)
);
CREATE OR REPLACE VIEW notebook_sources AS
  SELECT id,session_id,owner_id,content_type,byte_count,created_at,'owner'::text AS origin FROM session_sources s
  WHERE NOT EXISTS(SELECT 1 FROM reported_sources h WHERE h.source_id=s.id)
  UNION ALL
  SELECT id,session_id,owner_id,content_type,byte_count,created_at,'contributor'::text AS origin FROM reviewable_camera_sources s
  WHERE NOT EXISTS(SELECT 1 FROM reported_sources h WHERE h.source_id=s.id);
CREATE OR REPLACE VIEW available_team_reviews AS
 SELECT r.id,r.team_id,r.title,r.expires_at,s.account_id FROM team_reviews r
 JOIN team_review_recipients s ON s.review_id=r.id
 JOIN team_memberships m ON m.tenure_id=s.tenure_id AND m.workspace_id=r.team_id AND m.account_id=s.account_id
 JOIN team_memberships author ON author.account_id=r.owner_id AND author.workspace_id=r.team_id AND author.role IN ('coach','manager')
 JOIN notebook_sources clip ON clip.id=r.source_id
 WHERE NOT r.withdrawn AND r.expires_at>now() AND r.movie IS NOT NULL;

-- Apply deletion behavior to the original single-column foreign keys. Personal cues and
-- independent field notes survive removal of a lesson or session that they reference.
DO $$
DECLARE fk record;
BEGIN
  FOR fk IN SELECT c.conname,c.conrelid::regclass child,c.confrelid::regclass parent,
      a.attname child_key,b.attname parent_key
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
    JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attnum=c.confkey[1]
    WHERE c.contype='f' AND c.connamespace=current_schema()::regnamespace
      AND c.confdeltype='a' AND array_length(c.conkey,1)=1 AND c.confrelid::regclass::text IN
      ('accounts','sessions','team_workspaces','change_heads','session_invitations','team_reviews','session_sources','angle_maps','match_periods','lessons','practice_cues')
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I, ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s(%I) ON DELETE %s',
      fk.child,fk.conname,fk.conname,fk.child_key,fk.parent,fk.parent_key,
      CASE WHEN (fk.child::text='practice_cues' AND fk.child_key='lesson_id') OR
        (fk.child::text='field_logs' AND fk.child_key='session_id') THEN 'SET NULL' ELSE 'CASCADE' END);
  END LOOP;
END $$;
