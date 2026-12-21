import test from "node:test";
import assert from "node:assert/strict";
import {extension,mount,card,role,title,company,manifest,wait} from "./harness.mjs";

function ledger(e,n) {
  e.local.state.records=Array.from({length:n},(_,k)=>({
    id:role(k+1),title:title(k+1),company:company(k+1),area:"上海·浦东新区",
    at:Date.now(),date:e.R.dateKey(),status:k%2?"greeted":"uncertain"
  }));
}

test("Daily allowance can exceed 100 while batch size and defaults stay separate",()=>{
  const {R}=extension();
  assert.equal(R.config({}).daily,100);
  assert.equal(R.config({}).count,10);
  for(const daily of [1,99,100,101,200,500,"1000",10001,Number.MAX_SAFE_INTEGER]){
    assert.equal(R.config({daily,count:100}).daily,Number(daily));
  }
  for(const daily of [0,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,-8,1.5,""," ","999.5","bad",true]) {
    assert.throws(()=>R.config({daily}),/每日上限/);
  }
  for(const count of [0,101,9999,1.8])assert.throws(()=>R.config({count,daily:999}),/本批数量/);
});
test("A daily setting of 500 persists across refreshes and leaves the roster and number of attempts intact",async()=>{
  const e=extension();
  ledger(e,102);
  const b=await mount(card(107),{},e);
  assert.equal(b.$(".edition").textContent,"v"+manifest.version);
  assert.equal(b.$('[name="daily"]').hasAttribute("max"),false);
  assert.equal(b.$('[name="count"]').getAttribute("max"),"100");
  await b.choose(1);
  b.event(b.$('nav [data-tab="prefs"]'),"click");
  b.field("daily",500);
  await wait(()=>e.local.state.settings.daily===500);
  assert.equal(b.$("#today").textContent,"今日尝试 102 / 500");
  assert.equal(b.$("#picked").textContent,"已选 1 / 1");
  const other=await mount(card(107),{},e);
  assert.equal(other.$('[name="daily"]').value,"500");
  assert.equal(other.$("#today").textContent,"今日尝试 102 / 500");
  assert.equal(e.local.state.records.length,102);
  assert.deepEqual(b.log.sent,[]);assert.deepEqual(other.log.sent,[]);
});
test("The 101st daily attempt works but the 102nd is stopped at a configured limit of 101",async()=>{
  const e=extension();
  ledger(e,100);
  const b=await mount(card(101)+card(102),{},e);
  b.field("daily",101);
  await b.review("auto");
  assert.match(b.$("#what").textContent,/最多 1 个/);
  b.click("confirm");await b.finish();
  assert.deepEqual(b.log.sent,[101]);
  assert.equal(b.$("#today").textContent,"今日尝试 101 / 101");
  assert.equal(e.local.state.records.length,101);
  b.event(b.$('nav [data-tab="prefs"]'),"click");
  b.click("auto");await wait(()=>b.status().includes("已达到每日上限"));
  assert.deepEqual(b.log.sent,[101]);
  assert.ok(b.$("#confirm").hidden);
  assert.equal(b.log.nav,0);
});
test("Selected jobs over the daily remainder are refused, and raising the allowance does not start a task",async()=>{
  const e=extension();
  ledger(e,149);
  const b=await mount(card(151)+card(152),{},e);
  b.field("daily",150);
  await b.choose(2);
  b.click("selected");await wait(()=>b.status().includes("本批最多 1 个"));
  assert.deepEqual(b.log.sent,[]);
  b.event(b.$('nav [data-tab="prefs"]'),"click");b.field("daily",300);
  await wait(()=>e.local.state.settings.daily===300);
  b.event(b.$('nav [data-tab="list"]'),"click");
  assert.deepEqual(b.log.sent,[]);
  await b.go("selected");
  assert.deepEqual(b.log.sent,[151,152]);
  assert.equal(b.$("#today").textContent,"今日尝试 151 / 300");
});
test("Invalid inputs never overwrite the last good value",async()=>{
  const e=extension(),b=await mount(card(1),{},e);
  b.field("daily",600);await wait(()=>e.local.state.settings?.daily===600);
  b.field("daily","0");await wait(()=>b.status().includes("每日上限"));
  assert.doesNotMatch(b.status(),/1 到 100/);
  assert.equal(e.local.state.settings.daily,600);
  assert.deepEqual(b.log.sent,[]);
});
test("A higher local quota still stops on a BOSS communication limit",async()=>{
  const b=await mount(card(1)+card(2),{beforeFill({document}){
    document.body.insertAdjacentHTML("beforeend",'<div role="dialog">今日沟通已达上限</div>');
  }});
  b.field("daily",1000);
  await b.go("auto");
  assert.match(b.status(),/沟通上限/);
  assert.deepEqual(b.log.sent,[]);
  assert.equal(b.log.ops.filter(x=>x==="claim").length,0);
});
