import { randomUUID } from 'node:crypto';
import { validId } from './workspace.mjs';
import { RequestProblem } from '../src/contracts.mjs';

export async function workspaces(pool, accountId) {
  const result = await pool.query(`
    SELECT w.id,w.name,m.role,'team' AS kind FROM team_workspaces w
    JOIN team_memberships m ON m.workspace_id=w.id
    WHERE m.account_id=$1 ORDER BY w.name,w.id`,[accountId]);
  return [{ id:accountId, name:'Personal notebook', kind:'personal', role:'owner' }, ...result.rows];
}

export async function createTeamWorkspace(pool, accountId, input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!validId(input?.operationId) || !name || name.length>100) throw new RequestProblem('invalid_request',400);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(`
      INSERT INTO team_workspaces(id,owner_id,name,operation_id,manager_id) VALUES($1,$2,$3,$4,$2)
      ON CONFLICT(owner_id,operation_id) DO UPDATE SET name=team_workspaces.name
      WHERE team_workspaces.name=excluded.name AND team_workspaces.manager_id=$2 RETURNING id,name`,
      [randomUUID(),accountId,name,input.operationId]);
    if (!result.rowCount) throw new RequestProblem('operation_conflict',409);
    const team = result.rows[0];
    await client.query("INSERT INTO team_memberships VALUES($1,$2,'manager') ON CONFLICT DO NOTHING",[team.id,accountId]);
    await client.query('COMMIT');
    return {...team,kind:'team',role:'manager'};
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
