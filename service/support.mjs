import {randomUUID} from 'node:crypto';
import {RequestProblem} from '../src/contracts.mjs';
import {transaction} from './transaction.mjs';
export async function fileReport(pool,input){
  if(!['withdrawal','accessibility','support','abuse','account removal'].includes(input?.kind)||
    typeof input.reference!=='string'||input.reference.length>200||
    typeof input.description!=='string'||!input.description.trim()||input.description.length>1600||
    typeof input.email!=='string'||input.email.length>254||(input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)))throw new RequestProblem('invalid_request',400);
  return transaction(pool,async db=>{
    const id=randomUUID();
    await db.query('INSERT INTO support_cases(id,kind,reference,description,reply_to) VALUES($1,$2,$3,$4,$5)',[id,input.kind,input.reference.trim(),input.description.trim(),input.email.trim()]);
    return {receipt:id};
  });
}
