import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {cp,mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import pg from 'pg';
import {reconcileRemovals} from '../service/removal.mjs';
const run=promisify(execFile);

export async function backupForRehearsal({pool,schema,storage,owner,digest}){
  if(!/^account_[a-f0-9]{32}$/.test(schema))throw new Error('Expected disposable test schema.');
  const dbUrl=new URL(process.env.BLINDSIDE_TEST_DATABASE_URL);
  if(dbUrl.hostname!=='127.0.0.1' || dbUrl.username!=='blindside_test')throw new Error('Requires disposable local PostgreSQL.');
  const directory=await mkdtemp(join(tmpdir(),'blindside-recovery-'));
  const archive=join(directory,'snapshot.dump'),files=join(directory,'files');
  const env={...process.env,PGHOST:dbUrl.hostname,PGPORT:dbUrl.port,PGUSER:dbUrl.username,PGPASSWORD:decodeURIComponent(dbUrl.password)};
  const binary=name=>process.env.PG_BIN?join(process.env.PG_BIN,name):name;
  const database='restore_'+randomUUID().replaceAll('-','');
  await run(binary('pg_dump'),['-Fc','-n',schema,'-f',archive,'-d',dbUrl.pathname.slice(1)],{env,windowsHide:true});
  await cp(join(storage,'originals'),join(files,'originals'),{recursive:true});
  return async function verifyAfterDeletion(){
    let copy;
    await pool.query('CREATE DATABASE '+database);
    try{
      await run(binary('pg_restore'),['--exit-on-error','--no-owner','-d',database,archive],{env,windowsHide:true});
      dbUrl.pathname='/'+database;
      copy=new pg.Pool({connectionString:dbUrl.toString(),options:'-c search_path='+schema});
      const object=join(files,'originals',owner,digest);
      assert.equal(createHash('sha256').update(await readFile(object)).digest('hex'),digest);
      assert.equal((await copy.query('SELECT 1 FROM accounts WHERE id=$1',[owner])).rowCount,1);
      await cp(join(storage,'removals'),join(files,'removals'),{recursive:true});
      await reconcileRemovals(copy,files);
      assert.equal((await copy.query('SELECT 1 FROM accounts WHERE id=$1',[owner])).rowCount,0);
      await assert.rejects(readFile(object),{code:'ENOENT'});
      console.log('Restored actual PostgreSQL dump and media into an isolated database and reconciled subsequent removal.');
    }finally{if(copy)await copy.end();await pool.query('DROP DATABASE '+database);await rm(directory,{recursive:true,force:true});}
  };
}
