import assert from 'node:assert/strict';
import test from 'node:test';
import {alignmentResult,proposeOffset} from '../src/alignment.mjs';

function fixture() {
  const a={anchors:[{periodUs:0,sourceUs:2000000},{periodUs:600000000,sourceUs:602000000}],durationUs:610000000};
  const b={anchors:[{periodUs:0,sourceUs:5200000},{periodUs:600000000,sourceUs:605320000}],durationUs:610000000};
  return {a,b,startUs:299000000,freezeUs:300000000,endUs:301000000,check:{clear:true,periodUs:300000000,aUs:302000000,bUs:305260000}};
}
test('manual drift, gaps and unambiguous independent visual checks',()=>{
  const f=fixture();
  const result=alignmentResult(f);
  assert.equal(result.aUs,302000000);assert.equal(result.bUs,305260000);assert.equal(result.verified,true);
  f.b.gaps=[[305000000,307000000]];assert.equal(alignmentResult(f).reason,'gap');
  f.b.gaps=[];f.b.anchors=[{periodUs:0,sourceUs:0},{periodUs:600000000,sourceUs:600000000}];
  f.check.bUs=300080000;assert.equal(alignmentResult(f).verified,true);
  f.check.bUs=300081000;assert.equal(alignmentResult(f).reason,'residual');
  f.check.clear=false;assert.equal(alignmentResult(f).reason,'ambiguous');
});
test('sound offset proposals reject periodic or silent tracks',()=>{
  const energy=Array.from({length:240},(_,i)=>Math.abs(Math.sin(i*i*0.17))*((i%11)+1));
  const shift=[0,0,0,0,...energy.slice(0,-4)];
  assert.equal(proposeOffset(energy,shift).offsetUs,40000);
  assert.equal(proposeOffset(shift,energy).offsetUs,-40000);
  assert.equal(proposeOffset(energy,energy).offsetUs,0);
  const chant=energy.map((_,i)=>i%4);
  assert.equal(proposeOffset(chant,chant),null);assert.equal(proposeOffset(Array(100).fill(0),[]),null);
});
