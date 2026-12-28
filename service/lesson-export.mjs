import { PDFDocument, StandardFonts } from 'pdf-lib';
import { zipSync, strToU8 } from 'fflate';
import { RequestProblem } from '../src/contracts.mjs';
import { lessonDetail, drawings } from './lessons.mjs';

export async function exportLesson(pool, actor, id) {
  const lesson = await lessonDetail(pool, actor, id);
  if (!lesson.outcome || !lesson.author) throw new RequestProblem('unavailable', 404);
  async function ownedAssets() {
    const result = await pool.query(
      `SELECT l.command,l.approach,l.reveal,l.angle_b FROM lessons l
      JOIN session_sources s ON s.id=l.source_id AND s.owner_id=l.author_id::text
      WHERE l.id=$1 AND l.author_id=$2 AND l.team_review_id IS NULL AND EXISTS(SELECT 1 FROM notebook_sources n WHERE n.id=s.id)
      AND NOT EXISTS(SELECT 1 FROM reported_sources h WHERE h.source_id=l.source_b) AND (l.source_b IS NULL OR EXISTS
      (SELECT 1 FROM session_sources b WHERE b.id=l.source_b AND b.owner_id=l.author_id::text))`,
      [id, actor],
    );
    if (!result.rowCount) throw new RequestProblem('unavailable', 404);
    return result.rows[0];
  }
  const media = await ownedAssets();
  const layers = await drawings(pool, actor, id);
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  let page = document.addPage(),
    y = page.getHeight() - 48;
  const notes = [
    lesson.question,
    'Version ' + lesson.version,
    'First response: ' + lesson.response.choice,
    lesson.response.reason,
    'Recorded outcome: ' + lesson.outcome,
    'Reflection: ' + lesson.reflection,
    ...layers.map((l) => l.angle + ' ' + l.timeMs + ' ms: ' + l.note),
  ];
  for (const paragraph of notes) {
    const safe = Array.from(paragraph)
      .map((char) => (font.getCharacterSet().includes(char.codePointAt(0)) ? char : '?'))
      .join('');
    for (const line of safe.match(/.{1,70}(?:\s|$)|.{1,70}/g) || ['']) {
      if (y < 50) {
        page = document.addPage();
        y = page.getHeight() - 48;
      }
      page.drawText(line.trim(), { x: 48, y, size: 11, font });
      y -= 16;
    }
    y -= 8;
  }
  const files = {
    'approach.mp4': media.approach,
    'reveal.mp4': media.reveal,
    'practice.pdf': await document.save(),
    'lesson.json': strToU8(
      JSON.stringify(
        {
          version: 1,
          lesson,
          range: {
            unit: 'milliseconds',
            start: media.command.startMs,
            cut: media.command.cutMs,
            end: media.command.endMs,
          },
          drawingCoordinates: 'normalized displayed frame',
          layers,
        },
        null,
        2,
      ),
    ),
  };
  if (media.angle_b) files['opposite.mp4'] = media.angle_b;
  const bytes = Buffer.from(zipSync(files, { level: 0 }));
  await ownedAssets();
  return { bytes, type: 'application/zip', size: bytes.length };
}
