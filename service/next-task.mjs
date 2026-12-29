import { lessonVisibility } from './lessons.mjs';

// Only return a task that can still be opened by this account. In particular,
// this read uses the same source and lesson visibility rules as playback.
export async function nextNotebookTask(pool, owner) {
  const result = await pool.query(
    `
    WITH accessible AS (
      SELECT l.id,l.question,l.source_id,l.team_review_id,l.author_id,l.family_id,l.version,
             l.command->>'cutMs' AS cut_ms,l.published_at
      FROM lessons l WHERE ${lessonVisibility}
    ), candidates AS (
      SELECT s.id, s.draft->>'title' AS title,
             CASE WHEN src.id IS NULL THEN 'upload' WHEN mark.note IS NULL THEN 'mark' ELSE 'write' END AS action,
             mark.note->>'id' AS moment,src.id AS source, greatest(s.edited_at,src.created_at) AS activity,
             (SELECT max(cursor) FROM session_changes WHERE owner_id=s.owner_id AND session_id=s.id) AS cursor
      FROM sessions s
      LEFT JOIN LATERAL (
        SELECT id,created_at FROM notebook_sources WHERE session_id=s.id AND owner_id=s.owner_id
        ORDER BY created_at DESC,id LIMIT 1
      ) src ON true
      LEFT JOIN LATERAL (
        SELECT n.note FROM jsonb_array_elements(s.draft->'playbackNotes') WITH ORDINALITY n(note,ord)
        JOIN notebook_sources ns ON ns.id::text=n.note->>'sourceId' AND ns.session_id=s.id AND ns.owner_id=s.owner_id
        WHERE NOT EXISTS (SELECT 1 FROM accessible a WHERE a.author_id=$1::uuid AND a.team_review_id IS NULL
          AND a.source_id=ns.id AND a.cut_ms=round((n.note->>'playbackUs')::numeric/1000)::text)
        ORDER BY n.ord DESC LIMIT 1
      ) mark ON true
      WHERE s.owner_id=$1::uuid::text AND (mark.note IS NOT NULL OR NOT EXISTS (
        SELECT 1 FROM accessible a WHERE a.author_id=$1::uuid AND a.source_id=src.id))
      UNION ALL
      SELECT l.id,l.question,
        CASE WHEN a.id IS NULL THEN 'answer' WHEN btrim(a.reflection)='' THEN 'reflect' ELSE 'cue' END,
        NULL,NULL::uuid,greatest(l.published_at,a.response_at,a.edited_at),NULL
      FROM accessible l LEFT JOIN lesson_attempts a ON a.lesson_id=l.id AND a.account_id=$1
      WHERE (a.id IS NOT NULL OR l.author_id=$1)
        AND (a.command->>'choice' IS DISTINCT FROM 'Skip' OR a.revealed_skip)
        AND NOT EXISTS (SELECT 1 FROM accessible newer WHERE newer.family_id=l.family_id AND newer.version>l.version)
        AND NOT EXISTS (SELECT 1 FROM practice_cues c WHERE c.lesson_id=l.id AND c.player_id=$1)
    )
    SELECT id,title,action,moment,source FROM candidates ORDER BY activity DESC NULLS LAST,cursor DESC NULLS LAST,id LIMIT 1
  `,
    [owner],
  );
  return result.rows[0] ?? null;
}
