import {board,split,id} from "./liepin-fixtures.mjs";
import {manifest,suspendTimers} from "./harness.mjs";
import assert from "node:assert/strict";
const seq=Array.from({length:100},(_,i)=>i+1);
const jobs=Object.fromEntries(seq.map(n=>[n,{popup:true}]));
const b=await board(seq.map(n=>split(n)).join(""),{jobs,scanTimeout:60000});
await b.choose(100);
assert.equal(b.$("#picked").textContent,"已选 100 / 100",b.status());
assert.deepEqual(b.log.sent,[]);
assert.deepEqual(b.all("#rows input").map(cb=>cb.dataset.job),seq.map(n=>id(n)));
b.check(b.all("#rows input")[6],false);
b.check(b.all("#rows input")[18],false);
jobs[4]={only:"聊一聊"};
jobs[20]={label:"优先投递"};
jobs[45]={label:"已投递"};
jobs[91]={only:"马上网申"};
const expected=seq.filter(n=>![7,19,4,20,45,91].includes(n));
await b.go("selected",145000);
assert.deepEqual(b.log.sent,expected,b.status());
assert.equal(b.log.stays,expected.length);
assert.equal(b.log.decoy+b.log.nav+b.log.files.length+b.log.continued.length,0);
assert.equal(b.$("#today").textContent,"今日尝试 94 / 100");
assert.deepEqual(b.ext.local.state.lpRecords.map(r=>r.id),expected.map(n=>id(n)));
assert.ok(b.ext.local.state.lpRecords.every(r=>r.status==="applied"));
assert.deepEqual(b.all("#rows input").map(c=>c.dataset.job),[id(7),id(19)]);
assert.equal(b.ext.local.state.records,undefined);
assert.equal(b.ext.session.state.batch,undefined);
console.log(manifest.version,"猎聘离线模拟",b.status(),{dismissed:b.log.stays,unexpectedClicks:b.log.decoy});


// An entire mixed batch is reviewed before the first action. Neither
// unselected jobs nor a later switch to the other action may be substituted.
{
  const mixed=Object.fromEntries(seq.map(n=>[n,n%2?{only:"聊一聊",chat:true}:{chat:true,popup:true}]));
  const board2=await board(seq.map(n=>split(n)).join(""),{jobs:mixed,scanTimeout:60000});
  await board2.choose(100);
  board2.check(board2.all("#rows input")[2],false);
  board2.check(board2.all("#rows input")[9],false);
  await board2.review();
  assert.equal(board2.all("#review [role=listitem]").length,98);
  assert.match(board2.$("#what").textContent,/投简历 49 · 聊一聊 49/);
  assert.deepEqual(board2.log.chatted||[],[]);
  assert.deepEqual(board2.log.sent,[]);
  mixed[11]={popup:true};
  mixed[14]={only:"聊一聊",chat:true};
  // Hide immediately after the trusted confirmation. Progress must come
  // from the extension, even if the list page never fires another timer.
  const visibility=suspendTimers(board2);
  board2.click("confirm");
  visibility.hide();
  await board2.finish(145000);
  assert.equal(visibility.calls(),0);
  assert.equal(board2.ext.local.state.lpLastRun.workerTimed,true);
  const chosen=seq.filter(n=>![3,10,11,14].includes(n));
  assert.deepEqual(board2.log.chatted,chosen.filter(n=>n%2),board2.status());
  assert.deepEqual(board2.log.sent,chosen.filter(n=>!(n%2)),board2.status());
  assert.equal(board2.log.decoy+board2.log.nav+board2.log.files.length+board2.log.continued.length,0);
  assert.deepEqual(board2.ext.local.state.lpRecords.map(r=>[r.id,r.status]),
    chosen.map(n=>[id(n),n%2?"lpChatStarted":"applied"]));
  assert.equal(board2.$("#today").textContent,"今日尝试 96 / 100");
  assert.deepEqual(board2.all("#rows input").map(c=>c.dataset.job),[id(3),id(10)]);
  assert.equal(board2.ext.session.state.batch,undefined);
  console.log(manifest.version,"猎聘后台混合离线模拟",board2.status(),{unexpectedClicks:board2.log.decoy});
}
