import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as pause} from "node:timers/promises";
import {board,split,classic,job,number,id,title,company,href,url,browser,detailHTML} from "./liepin-fixtures.mjs";
import {extension,wait,manifest} from "./harness.mjs";

const chat=()=>({only:"聊一聊",chat:true});
const disabled=b=>b.button("selected").disabled;
const records=b=>b.ext.local.state.lpRecords||[];
const ids=b=>b.all("#rows input").map(n=>n.dataset.job);
const send=(e,op,params={})=>e.send({scope:"boss-batch-contact",op,...params},
  {id:"test",tab:{id:24,windowId:4},frameId:0,documentId:"search",url});
function dry(b){
  assert.deepEqual(b.log.chatted||[],[]);
  assert.deepEqual(b.log.sent,[]);
  assert.equal(b.log.decoy+b.log.nav,0);
  assert.ok(!b.log.ops.includes("claim"));
  assert.equal(records(b).length,0);
}
const statuses=b=>records(b).map(j=>j.status);
const proceed=async b=>{b.click("confirm");await b.finish(16000);};

test("Screenshot regression: of 96 scanned, 86 keyword misses and 2 incomplete cards leave 8 Shanghai chat entries",async()=>{
  const jobs={},cards=[];
  for(let n=1;n<=96;n++){
    if(n<=86)cards.push(split(n,{title:"投资经理 "+n}));
    else if(n<89)cards.push(split(n,{company:""}));
    else {
      const t="高频量化研究员 "+n;
      cards.push(split(n,{title:t,area:"上海-黄兴",salary:"15-20k·18薪"}));
      jobs[n]={...chat(),title:t,place:"上海-杨浦区"};
    }
  }
  const b=await board(cards.join(""),{jobs,scanTimeout:25000});
  assert.equal(b.$("[name=chatFallback]").checked,true);
  assert.equal(b.$(".edition").textContent,"v"+manifest.version);
  assert.equal(b.button("auto").textContent,"找岗并确认");
  await b.choose(10);
  assert.match(b.status(),/已看 96 个.*可直接投递 0 个.*可聊一聊 8 个/);
  assert.match(b.status(),/关键词 86/);
  assert.match(b.status(),/缺公司名 2/);
  assert.equal(b.all(".chat-kind").length,8);
  assert.equal(b.$("#picked").textContent,"已选 8 / 8");
  await b.probe();
  assert.match(b.status(),/首项可聊一聊/);
  await b.review();
  assert.match(b.$("#what").textContent,/所选 8 个.*投简历 0.*聊一聊 8/);
  dry(b);
  b.click("confirm",false);await pause(30);dry(b);
  await proceed(b);
  assert.deepEqual(b.log.chatted,[89,90,91,92,93,94,95,96]);
  assert.deepEqual(b.log.sent,[]);
  assert.equal(b.log.decoy+b.log.nav,0);
  assert.deepEqual(statuses(b),Array(8).fill("lpChatStarted"));
  assert.match(b.status(),/已投递 0 个.*已发起沟通 8/);
  assert.doesNotMatch(b.$("#past").textContent,/已投递|已打招呼/);
  assert.equal(b.$("#today").textContent,"今日尝试 8 / 100");
});

test("Mixed auto discovery is read-only until batch review, supports cancel and prefers direct application",async()=>{
  const b=await board(split(1)+split(2)+split(3)+split(4),{
    jobs:{1:{...chat(),only:"继续聊"},2:chat(),3:{chat:true,popup:true},4:chat()}
  });
  b.field("count",2);
  await b.review("auto");
  assert.deepEqual(ids(b),[id(2),id(3)]);
  assert.match(b.$("#what").textContent,/投简历 1 · 聊一聊 1/);
  const review=b.all("#review [role=listitem]");
  assert.equal(review.length,2);
  assert.match(review[0].textContent,/^聊一聊.*示例研究机构2.*上海.*35-50k/);
  assert.match(review[1].textContent,/^投简历.*示例研究机构3/);
  assert.doesNotMatch(b.$("#review").textContent,/示例研究机构[14]/);
  assert.match(b.$("#fileNote").textContent,/发起沟通/);
  assert.equal(b.ext.session.state.batch,undefined);
  dry(b);
  b.click("back");
  assert.equal(b.$("#list").hidden,false);
  dry(b);
  await b.go();
  assert.deepEqual(b.log.sent,[3]);
  assert.deepEqual(b.log.chatted,[2]);
  assert.equal(b.log.stays,1);
  assert.equal(b.log.decoy+b.log.nav,0);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  assert.equal(b.$("#today").textContent,"今日尝试 2 / 100");
});
test("A Shenzhen list with a Shanghai target never opens any job, clear mismatch advice and zero debit",async()=>{
  const b=await board(split(1,{area:"深圳-南山区"})+split(2,{area:"深圳"})+split(3,{area:"深圳-盐田区"}),
    {jobs:{1:chat(),2:chat(),3:chat()}});
  await b.scan(10);
  assert.match(b.status(),/深圳.*上海.*切换/);
  assert.match(b.status(),/城市 3/);
  assert.deepEqual(ids(b),[]);
  assert.deepEqual(b.log.opened,[]);
  assert.ok(disabled(b));
  dry(b);
});
test("Per-job choice never changes after review, neither direction gets substituted",async()=>{
  const jobs={1:chat(),2:{},3:chat()};
  const b=await board(split(1)+split(2)+split(3),{jobs});
  await b.choose(2);
  await b.review();
  jobs[1]={};
  jobs[2]=chat();
  await proceed(b);
  assert.match(b.status(),/入口已变化 2/);
  assert.ok(!b.log.opened.includes(3));
  dry(b);
});
test("An unselected job stays out, and a late CTA change rolls back the reservation",async()=>{
  const b=await board(split(1)+split(2),{jobs:{1:chat(),2:chat()},rpc({msg,detail}){
    if(msg.op==="claim") detail.querySelector("button").textContent="继续聊";
  }});
  await b.choose(2);
  b.check(b.all("#rows input")[1],false);
  await b.go();
  assert.ok(b.log.ops.includes("cancelBeforeClick"));
  assert.deepEqual(statuses(b),[]);
  assert.deepEqual(b.log.chatted||[],[]);
  assert.equal(b.log.decoy,0);
  assert.deepEqual(ids(b),[id(2)]);
});
test("New positive notice confirms a greeting, while generic notifications never confirm a résumé or greeting",async()=>{
  const b=await board(split(1)+split(2),{jobs:{
    1:{only:"聊一聊",chat({doc,b}){b.textContent="继续聊";doc.body.insertAdjacentHTML("beforeend",'<div class="ant-message-success">打招呼成功</div>');}},
    2:{only:"聊一聊",chat({doc,b}){b.textContent="继续聊";doc.body.insertAdjacentHTML("beforeend",'<div role="alert">发送成功</div>');}}
  }});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.chatted,[1,2]);
  assert.deepEqual(statuses(b),["lpGreeted","lpChatStarted"]);
  assert.deepEqual(b.log.sent,[]);
  assert.match(b.status(),/已投递 0 个.*已打招呼 1.*已发起沟通 1/);
});
test("An unrelated or stale positive notice cannot turn an unconfirmed click into success or trigger the next job",async()=>{
  const b=await board(split(1)+split(2),{
    setup({document}){document.body.insertAdjacentHTML("beforeend",'<div class="ant-message-notice">打招呼成功</div>');},
    jobs:{1:{only:"聊一聊",chat({doc}){
      doc.body.insertAdjacentHTML("beforeend",'<div role="alert" data-job-id="82345678">消息发送成功</div>');
    }},2:chat()}
  });
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(statuses(b),["lpChatUncertain"]);
  assert.match(b.$("#past").textContent,/沟通待核实/);
  const again=await board(split(1)+split(2),{jobs:{1:chat(),2:chat()}},b.ext);
  await again.scan(1);
  assert.deepEqual(ids(again),[id(2)]);
  assert.equal(again.$("#today").textContent,"今日尝试 1 / 100");
});
test("Prior chat, hidden, disabled, conflicting and outside controls are excluded",async()=>{
  const jobs={
    1:{only:"继续聊"},2:{...chat(),chatAttrs:"disabled"},3:{...chat(),chatAttrs:'style="display:none"'},
    4:{...chat(),chatAttrs:'data-selector="apply-job"'},5:{...chat(),chatAttrs:'aria-label="继续聊"'},
    6:{...chat(),extra:'<button>聊一聊</button>'},7:{...chat(),chatAttrs:'data-job-id="85000077"'},
    8:{...chat(),extra:"<button>马上网申</button>"},9:{...chat(),extra:"<button>已投递</button>"},
    10:{...chat(),extra:"<button>优先投递</button>"},11:chat()
  };
  const b=await board(Object.keys(jobs).map(n=>split(Number(n))).join(""),{jobs});
  await b.choose(1);
  assert.deepEqual(ids(b),[id(11)],b.status());
  assert.ok(!b.log.ops.includes("claim"));
  dry(b);
});
test("Daily cap is shared between chat and applications and preview remains free",async()=>{
  const b=await board(split(1)+split(2),{jobs:{1:chat()}});
  b.field("daily",1);
  await b.review("auto");
  assert.match(b.$("#what").textContent,/所选 1 个/);
  dry(b);
  await proceed(b);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.sent,[]);
  b.event(b.$("[data-tab=prefs]"),"click");
  await b.choose(1);
  assert.deepEqual(ids(b),[id(2)]);
  b.click("selected");
  await wait(()=>b.status().includes("每日上限"));
  assert.equal(records(b).length,1);
});
test("Switching off the fallback drops the previous roster and persists direct-only mode",async()=>{
  const b=await board(split(1)+split(2),{jobs:{1:chat()}});
  await b.choose(2);
  b.event(b.$("[data-tab=prefs]"),"click");
  b.field("chatFallback",false);
  await wait(()=>b.ext.local.state.lpSettings?.chatFallback===false);
  assert.deepEqual(ids(b),[]);
  const other=await board(split(1)+split(2),{jobs:{1:chat()}},b.ext);
  assert.equal(other.$("[name=chatFallback]").checked,false);
  await other.choose(1);
  assert.deepEqual(ids(other),[id(2)]);
  assert.match(other.status(),/仅聊天 1/);
  dry(b);dry(other);
});

test("Classic details use the approved contact action only, close inactive helpers and ignore list-side chat",async()=>{
  const html=detailHTML(1,chat()).replace(/<button[^>]*>聊一聊<\/button>/,
    '<a data-selector="chat-chat" data-jobid="'+number(1)+'">聊一聊</a>');
  const br=browser({1:{...chat(),html},2:{chat:true,popup:true}});
  const b=await board(classic(1)+classic(2),{},br.ext);
  await b.choose(2);
  dry(b);
  assert.deepEqual(br.log.chatted||[],[]);
  assert.deepEqual(br.log.sent,[]);
  assert.equal(br.log.closed.length,1);
  await b.go();
  assert.deepEqual(br.log.chatted,[1]);
  assert.deepEqual(br.log.sent,[2]);
  assert.equal(br.log.decoy+b.log.decoy+b.log.nav,0);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  assert.equal(br.log.closed.length,2);
  assert.equal(br.tab(),null);
});
test("Worker denies unreviewed chats, changed actions, attachments, false receipts and retries",async()=>{
  const e=extension(),j={...job(1),action:"chat"},k={...job(2),action:"apply"};
  const request={mode:"selected",settings:{},jobs:[j,k]};
  assert.equal((await send(e,"begin",request)).ok,false);
  assert.equal((await send(e,"begin",{...request,allowChat:true,settings:{chatFallback:false}})).ok,false);
  for(const mode of ["scan","probe","auto"]){
    const {data:{token}}=await send(e,"begin",{...request,allowChat:true,mode});
    assert.equal((await send(e,"claim",{token,job:j,action:"chat"})).ok,false);
    assert.ok((await send(e,"end",{token})).ok);
  }
  const {data:{token}}=await send(e,"begin",{...request,allowChat:true});
  for(const [job,action] of [[j,"apply"],[k,"chat"],[{...k,action:"chat"},"chat"],[{...j,action:"apply"},"apply"]]){
    assert.equal((await send(e,"claim",{token,job,action})).ok,false);
  }
  assert.equal(e.local.state.lpRecords,undefined);
  const grant=await send(e,"claim",{token,job:j,action:"chat"});
  assert.equal(grant.data.action,"chat");
  const ref={token,id:j.id};
  assert.equal((await send(e,"file",ref)).ok,false);
  for(const status of ["applied","sent","greeted","applyUncertain"]) {
    assert.equal((await send(e,"result",{...ref,status})).ok,false);
  }
  assert.ok((await send(e,"result",{...ref,status:"lpChatUncertain"})).ok);
  assert.equal((await send(e,"claim",{token,job:k,action:"apply"})).ok,false);
  assert.equal((await send(e,"result",{...ref,status:"lpGreeted"})).ok,false);
  assert.equal(e.local.state.lpRecords.length,1);
  assert.equal(e.local.state.lpRecords[0].status,"lpChatUncertain");
});
test("Chat restrictions take precedence over a changed label and stop without further clicks",async()=>{
  for(const text of ["开聊提醒","已屏蔽","沟通次数达到上限","请先登录","操作失败"]) {
    const b=await board(split(1)+split(2),{jobs:{
      1:{only:"聊一聊",chat({doc,b}){b.textContent="继续聊";
        doc.body.insertAdjacentHTML("beforeend",'<div role="alert">'+text+'</div>');}},
      2:chat()
    }});
    await b.choose(2);await b.go();
    assert.match(b.status(),/已停止.*(受限|上限|登录)/);
    assert.deepEqual(b.log.chatted,[1]);
    assert.deepEqual(statuses(b),["lpChatUncertain"]);
    assert.equal(b.log.decoy+b.log.nav,0);
  }
});
test("A modal chat opens once, remains untouched and cannot be read or mistaken for a sent greeting",async()=>{
  let reads=0;
  const b=await board(split(1)+split(2),{jobs:{1:{only:"聊一聊",chat({doc,b,log}){
    b.textContent="继续聊";
    const modal=doc.createElement("section");
    modal.setAttribute("role","dialog");
    modal.innerHTML='<div class="chat-window"><textarea></textarea><button>发送</button><div role="alert">打招呼成功</div></div>';
    modal.querySelector("button").onclick=()=>log.decoy++;
    doc.body.append(modal);
    for(const n of [modal,...modal.querySelectorAll("*")])for(const attr of ["innerText","textContent","value"])
      Object.defineProperty(n,attr,{get(){reads++;throw Error("chat read");}});
  }},2:chat()}});
  await b.choose(2);await b.go();
  assert.equal(reads,0);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(statuses(b),["lpChatStarted"]);
  assert.match(b.status(),/聊天弹窗仍在/);
  assert.deepEqual(ids(b),[id(2)]);
  assert.equal(b.log.decoy+b.log.nav,0);
});
test("Stopping discovery or changing the list cancels confirmation without any fallback action",async()=>{
  const b=await board(split(1)+split(2),{jobs:{1:chat(),2:chat()},freeze:true});
  b.click("auto");
  await wait(()=>b.log.opened.length>0);
  b.click("stop");await b.finish();
  assert.equal(b.$("#confirm").hidden,true);
  assert.match(b.status(),/已手动停止/);
  dry(b);
  const other=await board(split(1),{jobs:{1:chat()}});
  await other.review("auto");
  other.location.href=url+"&currentPage=2";
  other.click("confirm");await pause(30);
  assert.equal(other.$("#confirm").hidden,true);
  dry(other);
});

test("Upgrading 1.7.0 keeps prior preferences, daily usage and both platforms' history intact",async()=>{
  const ext=extension();
  const settings={city:"上海",keywords:"研究员",blockedCompanyKeywords:"排除示例",count:6,daily:300};
  const previous={...job(1),status:"applyUncertain",at:Date.now(),date:ext.R.dateKey()};
  const boss={settings:{...ext.R.defaults,city:"深圳",daily:500},records:[{id:"old-boss",status:"sent"}]};
  await ext.local.set({...boss,lpSettings:settings,lpRecords:[previous]});
  const b=await board(split(1)+split(2),{jobs:{1:chat(),2:chat()}},ext);
  assert.equal(b.$("[name=chatFallback]").checked,true);
  assert.equal(b.$("[name=city]").value,"上海");
  assert.equal(b.$("[name=keywords]").value,"研究员");
  assert.equal(b.$("#today").textContent,"今日尝试 1 / 300");
  await b.review("auto");
  assert.deepEqual(ids(b),[id(2)]);
  assert.equal(b.all("#review [role=listitem]").length,1);
  assert.deepEqual(b.log.chatted||[],[]);
  assert.deepEqual(b.log.sent,[]);
  assert.deepEqual(records(b),[previous]);
  b.click("back");
  assert.deepEqual(ext.local.state.records,boss.records);
  assert.deepEqual(ext.local.state.settings,boss.settings);
  assert.equal(ext.local.state.lpSettings.daily,300);
  assert.equal(ext.local.state.lpSettings.chatFallback,true);
  assert.equal(ext.local.state.lpSettings.blockedCompanyKeywords,settings.blockedCompanyKeywords);
  assert.deepEqual(records(b),[previous]);
});

test("Tab diagnostics cannot renew a grant, extend the batch, store arbitrary strings or overwrite with a preview",async()=>{
  const e=extension(),j={...job(1),action:"apply"};
  const start={mode:"selected",settings:{},jobs:[j],activity:{background:false}};
  const {data:{token}}=await send(e,"begin",start);
  const {data:{until}}=await send(e,"claim",{token,job:j,action:"apply"});
  const expiry=e.session.state.batch.expires;
  const activity={background:true,maxDelay:925,reason:"a private value",url:"https://example.invalid",id:j.id};
  assert.equal((await send(e,"activity",{token:"wrong",activity})).ok,false);
  assert.equal(e.local.state.lpLastRun.background,false);
  assert.ok((await send(e,"activity",{token,activity})).ok);
  assert.equal(e.session.state.batch.expires,expiry);
  assert.equal(e.session.state.batch.pending.until,until);
  assert.equal(e.local.state.lpLastRun.background,true);
  assert.doesNotMatch(JSON.stringify(e.local.state.lpLastRun),/private|invalid|82000001/);
  e.session.state.batch.expires=0;
  assert.equal((await send(e,"activity",{token,activity})).ok,false);
  assert.equal((await send(e,"result",{token,id:j.id,status:"applied"})).ok,false);
  assert.equal(e.local.state.lpRecords[0].status,"applyUncertain");
  await send(e,"end",{token,activity:{...activity,reason:"expired"}});
  const prior=structuredClone(e.local.state.lpLastRun);
  assert.equal(prior.reason,"expired");
  const preview=await send(e,"begin",{...start,mode:"scan"});
  assert.ok((await send(e,"end",{token:preview.data.token,activity})).ok);
  assert.deepEqual(e.local.state.lpLastRun,prior);
});

test("The worker validates a wake-up against its original batch at delivery and never renews a lease",async()=>{
  const e=extension(),start={mode:"selected",settings:{},jobs:[job(1)]};
  const {data:{token}}=await send(e,"begin",start);
  const {batch}=e.session.state;
  for(const ms of [-1,1001,0.2,NaN,"100"]){
    assert.equal((await send(e,"waitStep",{token,ms})).ok,false);
  }
  assert.equal((await send(e,"waitStep",{token:"wrong",ms:0})).ok,false);
  const foreign={id:"test",tab:{id:24,windowId:4},frameId:0,documentId:"other",url};
  const msg={scope:"boss-batch-contact",op:"waitStep",token,ms:0};
  assert.equal((await e.send(msg,foreign)).ok,false);
  assert.equal((await e.send(msg,{...foreign,documentId:"search",frameId:1})).ok,false);
  const wake=await send(e,"waitStep",{token,ms:1});
  assert.deepEqual(wake.data,{ready:true});
  assert.deepEqual(e.session.state.batch,batch);
  const late=send(e,"waitStep",{token,ms:750});
  assert.ok((await send(e,"end",{token})).ok);
  const next=await send(e,"begin",start);
  assert.ok(next.ok);
  assert.equal((await late).ok,false);
  assert.equal(e.session.state.batch.token,next.data.token);
  assert.equal(e.local.state.lpRecords,undefined);
  e.session.state.batch.expires=0;
  assert.equal((await send(e,"waitStep",{token:next.data.token,ms:0})).ok,false);
});
