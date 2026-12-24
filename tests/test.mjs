import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
import {mount,extension,role,manifest,source,card,wait,suspendTimers} from "./harness.mjs";
const batch=(n)=>Array.from({length:n},(_,i)=>card(i+1)).join("");
const records=b=>b.ext.local.state.records||[];
const checkSafe=b=>{
  assert.deepEqual(b.log.continued,[],b.status());
  assert.equal(b.log.decoy,0);
  assert.equal(b.log.nav,0);
};
const blank=b=>{
  checkSafe(b);
  assert.deepEqual(b.log.sent,[]);
  assert.deepEqual(b.log.files,[]);
  assert.equal(records(b).length,0,b.status());
};
test("After preview of an old chat, disable that row and keep only the remaining selection",async()=>{
  const b=await mount(batch(3),{jobs:{1:{label:"继续沟通"}}});
  await b.choose(3);
  b.check(b.all("#rows input")[2],false);
  await b.probe();
  assert.match(b.status(),/此前已沟通，已取消勾选/);
  assert.match(b.status(),/无需点「继续沟通」/);
  assert.match(b.$("#guide").textContent,/沟通所选.*确认沟通/);
  assert.equal(b.$("#picked").textContent,"已选 1 / 2 可选");
  assert.equal(b.$("#all").indeterminate,true);
  assert.ok(b.$("#rows input").disabled);
  assert.ok(!b.$("#rows input").checked);
  assert.ok(!b.log.ops.includes("claim"));
  assert.ok(!b.log.ops.includes("begin"));
  blank(b);
  b.check(b.$("#all"),false);
  b.check(b.$("#all"),true);
  assert.deepEqual(b.all("#rows input").filter(e=>e.checked).map(e=>e.dataset.job),[role(2),role(3)]);
  b.check(b.all("#rows input")[2],false);
  await b.review();
  assert.match(b.$("#what").textContent,/所选 1 个/);
  assert.match(b.$("#review").textContent,/测试机构2/);
  assert.doesNotMatch(b.$("#review").textContent,/测试机构[13]/);
  blank(b);
  b.click("confirm");
  await b.finish();
  assert.deepEqual(b.log.sent,[2]);
  assert.equal(records(b).length,1);
  assert.equal(records(b)[0].id,role(2));
  assert.equal(records(b)[0].status,"greeted");
  assert.equal(b.$("#today").textContent,"今日尝试 1 / 100");
  checkSafe(b);
});
test("Selecting a batch automatically skips current old conversations and never navigates",async()=>{
  const b=await mount(batch(4),{jobs:{1:{label:"继续沟通"},3:{label:"已打招呼"}}});
  await b.choose(4);
  await b.go();
  assert.deepEqual(b.log.sent,[2,4]);
  assert.match(b.status(),/本批新沟通 2/);
  assert.match(b.status(),/此前已沟通 2/);
  assert.ok(b.$("#all").disabled);
  assert.ok(b.button("selected").disabled);
  assert.equal(b.$("#picked").textContent,"已选 0 / 0 可选");
  assert.equal(b.$("#today").textContent,"今日尝试 2 / 100");
  assert.equal(b.all(".previous").length,2);
  checkSafe(b);
});
test("Old chats in auto mode do not take the limit of 1, list preview does not send",async()=>{
  const b=await mount(batch(3),{jobs:{1:{label:"继续沟通"}}});
  b.field("count",1);
  await b.go("auto");
  assert.deepEqual(b.log.sent,[2]);
  assert.deepEqual(b.log.opened,[1,2]);
  assert.equal(records(b).length,1);
  checkSafe(b);
});
test("An existing conversation marked on the card is not included in a preview",async()=>{
  const b=await mount(card(1,{extra:"<button>继续沟通</button>"})+card(2,{place:"北京"})+card(3));
  await b.scan(1);
  assert.equal(b.all("#rows input").length,1);
  assert.equal(b.$("#rows input").dataset.job,role(3));
  assert.match(b.status(),/此前已沟通 1/);
  assert.match(b.status(),/城市 1/);
  assert.deepEqual(b.log.opened,[]);
  blank(b);
});
test("A button with an existing-chat accessible name is never pressed even if the visible text is stale",async()=>{
  const b=await mount(batch(2),{jobs:{1:{attrs:'aria-label="继续沟通"'},2:{label:"继\u200b 续 沟通"}}});
  await b.choose(2);await b.go();
  blank(b);
  assert.equal(b.log.ops.filter(x=>x==="claim").length,0);
  assert.match(b.status(),/此前已沟通 2/);
});
test("If the button changes to Continue after reserving, release it, skip and process the next item once",async()=>{
  let first=true;
  const b=await mount(batch(2),{rpc({msg,detail}){
    if(first && msg.op==="claim"){first=false;detail.querySelector(".op-btn-chat").textContent="继续沟通";}
  }});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.sent,[2]);
  assert.deepEqual(records(b).map(r=>r.id),[role(2)]);
  assert.equal(b.log.ops.filter(x=>x==="cancelBeforeClick").length,1);
  assert.match(b.status(),/此前已沟通 1/);
  checkSafe(b);
});
test("The right panel saying Continue wins over a stale inline new-contact button for the same job",async()=>{
  const b=await mount(card(1,{extra:"<button class=inline>立即沟通</button>"}));
  b.list.querySelector(".inline").onclick=()=>b.log.decoy++;
  b.fill(1,{label:"继续沟通"});
  await b.choose(1);await b.probe();
  assert.match(b.status(),/此前已沟通/);
  assert.equal(b.button("selected").disabled,true);
  blank(b);
});
test("Only confirmed communication starts a send, with a single greeting on label transition",async()=>{
  const b=await mount(batch(1));
  await b.choose(1);
  await b.probe();
  assert.match(b.status(),/首项可以发起新沟通/);
  assert.match(b.status(),/未发消息/);
  blank(b);
  await b.review();
  b.click("confirm",false);await delay(15);blank(b);
  b.click("back");blank(b);
  await b.go();
  assert.deepEqual(b.log.sent,[1]);
  assert.equal(records(b)[0].status,"greeted");
  assert.equal(b.log.ops.filter(op=>op==="claim").length,1);
  checkSafe(b);
});
test("An explicit successful receipt with Stay and Continue only presses Stay, attachment still needs exact ID",async()=>{
  for(const bound of [false,true]){
    const b=await mount(batch(1),{dialog:true,bound,file:true});
    await b.choose(1);await b.go();
    assert.deepEqual(b.log.sent,[1]);
    assert.equal(b.log.stays,1);
    assert.deepEqual(b.log.files,bound?[1]:[]);
    assert.equal(records(b)[0].status,bound?"sent":"greeted",b.status());
    checkSafe(b);
  }
});
test("No Stay action on a success dialog does not trigger Continue or another job",async()=>{
  const b=await mount(batch(2),{dialog:true,noStay:true});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.sent,[1]);
  assert.match(b.status(),/留在此页.*无需点「继续沟通」/);
  assert.equal(records(b)[0].status,"greeted");
  checkSafe(b);
});
test("A trusted manual Continue on an open native dialog stops further steps, and native navigation is not blocked",async()=>{
  const b=await mount(batch(2),{dialog:true,noStay:true});
  await b.choose(2);await b.review();b.click("confirm");
  await wait(()=>!!b.document.querySelector(".gochat"));
  const event=b.event(b.document.querySelector(".gochat"),"click");
  assert.ok(!event.defaultPrevented);
  await b.finish();
  assert.deepEqual(b.log.sent,[1]);
  assert.deepEqual(b.log.continued,[1]);
  assert.match(b.status(),/你点了 BOSS/);
  assert.equal(records(b).length,1);
  assert.equal(b.ext.session.state.batch,undefined);
});
test("Manual click before confirmation cancels the plan and leaves the site's default click alone",async()=>{
  const b=await mount(batch(2));
  await b.choose(2);
  b.fill(1,{label:"继续沟通"});
  await b.review();
  const event=b.event(b.detail.querySelector(".op-btn-chat span"),"click");
  assert.ok(!event.defaultPrevented);
  assert.equal(b.$("#confirm").hidden,true);
  assert.ok(!b.log.ops.includes("begin"));
  assert.deepEqual(b.log.sent,[]);
  assert.equal(records(b).length,0);
  await delay(1);
  assert.equal(b.log.nav,1);
  assert.match(b.status(),/插件已停止/);
});
test("Refresh after a click with no receipt keeps a pending record, without restarting on load",async()=>{
  const b=await mount(batch(2),{noReceipt:true});
  await b.choose(2);await b.review();b.click("confirm");
  await wait(()=>b.log.sent.length>0);
  b.win.dispatchEvent(new b.window.Event("pagehide"));
  await b.finish();
  assert.deepEqual(b.log.sent,[1]);
  assert.equal(records(b)[0].status,"uncertain");
  const after=await mount(batch(2),{},b.ext);
  assert.deepEqual(after.log.ops,["read"]);
  assert.deepEqual(after.log.sent,[]);
  assert.match(after.$("#past").textContent,/待核实/);
  assert.equal(after.$("#today").textContent,"今日尝试 1 / 100");
  await after.scan(1);
  assert.equal(after.$("#rows input").dataset.job,role(2));
  checkSafe(after);
});
test("An unconfirmed receipt is not retried",async()=>{
  const b=await mount(batch(2),{noReceipt:true});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.sent,[1]);
  assert.match(b.status(),/待核实/);
  assert.equal(records(b)[0].status,"uncertain");
  assert.equal(b.$("#rows input").dataset.job,role(2));
  checkSafe(b);
});
test("Wrong detail identity still fails closed, no automatic retry of a contact",async()=>{
  const b=await mount(batch(1),{jobs:{1:{wrong:true}}});
  await b.choose(1);await b.probe();
  assert.match(b.status(),/编号不符/);
  blank(b);
});
test("Untrusted click, no popup consent and risk prompts cannot start a contact",async()=>{
  const b=await mount(batch(1),{beforeFill({document}){
    document.body.insertAdjacentHTML("beforeend",'<div role="dialog">请完成验证</div>');
  }});
  b.click("auto",false);
  await delay(10);
  assert.ok(b.$("#confirm").hidden);
  await b.choose(1);await b.go();
  assert.match(b.status(),/验证/);
  blank(b);
});
test("Only storage in manifest, no tab creation or navigation in BOSS or shared scripts",()=>{
  assert.deepEqual(manifest.permissions,["storage"]);
  for(const file of ["content.js","panel.js","worker.js","rules.js"]) {
    assert.doesNotMatch(source(file),/\bfetch\s*\(|XMLHttpRequest|window\.open|location\.(?:replace|reload|assign)|tabs\.(?:update|create)|\.cookies\b|sendBeacon/);
  }
});

test("Background BOSS: accept a slow receipt, keep attempts unique and retain the summary after a scan",async()=>{
  const b=await mount(batch(2),{setup({document,ctx}){
    Object.defineProperty(document,"visibilityState",{value:"visible",writable:true});
    const timer=ctx.setTimeout;
    ctx.setTimeout=(fn,ms)=>timer(fn,document.visibilityState==="hidden"?Math.max(1000,ms):ms);
  },popup({btn,n}){setTimeout(()=>btn.textContent="继续沟通",n===1?1120:0);}});
  await b.choose(2);
  await b.review();b.click("confirm");
  await wait(()=>b.log.sent.length===1);
  b.document.visibilityState="hidden";b.event(b.document,"visibilitychange");
  await b.finish(6500);
  assert.deepEqual(b.log.sent,[1,2],b.status());
  assert.deepEqual(records(b).map(r=>r.status),["greeted","greeted"]);
  const diag=b.ext.local.state.lastRun;
  assert.equal(diag.reason,"done");
  assert.equal(diag.background,true);
  assert.equal(b.ext.local.state.lpLastRun,undefined);
  b.document.visibilityState="visible";b.event(b.document,"visibilitychange");
  b.event(b.$('[data-tab="prefs"]'),"click");
  await b.scan(1);
  assert.deepEqual(b.ext.local.state.lastRun,diag);
  checkSafe(b);
});

test("Worker handoff: minimizing during a BOSS batch advances the next item with no page timers",async()=>{
  const b=await mount(batch(2),{dialog:true});
  await b.choose(2);await b.review();
  const visibility=suspendTimers(b);
  b.click("confirm");
  await wait(()=>visibility.calls()>0);
  visibility.hide();
  const pageCalls=visibility.calls();
  await b.finish(3900);
  assert.deepEqual(b.log.sent,[1,2],b.status());
  assert.equal(b.log.stays,2);
  assert.deepEqual(records(b).map(row=>row.status),["greeted","greeted"]);
  assert.equal(visibility.calls(),pageCalls);
  assert.ok(b.log.ops.includes("waitStep"));
  assert.equal(b.ext.local.state.lastRun.workerTimed,true);
  checkSafe(b);
});

test("Worker handoff: a BOSS preview can finish hidden but never opens a submission batch",async()=>{
  const b=await mount(batch(2));
  await b.choose(2);
  const visibility=suspendTimers(b);
  const preview=b.probe();
  visibility.hide();
  await preview;
  assert.equal(visibility.calls(),0);
  assert.ok(b.log.ops.includes("waitStep"));
  assert.ok(!b.log.ops.includes("begin"));
  assert.ok(!b.log.ops.includes("claim"));
  assert.equal(b.ext.local.state.lastRun,undefined);
  blank(b);
});
