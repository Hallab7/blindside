import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {basename} from 'node:path';
const files=process.argv.slice(2);
if(!files.length)throw new Error('Supply built artifacts to fingerprint.');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const manifest={revision:git('rev-parse','HEAD'),uncommitted:!!git('status','--porcelain','--untracked-files=normal'),generated:new Date().toISOString(),artifacts:[]};
for(const path of files){
  const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
  manifest.artifacts.push({file:basename(path),bytes:(await stat(path)).size,sha256:hash.digest('hex')});
}
await mkdir('.local/release',{recursive:true});await writeFile('.local/release/artifacts.json',JSON.stringify(manifest,null,2));
console.log(JSON.stringify(manifest,null,2));
