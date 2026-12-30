import webpush from 'web-push';
import { RequestProblem } from '../src/contracts.mjs';
import { transaction } from './transaction.mjs';
import { scheduleHome } from './schedule.mjs';
import { validId } from './workspace.mjs';

const kinds = Array.from({ length: 13 }, (_, i) => 'N' + String(i + 1).padStart(2, '0'));
const invalid = () => {
  throw new RequestProblem('invalid_request', 400);
};
const env = process.env;
const copy = { title: 'Blindside', body: 'A practice update is ready.' };
function providers() {
  return {
    web: !!(env.BLINDSIDE_VAPID_PUBLIC && env.BLINDSIDE_VAPID_PRIVATE && env.BLINDSIDE_VAPID_SUBJECT),
  };
}
function checkTarget(target) {
  let address;
  try {
    address = new URL(target.endpoint);
  } catch {
    invalid();
  }
  const allowed = [
    'fcm.googleapis.com',
    'updates.push.services.mozilla.com',
    'web.push.apple.com',
    'notify.windows.com',
  ];
  if (
    address.protocol !== 'https:' ||
    address.username ||
    address.password ||
    address.port ||
    !allowed.some((h) => address.hostname === h || address.hostname.endsWith('.' + h)) ||
    ![target.keys?.p256dh, target.keys?.auth].every(
      (k) => typeof k === 'string' && /^[\w-]{16,140}$/.test(k),
    )
  )
    invalid();
  return { endpoint: address.href, keys: { p256dh: target.keys.p256dh, auth: target.keys.auth } };
}
export async function reminderSettings(pool, actor, input) {
  if (input) {
    if (input.action === 'disable') {
      await pool.query('DELETE FROM reminder_devices WHERE owner_id=$1 AND device_id=$2', [
        actor.accountId,
        actor.deviceId,
      ]);
    } else {
      if (input.channel !== 'web') invalid();
      if (!providers().web)
        throw new RequestProblem('unavailable', 503);
      if (
        !Array.isArray(input.classes) ||
        input.classes.length > 13 ||
        input.classes.some((k) => !kinds.includes(k)) ||
        !input.target ||
        ![input.quietStart, input.quietEnd].every((h) => Number.isInteger(h) && h >= 0 && h <= 23) ||
        typeof input.primary !== 'boolean'
      )
        invalid();
      try {
        new Intl.DateTimeFormat('en', { timeZone: input.zone }).format();
      } catch {
        invalid();
      }
      const target = checkTarget(input.target);
      await transaction(pool, async (db) => {
        await db.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE', [actor.accountId]);
        if (input.primary)
          await db.query(
            'UPDATE reminder_devices SET active=false WHERE owner_id=$1 AND primary_device',
            [actor.accountId],
          );
        await db.query(
          `INSERT INTO reminder_devices(device_id,owner_id,channel,target,classes,zone,quiet_start,quiet_end,primary_device)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(device_id) DO UPDATE SET channel=excluded.channel,target=excluded.target,classes=excluded.classes,
          zone=excluded.zone,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,primary_device=excluded.primary_device,active=true,next_check=now()`,
          [
            actor.deviceId,
            actor.accountId,
            input.channel,
            target,
            input.classes,
            input.zone,
            input.quietStart,
            input.quietEnd,
            input.primary,
          ],
        );
      });
    }
  }
  const device = (
    await pool.query(
      'SELECT channel,classes,zone,quiet_start AS "quietStart",quiet_end AS "quietEnd",active,primary_device AS "primary" FROM reminder_devices WHERE owner_id=$1 AND device_id=$2',
      [actor.accountId, actor.deviceId],
    )
  ).rows[0];
  return {
    providers: providers(),
    publicKey: providers().web ? env.BLINDSIDE_VAPID_PUBLIC : null,
    device: device ?? null,
    kinds,
  };
}
async function deliver(device) {
  const result = await webpush.sendNotification(device.target, JSON.stringify(copy), {
    TTL: 120,
    timeout: 12000,
    vapidDetails: {
      subject: env.BLINDSIDE_VAPID_SUBJECT,
      publicKey: env.BLINDSIDE_VAPID_PUBLIC,
      privateKey: env.BLINDSIDE_VAPID_PRIVATE,
    },
  });
  return String(result.statusCode);
}
export async function dispatchReminder(pool, send = deliver) {
  const device = (
    await pool.query(`UPDATE reminder_devices SET next_check=now()+interval '1 minute' WHERE device_id=(SELECT r.device_id FROM reminder_devices r
    JOIN device_sessions s ON s.id=r.device_id WHERE r.channel='web' AND r.active AND s.expires_at>now() AND r.next_check<=now() ORDER BY r.next_check LIMIT 1 FOR UPDATE OF r SKIP LOCKED) RETURNING *`)
  ).rows[0];
  if (!device) return false;
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: device.zone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(new Date()),
  );
  const quiet =
    device.quiet_start > device.quiet_end
      ? hour >= device.quiet_start || hour < device.quiet_end
      : hour >= device.quiet_start && hour < device.quiet_end;
  if (quiet) return true;
  const home = await scheduleHome(pool, { accountId: device.owner_id, deviceId: device.device_id });
  for (const e of home.events) {
    if (
      !device.classes.includes(e.kind) ||
      (e.due && Date.parse(e.due) > Date.now()) ||
      (e.kind === 'N09' && home.timer.state !== 'finished')
    )
      continue;
    const claim = await pool.query(
      `INSERT INTO notification_deliveries(device_id,event_key,state)
      SELECT device_id,$2,'submitted' FROM reminder_devices WHERE device_id=$1 AND active ON CONFLICT DO NOTHING RETURNING device_id`,
      [device.device_id, e.key],
    );
    if (!claim.rowCount) continue;
    let state = 'unconfirmed',
      receipt = null;
    try {
      receipt = await send(device);
      state = 'sent';
    } catch {}
    await pool.query(
      'UPDATE notification_deliveries SET state=$3,receipt=$4,updated_at=now() WHERE device_id=$1 AND event_key=$2',
      [device.device_id, e.key, state, receipt],
    );
    break;
  }
  return true;
}
export async function noteDeviceEvent(pool, actor, input) {
  if (
    !['N03', 'N11', 'N12'].includes(input?.kind) ||
    !validId(input.entity) ||
    typeof input.clear !== 'boolean'
  )
    invalid();
  const key = [actor.accountId, actor.deviceId, input.kind, input.entity];
  if (input.clear)
    await pool.query(
      'DELETE FROM device_events WHERE owner_id=$1 AND device_id=$2 AND kind=$3 AND entity=$4',
      key,
    );
  else
    await pool.query(
      `INSERT INTO device_events VALUES($1,$2,$3,$4,now()+interval '24 hours') ON CONFLICT(device_id,kind,entity) DO UPDATE SET expires_at=excluded.expires_at`,
      key,
    );
  return { received: true };
}
