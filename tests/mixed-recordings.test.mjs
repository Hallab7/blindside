import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {alignmentResult} from '../src/alignment.mjs';

const ffmpeg = process.env.BLINDSIDE_FFMPEG || 'ffmpeg';
function run(args) {
  return execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-nostdin',...args],{encoding:'utf8'});
}
function encode(file,rate,delay,varyCadence) {
  const flashes = [0.5,2.137,3.5].map(t => `between(t,${t+delay},${t+delay+0.1})`).join('+');
  const filter = `drawbox=color=white:t=fill:enable='${flashes}'` + (varyCadence ? ",select='not(eq(mod(n,5),2))'" : '');
  run(['-f','lavfi','-i','color=black:s=96x64:r='+rate+':d=4.25','-vf',filter,'-fps_mode','vfr','-c:v','libx264','-pix_fmt','yuv420p',file]);
}
function measure(file) {
  const metadata=run(['-i',file,'-vf','signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-','-f','null','-']);
  const frames=[...metadata.matchAll(/pts_time:([\d.]+)\s+lavfi\.signalstats\.YAVG=([\d.]+)/g)]
    .map(match => ({time:Math.round(Number(match[1])*1e6),bright:Number(match[2])>180}));
  const events=frames.filter((frame,index) => frame.bright && !frames[index-1]?.bright).map(frame=>frame.time);
  assert.equal(events.length,3);
  const intervals=new Set(frames.slice(1).map((frame,index) => Math.round((frame.time-frames[index].time)/1000)));
  return {events,intervals};
}

test('align a constant-rate recording and a variable-rate recording against a third visible flash',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'blindside-clocks-'));
  try {
    const near=join(folder,'near.mp4'),far=join(folder,'far.mp4');
    encode(near,30,0,false);
    encode(far,60,0.2,true);
    const a=measure(near),b=measure(far);
    assert.deepEqual([...a.intervals],[33]);
    assert.ok(b.intervals.has(17) && b.intervals.has(33));
    const track=({events})=>({durationUs:4250000,anchors:[
      {periodUs:500000,sourceUs:events[0]},
      {periodUs:3500000,sourceUs:events[2]},
    ]});
    const result=alignmentResult({a:track(a),b:track(b),startUs:1900000,freezeUs:2100000,endUs:2400000,
      check:{periodUs:2137000,aUs:a.events[1],bUs:b.events[1],clear:true}});
    assert.equal(result.verified,true);
    assert.ok(result.residualUs<=34000);
    console.log('Decoded constant/variable-rate independent flash residual: '+result.residualUs+' µs.');
  } finally { await rm(folder,{recursive:true,force:true}); }
});
