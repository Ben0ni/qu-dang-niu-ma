import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
import {board as makeBoard,split,classic,job,number,id,title,company,href,url,browser} from "./liepin-fixtures.mjs";
import {extension,wait,manifest,source,mount,card} from "./harness.mjs";

// Regression suite for the existing direct-application-only preference.
// liepin-chat.test.mjs exercises the new default and mixed action batches.
async function board(...args){
  const b=await makeBoard(...args);
  b.field("chatFallback",false);
  await wait(()=>b.ext.local.state.lpSettings?.chatFallback===false);
  return b;
}
const list=b=>b.all("#rows input").map(el=>el.dataset.job);
const ledger=b=>b.ext.local.state.lpRecords||[];
const checkSafe=b=>{
  assert.deepEqual(b.log.files,[]);
  assert.equal(b.log.nav,0);
  assert.equal(b.log.decoy,0);
  assert.deepEqual(b.log.chatted||[],[]);
};
const noApplication=b=>{
  checkSafe(b);
  assert.deepEqual(b.log.sent,[]);
  assert.equal(b.log.ops.filter(x=>x==="claim").length,0);
  assert.equal(ledger(b).length,0,b.status());
};
const LP=(opts={})=>({id:"test",tab:{id:8,windowId:4},frameId:0,documentId:"lp1",url,...opts});
const BOSS=LP({url:"https://www.zhipin.com/web/geek/job",documentId:"b1"});
const message=(ext,op,data={},sender=LP())=>ext.send({scope:"boss-batch-contact",op,...data},sender);

test("Exact Liepin host, search routes and employer/agency identifiers, with no tracking fields",()=>{
  const {R}=extension();
  assert.ok(R.lpList(url));
  assert.ok(R.lpList("https://www.liepin.com/city-sh/zhaopin/"));
  assert.equal(R.lpList(url),R.lpList(url+"&jobId=91919919"));
  assert.notEqual(R.lpList(url),R.lpList(url+"&salaryCode=030"));
  assert.notEqual(R.lpList(url),R.lpList(url.replace("020","030")));
  for(const x of [url.replace("https","http"),url.replace("com/","com.other/"),url.replace("www.","u@www."),
    url.replace("zhaopin","zhaopin-other"),href(1),"/zhaopin/",BOSS.url,"https://c.liepin.com/zhaopin/"]) assert.equal(R.lpList(x),"");
  assert.equal(R.lpId(href(1)+"?t=x#x"),id(1));
  assert.equal(R.lpId("/job/1982000001.shtml"),id(1));
  assert.equal(R.lpId("/a/82000001.shtml"),id(1,1));
  assert.equal(R.lpHref(id(1)),href(1));
  assert.equal(R.lpHref(id(1,1)),href(1,1));
  assert.equal(R.lpHref(id(1,7)),"");
  for(const x of [href(1).replace(".com/",".com.invalid/"),href(1).replace("www.","a@www."),href(1).replace("https","http"),
    "javascript:void(0)","/job/123456.shtml","/job/1982000001.shtml/extra","/a/82000001.aspx","//other.invalid/job/1982000001.shtml"])
    assert.equal(R.lpId(x),"");
  assert.ok(!R.validId(id(1),"boss"));
  assert.ok(!R.validId("example1234","liepin"));
});
test("The Liepin manifest is scoped to search and detail, no network client or interactive injection",()=>{
  assert.deepEqual(manifest.permissions,["storage"]);
  assert.equal(manifest.host_permissions,undefined);
  assert.equal(manifest.content_scripts.length,3);
  for(const entry of manifest.content_scripts.slice(1)){
    assert.ok(entry.matches.every(m=>m.startsWith("https://www.liepin.com/")));
    assert.ok(!entry.js.includes("content.js"));
    assert.ok(!entry.all_frames);
  }
  assert.ok(!manifest.content_scripts[2].js.includes("panel.js"));
  for(const file of [...manifest.content_scripts.flatMap(c=>c.js),"worker.js","liepin-bridge.js"]) {
    assert.doesNotMatch(source(file),/\bfetch\s*\(|XMLHttpRequest|window\.open|location\.(?:replace|reload|assign)|\.cookies\b|sendBeacon|tabs\.query|chrome\.scripting/);
  }
});
test("Liepin preview and probe can never reserve or submit, even if the worker is messaged directly",async()=>{
  const ext=extension();
  for(const sender of [LP({id:"other"}),LP({frameId:1}),LP({url:href(1)}),LP({url:"https://other.invalid/zhaopin/"})]){
    assert.equal((await message(ext,"read",{},sender)).ok,false);
  }
  for(const mode of ["probe","scan"]){
    const {data:{token}}=await message(ext,"begin",{mode,settings:{},jobs:[job(1)]});
    assert.equal((await message(ext,"claim",{token,job:job(1)})).ok,false);
    assert.equal((await message(ext,"submitDetail",{token,id:id(1)})).ok,false);
    assert.equal((await message(ext,"claim",{token,job:job(1)},BOSS)).ok,false);
    assert.equal((await message(ext,"end",{token},LP({documentId:"other"}))).ok,false);
    assert.equal((await message(ext,"end",{token})).ok,true);
  }
  assert.ok(!ext.local.state.lpRecords);
});
test("Only the confirmed platform, exact jobs, names, pay, city and result types are accepted",async()=>{
  const e=extension();
  const {data:{token}}=await message(e,"begin",{mode:"selected",settings:{},jobs:[job(1)]});
  assert.equal((await message(e,"begin",{mode:"auto",settings:{}},BOSS)).ok,false);
  for(const raw of [job(2),{...job(1),company:"替换的企业"},{...job(1),id:"example12345678"},{...job(1),area:"北京"},{...job(1),salary:"25-35k"}]){
    assert.equal((await message(e,"claim",{token,job:raw})).ok,false);
  }
  assert.ok((await message(e,"claim",{token,job:job(1)})).ok);
  for(const op of ["file","submitDetail","detailReceipt"]) assert.equal((await message(e,op,{token,id:id(1)})).ok,false);
  for(const status of ["sent","greeted","requested","notreal"]) assert.equal((await message(e,"result",{token,id:id(1),status})).ok,false);
  assert.ok((await message(e,"result",{token,id:id(1),status:"applyUncertain"})).ok);
  assert.equal((await message(e,"claim",{token,job:job(1)})).ok,false);
  assert.equal(e.local.state.lpRecords[0].status,"applyUncertain");
  assert.equal(e.local.state.records,undefined);
});
test("BOSS keeps its history, settings and daily counts after switching platforms",async()=>{
  const ext=extension();
  const boss=await mount(card(3),{},ext);
  boss.field("daily",650);
  boss.field("blockedCompanyKeywords","示例黑名单");
  await boss.go("auto");
  const copy=structuredClone(ext.local.state);
  const lp=await board(split(3),{},ext);
  assert.equal(lp.$(".site").textContent,"猎聘");
  assert.equal(lp.$(".edition").textContent,"v"+manifest.version);
  assert.equal(lp.$("[name=attachment]"),null);
  assert.equal(lp.$("[name=blockedCompanyKeywords]").value,"示例黑名单");
  assert.equal(lp.$("#today").textContent,"今日尝试 0 / 100");
  assert.equal(lp.button("auto").textContent,"自动找并投递");
  lp.field("daily",300);
  lp.field("blockedCompanyKeywords","其他");
  await lp.go("auto");
  assert.equal(lp.$("#today").textContent,"今日尝试 1 / 300");
  assert.equal(ext.local.state.lpSettings.attachment,false);
  assert.equal(ext.local.state.lpSettings.blockedCompanyKeywords,"其他");
  assert.deepEqual(copy.records,ext.local.state.records);
  assert.deepEqual(copy.settings,ext.local.state.settings);
  assert.equal(lp.$("#past").textContent.includes("已投递"),true);
  const boss2=await mount(card(3),{},ext);
  assert.equal(boss2.$("#today").textContent,"今日尝试 1 / 650");
  assert.ok(boss2.$("[name=attachment]"));
});
test("A split list keeps only directly applicable Shanghai roles, skipping chat, paid, external, closed and inactive without replacement cap",async()=>{
  const jobs={1:{only:"聊一聊"},2:{only:"继续聊"},3:{label:"优先投递"},4:{only:"马上网申"},
    5:{label:"已投递"},6:{attrs:"disabled"},7:{expired:true},8:{extra:"<button>投简历</button>"},12:{popup:true}};
  const b=await board([1,2,3,4,5,6,7,8].map(n=>split(n)).join("")+split(9,{area:"北京-海淀区",company:"上海量化基金"})+
    split(10,{title:"市场运营"})+split(11,{salary:"薪资面议"})+split(12)+split(13),{jobs});
  await b.choose(2);
  assert.deepEqual(list(b),[id(11),id(12)],b.status());
  for(const why of ["仅聊天 1","已沟通过 1","付费或优先投递 1","网申 1","已投递 1","入口不可用 1","职位已关闭 1","入口不唯一 1","城市 1","关键词 1"])assert.ok(b.status().includes(why),b.status());
  assert.ok(!b.log.opened.includes(13));
  assert.match(b.$("#rows").textContent,/薪资面议/);
  assert.equal(b.$("#picked").textContent,"已选 2 / 2");
  await b.probe();
  assert.match(b.status(),/首项可直接投递/);
  noApplication(b);
  b.check(b.all("#rows input")[0],false);
  await b.review();
  assert.match(b.$("#what").textContent,/所选 1 个/);
  assert.doesNotMatch(b.$("#review").textContent,/示例研究机构11/);
  b.click("confirm",false);await delay(12);noApplication(b);
  b.click("back");noApplication(b);
  await b.go();
  assert.deepEqual(b.log.sent,[12]);
  assert.equal(b.log.stays,1);
  assert.equal(b.$("#today").textContent,"今日尝试 1 / 100");
  assert.deepEqual(ledger(b).map(r=>r.status),["applied"]);
  checkSafe(b);
});
test("Split results do not accept a stale ID or the right title with a different city",async()=>{
  const b=await board(split(1)+split(2)+split(3),{jobs:{1:{wrong:true},2:{place:"深圳-南山区"}}});
  await b.scan(1);
  assert.deepEqual(list(b),[id(3)],b.status());
  assert.match(b.status(),/岗位已变化 2/);
  noApplication(b);
});
test("A title that differs from the active card is never applied to",async()=>{
  const b=await board(split(1),{jobs:{1:{title:"其他岗位"}}});
  await b.go("auto");
  assert.match(b.status(),/岗位已变化/);
  noApplication(b);
});
test("Only fresh detail-ready after a loading state can qualify",async()=>{
  const b=await board(split(1),{freeze:true,beforeOpen({fill,n}){
    fill(n,{loading:true});setTimeout(()=>fill(n),32);
  }});
  await b.choose(1);
  assert.deepEqual(list(b),[id(1)]);
  noApplication(b);
});
test("Matching tags, salary and exclusions are local to a job, with no city inferred from employer or the page",async()=>{
  const b=await board(split(1,{title:"量化分析师",tags:"多因子"})+split(2,{salary:"20-40k"})+split(3,{company:"某外包公司"})+
    split(4,{area:"上海/北京"})+split(5,{title:"量化研究实习生"})+split(6,{salary:"面议"})+split(7,{area:""}),
    {jobs:{1:{title:"量化分析师"}},setup({list}){list.insertAdjacentHTML("beforeend",'<aside>'+split(8)+'</aside>');}});
  b.field("blockedJobKeywords","实习");b.field("minMonthlySalaryK",35);b.field("blockedCompanyKeywords","外包");
  await b.choose(3);
  assert.deepEqual(list(b),[id(1),id(6)],b.status());
  assert.match(b.status(),/缺工作地/);
  assert.match(b.status(),/排除词 2/);
  assert.match(b.status(),/城市 1/);
  assert.match(b.status(),/薪资 1/);
  noApplication(b);
});
test("All chat-only, ATS and disabled roles result in an empty list without a single application attempt",async()=>{
  const b=await board(split(1)+split(2)+split(3,{kind:7})+split(4)+split(5),{jobs:{
    1:{only:"聊一聊"},2:{only:"继续聊"},4:{attrs:'aria-label="优先投递"'},5:{attrs:'aria-disabled="true"'}
  }});
  await b.scan(1);
  assert.deepEqual(list(b),[]);
  assert.ok(b.button("selected").disabled);
  assert.match(b.status(),/可直接投递 0/);
  b.event(b.$("[data-tab=prefs]"),"click");
  await b.go("auto");
  noApplication(b);
});
test("Old layout reuses a single hidden tab, strips tracking, and only direct résumé entries reach the list",async()=>{
  const br=browser({1:{only:"聊一聊"},2:{popup:true},3:{label:"优先投递"},4:{kind:1}});
  const b=await board(classic(1)+classic(2)+classic(3)+classic(4,{kind:1}),{},br.ext);
  assert.deepEqual(br.log.opened,[]);
  await b.choose(2);
  noApplication(b);
  assert.deepEqual(list(b),[id(2),id(4,1)],b.status());
  assert.deepEqual(br.log.opened,[href(1)]);
  assert.deepEqual(br.log.updated,[href(2),href(3),href(4,1)]);
  assert.equal(br.log.closed.length,1);
  assert.deepEqual(br.log.sent,[]);
  await b.probe();assert.deepEqual(br.log.sent,[]);
  await b.go();
  assert.deepEqual(br.log.sent,[2,4]);
  assert.equal(br.log.stays,1);
  assert.equal(br.log.decoy,0);
  assert.equal(br.log.closed.length,3);
  assert.deepEqual(ledger(b).map(r=>r.status),["applied","applied"]);
  assert.doesNotMatch(JSON.stringify(b.ext.local.state),/traceId|tracking|www\.liepin\.com/);
  checkSafe(b);
});
test("Public employer link prefix is normalized and a headhunter ID stays separate",async()=>{
  const br=browser({1:{only:"聊一聊"},2:{attrs:'data-selector="apply-job" data-jobid="'+number(2)+'" data-jobkind="2"'}});
  const seo=n=>'<div class="job-card-pc-container"><div class="job-detail-box"><a href="'+href(n)+'" target="_blank" data-jobid="'+number(n)+'" data-jobkind="2">'+
    '<div class="job-detail-header-box"><div class="job-title-box"><div class="ellipsis-1">'+title(n)+'</div>'+
    '<div class="job-dq-box"><span>【</span><span class="ellipsis-1">上海-浦东新区</span><span>】</span></div></div><span class="job-salary">40-50k</span></div></a>'+
    '<span class="company-name">'+company(n)+'</span></div></div>';
  const b=await board(seo(1)+seo(2)+classic(2,{kind:1}),{},br.ext);
  await b.scan(3);
  assert.deepEqual(list(b),[id(2)],b.status());
  assert.match(b.status(),/仅聊天 1/);
  assert.match(b.status(),/岗位已变化 1/);
  noApplication(b);
});
test("Foreign href, same title with different ID and nested recommendation cannot start a background page",async()=>{
  const br=browser();
  const b=await board(classic(1,{href:"https://elsewhere.invalid/job/1982000001.shtml"})+
    classic(2,{href:href(99)})+'<div class="love-job-container">'+classic(3)+'</div>'+
    '<div class="batch-apply-pop-job-list">'+classic(4)+'</div>',{},br.ext);
  await b.scan(1);
  assert.deepEqual(list(b),[]);
  assert.deepEqual(br.log.opened,[]);
  noApplication(b);
});
test("An activation, even if quickly hidden again, stops reuse and never closes the tab",async()=>{
  const br=browser();
  const b=await board(classic(1)+classic(2),{rpc({msg}){if(msg.op==="readDetail"){br.take();br.release();}}},br.ext);
  await b.scan(2);
  assert.match(b.status(),/接管/);
  assert.equal(br.log.opened.length,1);
  assert.equal(br.log.updated.length,0);
  assert.deepEqual(br.log.closed,[]);
  noApplication(b);
});
test("A late login or changed detail refuses the grant, leaves no debit and does not press chat",async()=>{
  const br=browser();
  const b=await board(classic(1),{rpc({msg}){if(msg.op==="claim"){
    br.page().document.querySelector(".submit").textContent="聊一聊";
  }}},br.ext);
  await b.go("auto");
  assert.deepEqual(ledger(b),[]);
  assert.deepEqual(br.log.sent,[]);
  assert.equal(br.log.decoy,0);
  assert.match(b.status(),/入口已变化/);
  assert.ok(b.log.ops.includes("cancelBeforeClick"));
});
test("Payment, login, verification, manual résumé choice and limit notices stop without a click",async()=>{
  for(const line of ["请选择要投递的简历","开通金卡","请先登录","安全验证","今日投递次数已达上限"]){
    const b=await board(split(1)+split(2),{beforeOpen({document}){
      document.body.insertAdjacentHTML("beforeend",'<div role="dialog">'+line+'</div>');
    }});
    await b.go("auto");
    noApplication(b);
    assert.match(b.status(),/已停止/);
  }
});
test("A changed search or a trusted manual click cancels a pending confirmation",async()=>{
  for(const change of ["event","url"]){
    const b=await board(split(1));
    await b.choose(1);await b.review();
    if(change==="event")b.event(b.detail.querySelector("h2"),"click");
    else {b.location.href=url+"&salaryCode=5000";b.checkURL();}
    assert.ok(b.$("#confirm").hidden);
    noApplication(b);
  }
});
test("Changed selection cannot be replaced, and a post-reservation stale button rolls back",async()=>{
  const b=await board(split(1)+split(2)+split(3),{rpc({msg,detail}){
    if(msg.op==="claim")detail.querySelector(".submit").textContent="继续聊";
  }});
  await b.choose(2);await b.review();
  b.list.querySelector('[data-n="1"]').remove();
  b.click("confirm");await b.finish();
  assert.deepEqual(b.log.sent,[]);
  assert.deepEqual(ledger(b),[]);
  assert.ok(b.log.ops.includes("cancelBeforeClick"));
  assert.ok(!b.log.opened.includes(3));
  assert.deepEqual(list(b),[]);
  checkSafe(b);
});
test("Manual stop while awaiting details makes no claim and later DOM changes cannot resume the task",async()=>{
  const b=await board(split(1)+split(2),{freeze:true});
  await b.review("auto");b.click("confirm");
  await wait(()=>b.log.opened.length===1);
  b.click("stop");await b.finish();
  assert.match(b.status(),/手动停止/);
  noApplication(b);
  assert.ok(!b.ext.session.state.batch);
});
test("A success dialog dismisses only Continue Browsing, never its one-click recommendations",async()=>{
  const b=await board(split(1)+split(2),{jobs:{1:{popup:true},2:{popup:true}}});
  b.field("count",2);
  await b.go("auto");
  assert.deepEqual(b.log.sent,[1,2]);
  assert.equal(b.log.stays,2);
  assert.deepEqual(ledger(b).map(j=>j.status),["applied","applied"]);
  checkSafe(b);
});
test("A foreign receipt cannot be attributed to this application",async()=>{
  const b=await board(split(1)+split(2),{jobs:{1:{popup:true,popupAttr:'data-job-id="12345678"'}}});
  await b.go("auto");
  assert.deepEqual(b.log.sent,[1]);
  assert.equal(ledger(b)[0].status,"applyUncertain");
  assert.equal(b.log.stays,0);
  checkSafe(b);
});
test("No clear receipt stops the batch, counts once, and the next preview will not re-offer it",async()=>{
  const b=await board(split(1)+split(2),{jobs:{1:{noReceipt:true}}});
  await b.go("auto");
  assert.deepEqual(b.log.sent,[1]);
  assert.equal(ledger(b)[0].status,"applyUncertain");
  assert.match(b.status(),/待核实 1/);
  assert.equal(b.$("#today").textContent,"今日尝试 1 / 100");
  const again=await board(split(1)+split(2),{},b.ext);
  await again.scan(1);
  assert.deepEqual(list(again),[id(2)]);
  assert.match(again.$("#past").textContent,/投递待核实/);
  checkSafe(b);
});
test("Background submissions remain pending if a résumé chooser appears after the first click",async()=>{
  const br=browser({1:{onSend({doc}){doc.body.insertAdjacentHTML("beforeend",'<div role="dialog"><input type="file">请选择简历<button>确认投递</button></div>');}}});
  const b=await board(classic(1)+classic(2),{},br.ext);
  await b.go("auto");
  assert.deepEqual(br.log.sent,[1]);
  assert.equal(br.log.decoy,0);
  assert.equal(br.log.closed.length,0);
  assert.equal(ledger(b)[0].status,"applyUncertain");
  assert.match(b.status(),/选择简历/);
});
test("Liepin allowance is enforced independently, and reaching it still allows read-only previews",async()=>{
  const b=await board(split(1)+split(2));
  b.field("daily",1);
  await b.go("auto");
  assert.deepEqual(b.log.sent,[1]);
  b.event(b.$("[data-tab=prefs]"),"click");
  await b.choose(1);
  assert.deepEqual(list(b),[id(2)]);
  b.click("selected");
  await wait(()=>b.status().includes("每日上限"));
  assert.ok(b.$("#confirm").hidden);
  assert.deepEqual(b.log.sent,[1]);
  assert.equal(b.$("#today").textContent,"今日尝试 1 / 1");
});
test("A new batch picks up results appended on scroll and ignores duplicates",async()=>{
  const b=await board(split(1)+split(1)+split(2,{area:"上海/北京"}),{setup({list}){
    let pos=0;
    Object.defineProperty(list,"scrollTop",{get:()=>pos,set:v=>{
      pos=v;
      if(!list.querySelector('[data-n="3"]'))list.insertAdjacentHTML("beforeend",split(3));
    }});
  }});
  await b.choose(1);
  assert.deepEqual(list(b),[id(3)],b.status());
  assert.match(b.status(),/重复编号/);
  noApplication(b);
});

test("City search SSR list and agency category routes read only the main column",async()=>{
  const a=browser({2:{only:"聊一聊"}});
  for(const path of ["/city-sh/zhaopin/","/city-sh/zpjjlhyjy3g7b/","/zpjjlhyjy3g7b/"]){
    const b=await board(classic(1)+classic(2),{url:"https://www.liepin.com"+path,setup({list,document}){
      list.className="left-list-box";
      list.parentElement.id="lp-search-job-box";
      document.body.insertAdjacentHTML("beforeend",'<aside><div class="job-list-box">'+classic(3)+'</div></aside>');
    }},a.ext);
    await b.scan(2);
    assert.deepEqual(list(b),[id(1)],b.status());
    assert.match(b.status(),/仅聊天 1/);
    noApplication(b);
  }
  assert.ok(!a.log.opened.includes(href(3)));
  assert.equal(a.log.sent.length,0);
});
test("Classic detail accepts a scoped apply-job anchor, never navigates, and ignores a matching chat label",async()=>{
  const html=(n,attributes)=>'<section class="job-apply-container"><div class="job-apply-content">'+
    '<div class="name-box"><span class="name ellipsis-2">'+title(n)+'</span></div>'+
    '<div class="job-properties"><span>上海-浦东新区</span><span class="split"></span><span>硕士</span></div></div>'+
    '<div class="job-apply-operate"><div class="apply-box"><a class="btn-main submit" data-jobid="'+number(n)+'" data-jobkind="2" '+
    attributes+'>投简历</a><a data-selector="chat-chat">聊一聊</a></div></div></section>';
  const a=browser({1:{html:html(1,'data-selector="chat-chat"')},2:{html:html(2,'data-selector="apply-ats"')},
    3:{html:html(3,'data-selector="apply-job" href="https://other.invalid/"')},
    4:{html:html(4,'data-selector="apply-job"')}});
  const b=await board([1,2,3,4].map(n=>classic(n)).join(""),{},a.ext);
  await b.choose(1);
  assert.deepEqual(list(b),[id(4)],b.status());
  noApplication(b);
  await b.go();
  assert.deepEqual(a.log.sent,[4]);
  assert.equal(a.log.decoy,0);
  assert.equal(ledger(b)[0].status,"applied");
});
test("Background detail rejects unrelated senders, unauthorized messages and replays",async()=>{
  const br=browser();
  const {data:{token}}=await message(br.ext,"begin",{mode:"selected",settings:{},jobs:[job(1)]});
  assert.equal((await message(br.ext,"openDetail",{token,job:job(2)})).ok,false);
  await message(br.ext,"openDetail",{token,job:job(1)});
  const read=await message(br.ext,"readDetail",{token,id:id(1)});
  assert.equal(read.data.outcome,"ready");
  const raw={scope:"niuma-liepin-detail",op:"submit",job:job(1),nonce:read.data.nonce,until:sharedNow()+500};
  function sharedNow(){return br.page().ctx.Date.now();}
  assert.equal(br.direct(raw,{id:"test",tab:{id:5}}),undefined);
  assert.equal(br.direct(raw,{id:"different"}),undefined);
  assert.equal(br.direct({...raw,nonce:"stale"}),undefined);
  assert.equal(br.direct({...raw,until:sharedNow()-10}).outcome,"notClicked");
  assert.deepEqual(br.log.sent,[]);
  assert.ok((await message(br.ext,"claim",{token,job:job(1),detail:true})).ok);
  assert.equal((await message(br.ext,"submitDetail",{token,id:id(1)})).data.outcome,"clicked");
  assert.equal((await message(br.ext,"submitDetail",{token,id:id(1)})).ok,false);
  assert.equal((await message(br.ext,"cancelBeforeClick",{token,id:id(1)})).ok,false);
  assert.equal(br.direct(raw).outcome,"notClicked");
  assert.deepEqual(br.log.sent,[1]);
});
test("An unrelated message or a missing Continue Browsing button never causes an extra submission",async()=>{
  for(const wrong of [true,false]){
    const jobs={1:wrong?{onSend({doc}){doc.body.insertAdjacentHTML("beforeend",'<div role="dialog"><h2>打招呼成功</h2><button>继续沟通</button></div>');}}:{popup:true,noStay:true}};
    const b=await board(split(1)+split(2),{jobs});
    await b.go("auto");
    assert.deepEqual(b.log.sent,[1]);
    assert.equal(ledger(b)[0].status,wrong?"applyUncertain":"applied");
    assert.equal(b.log.stays,0);
    assert.match(b.status(),/已停止/);
    checkSafe(b);
  }
});
test("Stale dialog, recommendation, hidden CTA or conflicting visible controls cannot start submission",async()=>{
  const b=await board(split(1)+split(2)+split(3),{jobs:{
    1:{attrs:'style="display:none"'},2:{attrs:'style="opacity:0"'},3:{extra:'<button>马上网申</button>'}
  }});
  await b.scan(1);
  assert.deepEqual(list(b),[]);
  b.event(b.$("[data-tab=prefs]"),"click");
  b.document.body.insertAdjacentHTML("beforeend",'<div role="dialog"><h2 id="application-success-title">投递成功</h2><button>继续浏览</button></div>');
  b.click("auto");
  await wait(()=>b.status().includes("弹窗"));
  assert.ok(b.$("#confirm").hidden);
  noApplication(b);
});
test("A stopped or silently replaced detail is not retried and cannot debit a second job",async()=>{
  const br=browser({}, {filter(m){return m.op==="receipt";}});
  const b=await board(classic(1)+classic(2),{},br.ext);
  await b.go("auto");
  assert.deepEqual(br.log.sent,[1]);
  assert.equal(ledger(b)[0].status,"applyUncertain");
  assert.equal(br.log.ops.filter(k=>k==="submit").length,1);
  assert.equal(br.log.updated.length,0);
  assert.equal(br.log.closed.length,0);
});

test("A recruiter-only chat control outside the job header is never a résumé action",async()=>{
  const jobs={};
  for(const n of [1,2,3,4]) jobs[n]={html:'<section class="job-apply-container"><div class="name-box"><span class="name">'+title(n)+'</span></div>'+
    '<div class="job-properties"><span>上海-浦东新区</span></div></section>'+
    '<section class="recruiter-container"><a class="btn-chat" data-selector="chat-chat">聊一聊</a></section>'+
    '<div class="love-job-container"><button>投简历</button></div>'};
  const br=browser(jobs);
  const b=await board([1,2,3,4,5].map(n=>classic(n)).join(""),{},br.ext);
  await b.scan(1);
  assert.deepEqual(list(b),[id(5)],b.status());
  assert.match(b.status(),/仅聊天 4/);
  assert.equal(br.log.decoy,0);
  assert.deepEqual(br.log.sent,[]);
  noApplication(b);
});
test("An open chat or résumé editor stops before inspecting private fields",async()=>{
  for(const privateClass of ["chat-window","resume-preview"]) {
    const b=await board(split(1));
    const n=b.document.createElement("div");
    n.setAttribute("role","dialog");
    n.innerHTML='<section class="'+privateClass+'"><textarea></textarea></section>';
    b.document.body.append(n);
    for(const attr of ["innerText","textContent"]) Object.defineProperty(n,attr,{get(){throw Error("private content read");}});
    await b.scan(1);
    assert.match(b.status(),/关闭猎聘聊天或简历面板/);
    noApplication(b);
  }
});
