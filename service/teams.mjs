import { randomUUID } from 'node:crypto';
import { RequestProblem } from '../src/contracts.mjs';
import { validId } from './workspace.mjs';
import { transaction } from './transaction.mjs';

function unavailable() {
  throw new RequestProblem('unavailable', 404);
}
function invalid() {
  throw new RequestProblem('invalid_request', 400);
}

export async function roster(pool, actor, teamId) {
  if (!validId(teamId)) unavailable();
  const result = await pool.query(
    `
    SELECT m.account_id AS id, a.email, m.role, m.position, m.season, m.squad, m.groups
    FROM team_memberships m JOIN accounts a ON a.id=m.account_id
    WHERE m.workspace_id=$1 AND EXISTS (
      SELECT 1 FROM team_memberships WHERE workspace_id=$1 AND account_id=$2)
    ORDER BY (m.role='manager') DESC, a.email`,
    [teamId, actor.accountId],
  );
  if (!result.rowCount) unavailable();
  return result.rows;
}

export async function offers(pool, email) {
  const result = await pool.query(
    `
    SELECT o.id,w.name,o.role,o.position,o.season FROM team_offers o
    JOIN team_workspaces w ON w.id=o.workspace_id
    WHERE o.email=$1 AND o.expires_at>now() ORDER BY w.name`,
    [email],
  );
  return result.rows;
}

export async function joinTeam(pool, actor, offerId) {
  if (!validId(offerId)) unavailable();
  return transaction(pool, async (client) => {
    const team = await client.query(
      `SELECT w.id FROM team_workspaces w JOIN team_offers o ON o.workspace_id=w.id
      WHERE o.id=$1 AND o.email=$2 FOR UPDATE OF w`,
      [offerId, actor.email],
    );
    if (!team.rowCount) unavailable();
    const offer = await client.query(
      `DELETE FROM team_offers WHERE id=$1 AND email=$2 AND expires_at>now()
      RETURNING workspace_id, role, position, season`,
      [offerId, actor.email],
    );
    if (!offer.rowCount) unavailable();
    const row = offer.rows[0];
    await client.query(
      `INSERT INTO team_memberships(workspace_id,account_id,role,position,season)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(workspace_id,account_id) DO NOTHING`,
      [row.workspace_id, actor.accountId, row.role, row.position, row.season],
    );
    return { teamId: row.workspace_id };
  });
}

export async function manageTeam(pool, actor, teamId, input) {
  if (!validId(teamId)) unavailable();
  return transaction(pool, async (client) => {
    const team = await client.query('SELECT manager_id FROM team_workspaces WHERE id=$1 FOR UPDATE', [
      teamId,
    ]);
    if (!team.rowCount) unavailable();
    if (input?.action === 'leave' && team.rows[0].manager_id !== actor.accountId) {
      const removed = await client.query(
        'DELETE FROM team_memberships WHERE workspace_id=$1 AND account_id=$2',
        [teamId, actor.accountId],
      );
      if (!removed.rowCount) unavailable();
      return { teamId };
    }
    if (team.rows[0].manager_id !== actor.accountId) unavailable();
    if (input?.action === 'invite') {
      const email = input.email?.trim?.().toLowerCase();
      const { role, position = '', season = '' } = input;
      if (
        !email ||
        email.length > 254 ||
        !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email) ||
        !['player', 'coach'].includes(role) ||
        typeof position !== 'string' ||
        position.length > 80 ||
        typeof season !== 'string' ||
        season.length > 80 ||
        email === actor.email
      )
        invalid();
      const result = await client.query(
        `INSERT INTO team_offers(id,workspace_id,email,role,position,season,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,now()+interval '7 days')
        ON CONFLICT(workspace_id,email) DO UPDATE SET role=excluded.role,position=excluded.position,
        season=excluded.season,expires_at=excluded.expires_at RETURNING id`,
        [randomUUID(), teamId, email, role, position.trim(), season.trim()],
      );
      return result.rows[0];
    }
    if (!validId(input?.memberId)) invalid();
    if (input.action === 'labels') {
      const { position, season, squad, groups } = input;
      if (
        ![position, season, squad].every((value) => typeof value === 'string' && value.length <= 80) ||
        !Array.isArray(groups) ||
        groups.length > 20 ||
        !groups.every((group) => typeof group === 'string' && group.trim() && group.length <= 80)
      )
        invalid();
      const result = await client.query(
        `UPDATE team_memberships SET position=$3, season=$4, squad=$5, groups=$6
        WHERE workspace_id=$1 AND account_id=$2 RETURNING account_id`,
        [
          teamId,
          input.memberId,
          position.trim(),
          season.trim(),
          squad.trim(),
          [...new Set(groups.map((group) => group.trim()))],
        ],
      );
      if (!result.rowCount) unavailable();
      return { teamId };
    }
    if (input.memberId === actor.accountId) invalid();
    const member = await client.query(
      'SELECT account_id FROM team_memberships WHERE workspace_id=$1 AND account_id=$2',
      [teamId, input.memberId],
    );
    if (!member.rowCount) unavailable();
    if (input.action === 'remove') {
      await client.query('DELETE FROM team_memberships WHERE workspace_id=$1 AND account_id=$2', [
        teamId,
        input.memberId,
      ]);
    } else if (input.action === 'transfer') {
      const recent = await client.query(
        "SELECT 1 FROM device_sessions WHERE id=$1 AND account_id=$2 AND created_at > now()-interval '15 minutes'",
        [actor.deviceId, actor.accountId],
      );
      if (!recent.rowCount) throw new RequestProblem('unauthenticated', 401);
      await client.query('UPDATE team_workspaces SET manager_id=$2 WHERE id=$1', [
        teamId,
        input.memberId,
      ]);
      await client.query(
        `UPDATE team_memberships SET role=CASE WHEN account_id=$2 THEN 'manager' ELSE 'coach' END
        WHERE workspace_id=$1 AND account_id IN ($2,$3)`,
        [teamId, input.memberId, actor.accountId],
      );
      await client.query('DELETE FROM team_offers WHERE workspace_id=$1', [teamId]);
    } else invalid();
    return { teamId };
  });
}
