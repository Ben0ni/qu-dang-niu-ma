import test from "node:test";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";
import {mount,card,role,wait,manifest} from "./harness.mjs";
import {popup} from "./receipt.mjs";
const rows=card(1)+card(2);
const status=b=>(b.ext.local.state.records||[]).map(r=>r.status);
const safe=b=>{
  assert.deepEqual(b.log.continued,[],b.status());
  assert.equal(b.log.decoy,0);
  assert.equal(b.log.nav,0);
  assert.deepEqual(b.log.files,[]);
  assert.equal(b.ext.session.state.batch,undefined);
};
async function success(opts={},mountOpts={}){
  const b=await mount(rows,{popup:popup(opts),...mountOpts});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.sent,[1,2],JSON.stringify(b.diag()));
  assert.equal(b.log.stays,2,b.status());
  assert.deepEqual(status(b),["greeted","greeted"]);
  assert.match(b.status(),/本批新沟通 2/);
  assert.equal(b.$("#today").textContent,"今日尝试 2 / 100");
  assert.equal(b.$("#past").querySelectorAll(".job").length,2);
  assert.doesNotMatch(b.$("#past").textContent,/待核实/);
  safe(b);
  return b;
}
test("Success without an expected dialog class or role, nested span/div actions, fixture from screenshot",async()=>success());
test("An initially inert underlying list with the same job link is still identifiable",async()=>success({mask:true}));
test("A different header span layout and button links with whitespace are recognized",async()=>success({
  heading:"已向 <b>ＢＯＳＳ</b> 发\u200b送消 息！",
  buttons:'<a href="javascript:;" class="stay-action"><span> 留在 </span>此页 </a><a href="/web/geek/chat" class="chat-action"> 继续沟通 </a>'
}));
test("Post-click label transition followed by a late success popup is counted only once",async()=>success({transition:true,delay:135}));
test("Buttons can load after the header was recognized as a legacy receipt",async()=>success({name:"dialog-wrap",delayButtons:110}));
test("Buttons and header can have separate parents and a native nested role",async()=>success({
  onShow({el}){el.querySelector(".prompt-example").classList.add("dialog-content");}
}));
test("A temporarily disabled Stay is not bypassed by pressing an ancestor",async()=>success({
  buttons:'<div class="stay-action"><button disabled><span>留在此页</span></button></div><button class="chat-action">继续沟通</button>',
  onShow({bar,log}){const btn=bar.querySelector("button");bar.querySelector(".stay-action").addEventListener("click",()=>{if(btn.disabled)log.decoy++;});setTimeout(()=>btn.removeAttribute("disabled"),70);}
}));
test("Unrelated page-wide Stay and Continue cannot be clicked",async()=>{
  const b=await mount(rows,{popup:popup()});
  b.document.body.insertAdjacentHTML("beforeend",'<nav><button id="rogue">留在此页</button><button>继续沟通</button></nav>');
  b.document.querySelector("#rogue").onclick=()=>b.log.decoy++;
  await b.choose(2);await b.go();
  assert.equal(b.log.stays,2);
  assert.deepEqual(status(b),["greeted","greeted"]);safe(b);
});
test("An old success dialog already present before review is never dismissed or consumed",async()=>{
  const b=await mount(rows);
  await b.choose(2);
  popup()({...b,create:b.document.createElement.bind(b.document),n:99});
  b.click("selected");
  await wait(()=>b.status().includes("留在此页"));
  assert.ok(b.$("#confirm").hidden);
  assert.equal(b.log.stays,0);assert.deepEqual(b.log.sent,[]);
  assert.deepEqual(status(b),[]);safe(b);
});
test("A lingering popup is not double-clicked, never authorizes another job",async()=>{
  const b=await mount(rows,{popup:popup({stuck:true})});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.sent,[1]);assert.equal(b.log.stays,1);
  assert.match(b.status(),/留在此页/);assert.deepEqual(status(b),["greeted"]);safe(b);
});
test("A click through to chat instead of Stay or two possible Stay buttons is rejected",async()=>{
  for (const buttons of [
    '<a class="stay-action" href="/web/geek/chat">留在此页</a><a class="chat-action">继续沟通</a>',
    '<button class="stay-action">留在此页</button><button class="stay-action">留在此页</button><button class="chat-action">继续沟通</button>',
    '<button class="stay-action" aria-disabled="true">留在此页</button><button class="chat-action">继续沟通</button>',
  ]) {
    const b=await mount(rows,{popup:popup({buttons})});
    await b.choose(2);await b.go();
    assert.deepEqual(b.log.sent,[1]);assert.equal(b.log.stays,0,b.status());
    assert.deepEqual(status(b),["greeted"]);safe(b);
  }
});
test("A fresh dialog for another job is not accepted even if ID is on a wrapper",async()=>{
  const b=await mount(rows,{popup:popup({id:role(2)})});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.sent,[1]);
  assert.deepEqual(status(b),["uncertain"]);
  assert.equal(b.log.stays,0);safe(b);
});
test("No success inferred from a hidden popup, job description or failed-send message",async()=>{
  for(const args of [{hide:true},{place:"description"},{heading:"未向BOSS发送消息"}]){
    const b=await mount(rows,{popup:popup(args)});
    await b.choose(2);await b.go();
    assert.equal(b.log.stays,0);assert.deepEqual(b.log.sent,[1]);
    assert.deepEqual(status(b),["uncertain"]);safe(b);
  }
});
test("An explicit safety or payment request prevents action, even in a generic wrapper",async()=>{
  for(const phrase of ["交换联系方式","请完成验证"]) {
    const b=await mount(rows,{popup:popup({onShow({bar}){bar.append(phrase);}})});
    await b.choose(2);await b.go();
    assert.deepEqual(b.log.sent,[1]);assert.equal(b.log.stays,0);safe(b);
  }
});
test("Nothing is sent or advanced if the user presses Stop while the job panel loads",async()=>{
  const b=await mount(rows,{popup:popup()});
  await b.choose(2);await b.review();b.click("confirm");
  await wait(()=>b.log.opened.length>0);b.click("stop");await b.finish();
  assert.deepEqual(b.log.sent,[]);assert.equal(b.log.stays,0);safe(b);
});
test("After a confirmed greeting, stopping before a delayed Stay preserves its receipt without additional actions",async()=>{
  const b=await mount(rows,{popup:popup({name:"dialog-wrap",delayButtons:220})});
  await b.choose(2);await b.review();b.click("confirm");
  await wait(()=>b.status().includes("已确认本次沟通"));b.click("stop");await b.finish();
  assert.deepEqual(b.log.sent,[1]);assert.equal(b.log.stays,0);assert.deepEqual(status(b),["greeted"]);safe(b);
});
