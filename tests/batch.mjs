import {extension,mount,role,title,card,company,manifest,suspendTimers} from "./harness.mjs";
import {popup} from "./receipt.mjs";
import assert from "node:assert/strict";
const ext=extension();
const older=[1,2].map(n=>({id:role(n),title:title(n),company:company(n),area:"上海·浦东新区",status:"uncertain",date:ext.R.dateKey(),at:Date.now()}));
ext.local.state.records=structuredClone(older);
const ids=Array.from({length:100},(_,i)=>i+1);
const b=await mount(ids.map(n=>card(n)).join(""),{
  jobs:{3:{label:"继续沟通"},37:{label:"已沟通"}},
  popup:popup({onShow({el,n}){el.className="custom"+n;}})
},ext);
await b.choose(98);
assert.equal(b.$("#picked").textContent,"已选 98 / 98");
assert.equal(b.$("#today").textContent,"今日尝试 2 / 100");
assert.ok(!b.log.sent.length && !b.log.opened.length);
const visibility=suspendTimers(b);
await b.review();
b.click("confirm");
visibility.hide();
await b.finish(145000);
assert.equal(visibility.calls(),0);
assert.equal(b.ext.local.state.lastRun.workerTimed,true);
const expected=ids.filter(i=>![1,2,3,37].includes(i));
assert.deepEqual(b.log.sent,expected);
assert.equal(b.log.stays,expected.length);
assert.equal(b.log.continued.length+b.log.nav+b.log.decoy+b.log.files.length,0);
assert.equal(b.$("#today").textContent,"今日尝试 98 / 100");
assert.deepEqual(ext.local.state.records.slice(0,2),older);
assert.ok(ext.local.state.records.slice(2).every(r=>r.status==="greeted"));
assert.equal(ext.local.state.records.length,98);
assert.equal(b.$("#all").disabled,true);
assert.equal(b.$("#picked").textContent,"已选 0 / 0 可选");
assert.equal(b.all(".previous").length,2);
assert.equal(ext.session.state.batch,undefined);
console.log(manifest.version,"BOSS 后台离线模拟",b.status(),{stays:b.log.stays,continued:b.log.continued,navigation:b.log.nav,files:b.log.files,oldPending:older.length});
