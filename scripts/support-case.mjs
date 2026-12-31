import {environment} from '../service/environment.mjs';
import {openEnvironment} from '../service/bootstrap.mjs';
import {validId} from '../service/workspace.mjs';
import {transaction} from '../service/transaction.mjs';
import {recordMarker} from '../service/removal.mjs';

const [action,id,disposition]=process.argv.slice(2);
const pool=await openEnvironment(environment());
try{
  if(action==='list'){
    console.table((await pool.query("SELECT id,kind,state,created_at FROM support_cases WHERE state='open' ORDER BY created_at")).rows);
  }else if(action==='resolve' && validId(id) && ['hold','release'].includes(disposition)){
    const receipt=await transaction(pool,async db=>{
      const row=await db.query("UPDATE support_cases SET state='closed',resolution=$2,resolved_at=now() WHERE id=$1 AND state='open' RETURNING id",[id,disposition]);
      if(!row.rowCount)throw new Error('Unknown or already closed case.');
      if(disposition==='release'){
        await recordMarker(environment().storage,{id,category:'released',sources:[]},pool.hostedMedia ? db : null);
        await db.query('DELETE FROM reported_sources WHERE case_id=$1',[id]);
      }
      return row.rows[0].id;
    });console.log('Resolved case '+receipt);
  }else if(action==='show' && validId(id)){
    const row=await pool.query('SELECT kind,reference,description,reply_to,state FROM support_cases WHERE id=$1',[id]);
    if(!row.rowCount)throw new Error('Unknown case.');console.log(JSON.stringify(row.rows[0]));
  }else throw new Error('Use list, show <receipt>, or resolve <receipt> hold|release.');
}finally{await pool.end();}
