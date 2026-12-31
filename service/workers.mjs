import { reconcileRemovals } from './removal.mjs';
import { expireUploads } from './uploads.mjs';
import { processNextReview, purgeRevokedReviews } from './review-media.mjs';
import { prepareNext } from './preparation.mjs';
import { dispatchReminder } from './notifications.mjs';
import { withMediaScratch } from './hosted-media.mjs';

export async function startWorkers(pool, config) {
  await reconcileRemovals(pool, config.storage);
  async function cleanup() {
    await expireUploads(pool, config.storage);
    await purgeRevokedReviews(pool, config.storage);
    await pool.query("UPDATE camera_contributions SET state='withdrawn',private_movie=NULL WHERE private_movie IS NOT NULL AND expires_at<=now()");
    await pool.query('UPDATE team_reviews SET movie=NULL WHERE movie IS NOT NULL AND expires_at<=now()');
    await pool.query("DELETE FROM attachment_parts WHERE expires_at<=now()");
  }
  await cleanup();
  const active = new Set();
  function repeat(interval, task, failure) {
    let running = false;
    return setInterval(() => {
      if (running) return;
      running = true;
      const job = task().catch(() => console.error(failure)).finally(() => {
        running = false;
        active.delete(job);
      });
      active.add(job);
    }, interval);
  }
  const timers = [
    repeat(3000, () => Promise.all([
      pool.hostedMedia ? withMediaScratch(() => processNextReview(pool, config.storage)) : processNextReview(pool, config.storage),
      prepareNext(pool),
    ]), 'Media worker will retry.'),
    repeat(10000, () => dispatchReminder(pool), 'Reminder worker will retry.'),
    repeat(3600000, cleanup, 'Expired media cleanup will retry.'),
  ];
  return async () => {
    timers.forEach(clearInterval);
    await Promise.allSettled(active);
  };
}
