// Simulated Liepin windows. No login, private conversation or résumé.
import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as pause} from "node:timers/promises";
import {board,split,classic,browser,company,title,number,id} from "./liepin-fixtures.mjs";
import {wait,suspendTimers} from "./harness.mjs";

function windows(doc,n,log,opt={}) {
  const root=doc.createElement("div");
  const icon='<span role="img" aria-label="close"><svg data-icon="close"></svg></span>';
  const close=opt.noX?"":'<div class="header-action">'+icon+'</div>';
  const jobInfo='<div class="header-job"><div><span title="'+(opt.title||title(n))+'"></span><span title="硕士"></span><span>30-60k·16薪</span></div>'+
    '<div><div><span title="'+(opt.company||company(n))+'"></span><span title="融资未公开"></span><span title="上海"></span></div><div><span role="img" aria-label="link"></span></div></div></div>';
  root.innerHTML='<div class="im-ui-chat-modal-container"><div class="ant-im-modal-wrap im-ui-basic-chat-wrapper">'+
    '<div role="dialog" class="ant-im-modal im-ui-basic-chat-modal" '+(opt.attrs||'')+'><div class="ant-im-modal-content"><div class="ant-im-modal-body">'+
    '<div class="im-ui-chat-container"><div class="header"><div class="user-bar"><div><span></span><div></div></div>'+close+'</div>'+
    (opt.noJob?"":jobInfo)+'</div><div class="im-ui-chat-list"><div role="alert">消息发送成功</div><button aria-label="Close">'+icon+'</button></div>'+
    '<div class="im-ui-chat-input"><button>发简历</button><button>交换手机号</button><button>交换微信号</button>'+
    '<textarea placeholder="请输入文字，按Enter键发送"></textarea><button>发送</button></div></div></div></div></div></div></div>'+
    (opt.list===false?"":'<div class="ant-im-drawer ant-im-drawer-open"><div class="ant-im-drawer-content-wrapper">'+
      '<div class="ant-im-drawer-content" id="im-basic-contact" role="dialog"><div class="ant-im-drawer-wrapper-body">'+
      '<div class="ant-im-drawer-header"><div class="ant-im-drawer-header-title">'+
      (opt.noDrawerX?"":'<button class="ant-im-drawer-close" type="button" aria-label="Close">'+icon+'</button>')+
      '<div class="ant-im-drawer-title">我的沟通</div></div></div><div class="ant-im-drawer-body">'+
      '<div class="im-ui-contact-list-wrapper"><button class="ant-im-drawer-close" aria-label="Close">'+icon+'</button></div>'+
      '</div></div></div></div></div>');
  const modal=root.querySelector(".im-ui-basic-chat-wrapper"),drawer=root.querySelector(".ant-im-drawer");
  const modalX=root.querySelector(".header-action");
  const drawerX=root.querySelector(".ant-im-drawer-header .ant-im-drawer-close");
  if(opt.nestedIcon && drawerX){
    // React constructs this icon button in the DOM. Parsing nested buttons
    // from an HTML string would incorrectly turn them into siblings.
    drawer.classList.add("ant-im-teno-drawer");
    const inner=doc.createElement("button");
    inner.type="button";
    inner.className="ant-im-btn ant-im-btn-text ant-im-btn-sm ant-im-btn-icon-only ant-im-teno-btn";
    inner.append(drawerX.firstElementChild);
    drawerX.append(inner);
  }
  for(const n of root.querySelectorAll("button,a,[role=img],textarea")) n.onclick=()=>log.decoy++;
  const closeWindow=(kind)=>{
    (log.closes||=[]).push(kind+n);
    if(opt.sticky) return;
    const remove=()=>{
      if(kind==="chat" || !opt.separate) modal.remove();
      if(kind==="list") drawer.remove();
    };
    if(opt.delay) setTimeout(remove,opt.delay);else remove();
  };
  if(modalX)modalX.onclick=()=>closeWindow("chat");
  if(drawerX)drawerX.onclick=()=>closeWindow("list");
  doc.body.append(root);
  if(opt.privateGuard)for(const el of [root,...root.querySelectorAll("*")]){
    for(const attr of ["innerText","textContent","value"]){
      Object.defineProperty(el,attr,{configurable:true,get(){
        log.privateRead=(log.privateRead||0)+1;
        throw Error("IM content read");
      }});
    }
  }
  return {root,modal,drawer,modalX,drawerX};
}
function chat(opt={}){
  return {only:"聊一聊",chat({doc,b,n,log}){
    if(!opt.sameButton)b.textContent="继续聊";
    const open=()=>{
      const w=windows(doc,n,log,opt);
      if(opt.hook)opt.hook({...w,doc,b,log,n});
    };
    if(opt.openDelay)setTimeout(open,opt.openDelay);else open();
  }};
}
const statuses=b=>(b.ext.local.state.lpRecords||[]).map(r=>r.status);
const cards=(count=2)=>Array.from({length:count},(_,i)=>split(i+1)).join("");
function noDecoys(log){
  assert.equal(log.privateRead||0,0);
  assert.equal(log.decoy,0);
  assert.equal(log.nav||0,0);
  assert.deepEqual(log.files||[],[]);
}

test("Liepin IM regression: a native conversation and contacts drawer close before the next reviewed job",async()=>{
  const b=await board(cards(),{jobs:{1:chat(),2:{popup:true}}});
  await b.choose(2);await b.review();
  assert.equal(b.log.chatted,undefined);
  assert.equal(b.log.closes,undefined);
  b.click("confirm");await b.finish();
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.sent,[2],b.status());
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  assert.deepEqual(b.log.closes,["list1"]);
  assert.equal(b.$("#today").textContent,"今日尝试 2 / 100");
  assert.equal(b.document.querySelector(".im-ui-basic-chat-modal"),null);
  assert.equal(b.document.querySelector("#im-basic-contact"),null);
  noDecoys(b.log);
});

test("Ten consecutive conversations, two different layouts and delayed open/close, no private content read",async()=>{
  const seq=Array.from({length:10},(_,i)=>i+1);
  const jobs=Object.fromEntries(seq.map(n=>[n,chat({
    privateGuard:true,list:n%2===1,delay:24,openDelay:n===1?120:4,sameButton:n%3===0,
    hook({doc,log}){
      if(doc.querySelectorAll(".im-ui-basic-chat-modal").length!==1)log.decoy++;
    }
  })]));
  const b=await board(cards(10),{jobs});
  await b.choose(10);
  assert.equal(b.$("#picked").textContent,"已选 10 / 10");
  await b.go("selected",15000);
  assert.deepEqual(b.log.chatted,seq,b.status());
  assert.deepEqual(b.log.closes,seq.map(n=>(n%2?"list":"chat")+n));
  assert.deepEqual(statuses(b),Array(10).fill("lpChatStarted"));
  assert.match(b.status(),/已投递 0 个.*已发起沟通 10/);
  assert.equal(b.$("#today").textContent,"今日尝试 10 / 100");
  noDecoys(b.log);
});
test("The drawer and chat may need separate closes, but only the verified header X can be used",async()=>{
  const b=await board(cards(),{jobs:{1:chat({separate:true,delay:20,privateGuard:true}),2:{}}});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.closes,["list1","chat1"],b.status());
  assert.deepEqual(b.log.sent,[2]);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  noDecoys(b.log);
});
test("Still-open contacts list or chat before a batch is left untouched, no reservation",async()=>{
  for(const listOnly of [false,true]){
    const b=await board(cards(),{jobs:{1:chat()}});
    await b.choose(2);
    const w=windows(b.document,1,b.log,{privateGuard:true});
    if(listOnly)w.modal.remove();
    b.click("selected");
    await wait(()=>b.status().includes("请先收起"));
    assert.equal(b.$("#confirm").hidden,true);
    assert.ok(b.document.querySelector("#im-basic-contact"));
    assert.equal(b.log.closes,undefined);
    assert.equal(b.log.chatted,undefined);
    assert.deepEqual(statuses(b),[]);
    noDecoys(b.log);
  }
});
test("Conflicting company, title, IDs, multiple or replaced dialogs cannot be auto-closed",async()=>{
  for(const opt of [{title:"另一岗位"},{company:"其他公司"},{attrs:'data-job-id="'+number(18)+'"'},
    {hook({doc,log}){windows(doc,2,log);}},
    {hook({root,doc,log}){setTimeout(()=>{root.remove();windows(doc,1,log);},45);}}]){
    const b=await board(cards(),{jobs:{1:chat({...opt,privateGuard:true}),2:{}}});
    await b.choose(2);await b.go();
    assert.equal(b.log.closes,undefined,b.status());
    assert.deepEqual(b.log.chatted,[1]);
    assert.deepEqual(b.log.sent,[]);
    assert.deepEqual(statuses(b),["lpChatUncertain"]);
    assert.match(b.status(),/已停止/);
    assert.equal(b.$("#picked").textContent,"已选 1 / 1");
    noDecoys(b.log);
  }
});
test("Blocking dialog, platform limit, verification and résumé chooser are not dismissed with the IM",async()=>{
  for(const markup of ['<div role="dialog">确认发送</div>','<div class="ant-im-modal">开聊提醒</div>',
    '<div role="alert">沟通次数达到上限</div>','<div class="captcha-wrap"></div>',
    '<div class="ant-im-message-notice">聊天功能正在初始化，请稍后重试</div>',
    '<div class="resume-preview"></div>','<section role="alertdialog"></section>']){
    const b=await board(cards(),{jobs:{1:chat({privateGuard:true,hook({doc,modal}){
      const host=markup.includes("resume-preview") || markup.includes("alertdialog")?
        modal.querySelector(".im-ui-chat-container"):doc.body;
      host.insertAdjacentHTML("beforeend",markup);
    }}),2:{}}});
    await b.choose(2);await b.go();
    assert.equal(b.log.closes,undefined);
    assert.deepEqual(b.log.chatted,[1]);
    assert.deepEqual(b.log.sent,[]);
    assert.deepEqual(statuses(b),["lpChatUncertain"],b.status());
    noDecoys(b.log);
  }
});
test("When dismissal is unsafe or ignored, never retry an X and leave remaining jobs selected",async()=>{
  for(const opt of [{noX:true,list:false},{noDrawerX:true},{sticky:true},{noJob:true}]){
    const b=await board(cards(),{jobs:{1:chat({...opt,privateGuard:true}),2:{}}});
    await b.choose(2);await b.go();
    assert.deepEqual(b.log.closes||[],opt.sticky?["list1"]:[]);
    assert.deepEqual(b.log.sent,[]);
    assert.deepEqual(b.log.chatted,[1]);
    assert.deepEqual(statuses(b),["lpChatStarted"]);
    const reason=opt.sticky?/已点「我的沟通」的关闭按钮/:opt.noX?/聊天窗顶部的关闭按钮/:
      opt.noJob?/未核对到聊天窗顶部的职位/:/「我的沟通」标题栏的关闭按钮/;
    assert.match(b.status(),reason);
    assert.equal(b.$("#picked").textContent,"已选 1 / 1");
    noDecoys(b.log);
  }
});
test("Trusted IM takeover or manual stop prevents all subsequent close and application clicks",async()=>{
  for(const type of ["pointerdown","keydown","beforeinput","input","stop"]){
    const b=await board(cards(),{jobs:{1:chat({privateGuard:true,hook({root}){
      if(type==="stop") b.click("stop");
      else b.event(root.querySelector("textarea"),type);
    }}),2:{}}});
    await b.choose(2);await b.go();
    assert.match(b.status(),type==="stop"?/手动停止/:/接管猎聘聊天窗/);
    assert.equal(b.log.closes,undefined);
    assert.deepEqual(b.log.chatted,[1]);
    assert.deepEqual(b.log.sent,[]);
    assert.deepEqual(statuses(b),["lpChatUncertain"]);
    noDecoys(b.log);
  }
});
test("Inactive dedicated detail also closes its own IM and cannot send any attachment",async()=>{
  const br=browser({1:chat({privateGuard:true}),2:{popup:true}});
  const b=await board(classic(1)+classic(2),{},br.ext);
  await b.choose(2);await b.go();
  assert.deepEqual(br.log.chatted,[1],b.status());
  assert.deepEqual(br.log.closes,["list1"]);
  assert.deepEqual(br.log.sent,[2]);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  assert.equal(br.tab(),null);
  noDecoys(br.log);
});
test("The 1.7.1 pending attempt stays excluded after reload, and the other nine need a new confirmation",async()=>{
  const b=await board(cards(10),{jobs:Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,chat()]))});
  const record={id:id(1),title:title(1),company:company(1),area:"上海",date:b.ext.R.dateKey(),at:Date.now(),status:"lpChatUncertain"};
  await b.ext.local.set({lpRecords:[record]});
  await b.choose(10);
  assert.equal(b.$("#picked").textContent,"已选 9 / 9");
  assert.deepEqual(b.all("#rows input").map(n=>n.dataset.job),Array.from({length:9},(_,i)=>id(i+2)));
  await b.review();await pause(40);
  assert.deepEqual(b.ext.local.state.lpRecords,[record]);
  assert.equal(b.log.chatted,undefined);
  assert.equal(b.log.closes,undefined);
  b.click("back");
  assert.equal(b.$("#today").textContent,"今日尝试 1 / 100");
  noDecoys(b.log);
});

test("Cold-loading IM may appear after the job header changed to Continue Chat",async()=>{
  const b=await board(cards(),{setup({document}){
    document.body.insertAdjacentHTML("beforeend",'<div class="im-ui-chat-modal-container"></div>');
  },jobs:{1:chat({privateGuard:true,openDelay:285}),2:{}}});
  await b.choose(2);await b.go();
  await pause(300);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.closes,["list1"],b.status());
  assert.deepEqual(b.log.sent,[2]);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  noDecoys(b.log);
});
test("A delayed job header and a contact list without an ID use the exact drawer header close",async()=>{
  const b=await board(cards(),{jobs:{1:chat({privateGuard:true,hook({root,drawerX}){
    root.querySelector("#im-basic-contact").removeAttribute("id");
    drawerX.removeAttribute("aria-label");
    const bar=root.querySelector(".header-job");
    const head=bar.parentElement;
    bar.remove();
    setTimeout(()=>head.append(bar),115);
  }}),2:{}}});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.closes,["list1"],b.status());
  assert.deepEqual(b.log.sent,[2]);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  noDecoys(b.log);
});

test("Nested Liepin drawer icon: all eight confirmed chats advance past the first, never click the inner button",async()=>{
  const seq=Array.from({length:8},(_,i)=>i+1);
  const jobs=Object.fromEntries(seq.map(n=>[n,chat({nestedIcon:true,privateGuard:true,delay:24})]));
  const b=await board(cards(8),{jobs});
  await b.choose(8);await b.review();
  assert.equal(b.log.chatted,undefined);
  b.click("confirm");await b.finish(14000);
  assert.deepEqual(b.log.chatted,seq,b.status()+"\n"+b.$("#picked").textContent);
  assert.deepEqual(b.log.closes,seq.map(n=>"list"+n));
  assert.deepEqual(statuses(b),seq.map(()=>"lpChatStarted"));
  assert.deepEqual(b.log.sent,[]);
  assert.equal(b.$("#today").textContent,"今日尝试 8 / 100");
  assert.equal(b.all("#rows input").length,0);
  noDecoys(b.log);
});

test("Identical-looking nested actions never get a click outside the exact drawer close shape",async()=>{
  const mutations=[
    (x)=>x.setAttribute("aria-label","发简历"),
    (x)=>x.setAttribute("data-selector","send-message"),
    (x)=>x.querySelector("svg").setAttribute("data-icon","send"),
    (x)=>x.setAttribute("disabled",""),
    (x)=>x.setAttribute("type","submit"),
    (x)=>x.parentElement.append(x.cloneNode(true)),
    (x)=>x.parentElement.setAttribute("aria-label","继续沟通"),
    (x)=>x.closest(".ant-im-drawer-header-title").classList.remove("ant-im-drawer-header-title")
  ];
  for(const mutate of mutations){
    const b=await board(cards(),{jobs:{
      1:chat({nestedIcon:true,privateGuard:true,hook({drawerX}){mutate(drawerX.firstElementChild);}}),
      2:{}
    }});
    await b.choose(2);await b.go();
    assert.equal(b.log.closes,undefined,b.status());
    assert.match(b.status(),/未识别到「我的沟通」标题栏的关闭按钮/);
    assert.deepEqual(b.log.chatted,[1]);
    assert.deepEqual(b.log.sent,[]);
    assert.deepEqual(statuses(b),["lpChatStarted"]);
    assert.equal(b.$("#picked").textContent,"已选 1 / 1");
    noDecoys(b.log);
  }
});
test("Drawer icon exception never weakens validation on application or contact buttons",async()=>{
  const b=await board(cards(3),{jobs:{1:{only:"聊一聊"},2:{},3:{}},setup({list,detail,document,log}){
    list.addEventListener("click",ev=>{
      if(+ev.target.closest(".search-job-card").dataset.n>2)return;
      const nested=document.createElement("button");
      nested.className="ant-im-btn ant-im-btn-icon-only ant-im-teno-btn";
      nested.type="button";
      nested.innerHTML='<span role="img" aria-label="close"><svg data-icon="close"></svg></span>';
      nested.onclick=()=>log.decoy++;
      detail.querySelector("button").append(nested);
    });
  }});
  await b.choose(1);
  assert.deepEqual(b.all("#rows input").map(n=>n.dataset.job),[id(3)]);
  assert.match(b.status(),/入口不可用 2/);
  assert.equal(b.log.chatted,undefined);
  assert.deepEqual(b.log.sent,[]);
  noDecoys(b.log);
});
test("Only the previously verified paired drawer can close if the chat unmounts early",async()=>{
  for(const paired of [true,false]){
    const b=await board(cards(),{jobs:{1:chat({nestedIcon:true,privateGuard:true,hook({modal}){
      if(paired)setTimeout(()=>modal.remove(),45);
      else modal.remove();
    }}),2:{popup:true}}});
    await b.choose(2);await b.go();
    assert.deepEqual(b.log.closes||[],paired?["list1"]:[],b.status());
    assert.deepEqual(b.log.sent,paired?[2]:[]);
    assert.deepEqual(statuses(b),paired?["lpChatStarted","applied"]:["lpChatStarted"]);
    if(!paired)assert.match(b.status(),/只检测到「我的沟通」/);
    noDecoys(b.log);
  }
});
test("An empty IM shell and Ant's hidden drawer are not mistaken for open conversations",async()=>{
  const b=await board(cards(),{jobs:{1:chat({nestedIcon:true,privateGuard:true,hook({drawerX,modal,drawer,log}){
    drawerX.onclick=()=>{
      (log.closes||=[]).push("list1");
      modal.replaceChildren();
      drawer.querySelector(".ant-im-drawer-content-wrapper").classList.add("ant-im-drawer-content-wrapper-hidden");
    };
  }}),2:{popup:true}}});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.closes,["list1"],b.status());
  assert.deepEqual(b.log.sent,[2]);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  noDecoys(b.log);
});
test("When the drawer stays after one click, report that specific hold and never click it twice",async()=>{
  const b=await board(cards(),{jobs:{1:chat({nestedIcon:true,privateGuard:true,hook({drawerX,modal,log}){
    drawerX.onclick=()=>{(log.closes||=[]).push("list1");modal.remove();};
  }}),2:{}}});
  await b.choose(2);await b.go();
  assert.deepEqual(b.log.closes,["list1"],b.status());
  assert.deepEqual(b.log.sent,[]);
  assert.deepEqual(statuses(b),["lpChatStarted"]);
  assert.match(b.status(),/聊天窗已收起，「我的沟通」列表仍在/);
  noDecoys(b.log);
});

function backgroundPage({document,ctx,event}) {
  Object.defineProperty(document,"visibilityState",{value:"visible",writable:true});
  const timer=ctx.setTimeout;
  ctx.setTimeout=(fn,ms)=>timer(fn,document.visibilityState==="hidden"?Math.max(1000,ms):ms);
  return state=>{
    document.visibilityState=state;
    event(document,"visibilitychange");
  };
}

test("Liepin in a hidden tab: slow IM mount and throttled timers still finish both approved jobs",async()=>{
  let visibility;
  const b=await board(cards(),{setup(input){visibility=backgroundPage(input);},jobs:{
    1:chat({sameButton:true,openDelay:445,delay:36,nestedIcon:true,privateGuard:true}),
    2:{popup:true}
  }});
  await b.choose(2);await b.review();
  b.click("confirm");
  await wait(()=>b.log.chatted?.length===1);
  visibility("hidden");
  await b.finish(8000);
  visibility("visible");
  const diag=b.ext.local.state.lpLastRun;
  assert.equal(diag.background,true);
  assert.equal(diag.reason,"done");
  assert.equal(diag.workerTimed,true);
  assert.match(b.$("#lastRun").textContent,/已完成.*后台计时/);
  assert.deepEqual(Object.keys(diag).sort(),["at","background","maxDelay","reason","startedAt","workerTimed"]);
  assert.deepEqual(b.log.chatted,[1],b.status());
  assert.deepEqual(b.log.closes,["list1"],b.status());
  assert.deepEqual(b.log.sent,[2],b.status());
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  noDecoys(b.log);
});

test("Minimized Chrome: a delayed drawer removal can outlast 2.6 s, with only one close and no repeat",async()=>{
  let visibility;
  const b=await board(cards(),{setup(input){visibility=backgroundPage(input);},jobs:{
    1:chat({delay:465,nestedIcon:true,privateGuard:true}),2:{}
  }});
  await b.choose(2);await b.review();
  b.click("confirm");
  await wait(()=>b.log.closes?.length===1);
  visibility("hidden");
  await b.finish(7000);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.closes,["list1"],b.status());
  assert.deepEqual(b.log.sent,[2],b.status());
  assert.deepEqual(statuses(b),["lpChatStarted","applied"]);
  assert.equal(b.ext.local.state.lpLastRun.reason,"done");
  noDecoys(b.log);
});

test("Hidden tab with a stuck chat still stops, preserves the roster and never retries",async()=>{
  let visibility;
  const b=await board(cards(),{setup(input){visibility=backgroundPage(input);},jobs:{
    1:chat({sticky:true,nestedIcon:true,privateGuard:true}),2:{}
  }});
  await b.choose(2);await b.review();
  b.click("confirm");
  await wait(()=>b.log.chatted?.length===1);
  visibility("hidden");
  await b.finish(7000);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.closes,["list1"]);
  assert.deepEqual(b.log.sent,[]);
  assert.deepEqual(statuses(b),["lpChatStarted"]);
  assert.equal(b.ext.local.state.lpLastRun.reason,"dialog",b.status());
  assert.equal(b.$("#picked").textContent,"已选 1 / 1");
  noDecoys(b.log);
});

test("A real freeze after click stops the batch, keeps the pending record, and resume does not send or close",async()=>{
  let visibility;
  const b=await board(cards(),{setup(input){visibility=backgroundPage(input);},jobs:{
    1:chat({nestedIcon:true,privateGuard:true}),2:{}
  }});
  await b.choose(2);await b.review();
  b.click("confirm");
  await wait(()=>b.log.chatted?.length===1);
  visibility("hidden");
  b.event(b.document,"freeze");
  b.event(b.document,"resume");
  visibility("visible");
  await b.finish();
  assert.equal(b.ext.local.state.lpLastRun.reason,"frozen");
  assert.match(b.status(),/冻结/);
  assert.equal(b.log.closes,undefined);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.sent,[]);
  assert.deepEqual(statuses(b),["lpChatUncertain"]);
  assert.equal(b.ext.session.state.batch,undefined);
  noDecoys(b.log);
});

test("Returning to the tab and taking over chat prevents a later background close or next application",async()=>{
  let visibility;
  const b=await board(cards(),{setup(input){visibility=backgroundPage(input);},jobs:{
    1:chat({nestedIcon:true,privateGuard:true}),2:{}
  }});
  await b.choose(2);await b.review();
  b.click("confirm");
  await wait(()=>b.log.chatted?.length===1);
  visibility("hidden");visibility("visible");
  b.event(b.document.querySelector(".im-ui-chat-input"),"pointerdown");
  await b.finish();
  const diag=b.ext.local.state.lpLastRun;
  assert.equal(diag.background,true);
  assert.equal(diag.reason,"manual");
  assert.equal(b.log.closes,undefined);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.sent,[]);
  noDecoys(b.log);
});

test("Worker handoff: a hidden Liepin list finishes two jobs with the page clock completely stalled",async()=>{
  const b=await board(cards(),{jobs:{1:chat({nestedIcon:true,privateGuard:true,delay:50}),2:{popup:true}}});
  await b.choose(2);await b.review();
  const visibility=suspendTimers(b);
  b.click("confirm");
  await wait(()=>b.log.chatted?.length===1 && visibility.calls()>=1);
  visibility.hide();
  const pageCalls=visibility.calls();
  await b.finish(3900);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"],b.status());
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.closes,["list1"]);
  assert.deepEqual(b.log.sent,[2]);
  assert.equal(visibility.calls(),pageCalls);
  assert.ok(b.log.ops.includes("waitStep"));
  assert.equal(b.ext.local.state.lpLastRun.workerTimed,true);
  assert.match(b.$("#lastRun").textContent,/后台计时/);
  assert.equal(b.ext.session.state.batch,undefined);
  noDecoys(b.log);
});

test("Worker handoff: repeated switches, delayed reply and handover to the user cannot click again",async()=>{
  let wake,delayed=false;
  const hold=new Promise(resolve=>{wake=resolve;});
  const b=await board(cards(),{jobs:{1:chat({privateGuard:true}),2:{popup:true}},
    async rpc({msg}){
      if(msg.op==="waitStep" && !delayed){delayed=true;await hold;}
    }
  });
  await b.choose(2);await b.review();
  const visibility=suspendTimers(b);
  b.click("confirm");
  await wait(()=>b.log.chatted?.length===1);
  visibility.hide();
  for(let i=0;i<6;i++){visibility.show();visibility.hide();}
  await wait(()=>delayed);
  assert.equal(b.log.ops.filter(op=>op==="waitStep").length,1);
  await pause(110);
  visibility.show();
  b.click("stop");
  wake();
  await b.finish();
  assert.match(b.status(),/已手动停止/);
  assert.ok(b.ext.local.state.lpLastRun.maxDelay>=650);
  assert.match(b.$("#lastRun").textContent,/计时延迟/);
  assert.deepEqual(statuses(b),["lpChatUncertain"]);
  assert.deepEqual(b.log.chatted,[1]);
  assert.deepEqual(b.log.sent,[]);
  assert.equal(b.log.closes,undefined);
  noDecoys(b.log);
});

test("Worker handoff: hidden list and separate Liepin detail can progress without ever activating the detail tab",async()=>{
  const br=browser({1:chat({privateGuard:true}),2:{popup:true}});
  const b=await board(classic(1)+classic(2),{},br.ext);
  await b.choose(2);await b.review();
  const visibility=suspendTimers(b);
  b.click("confirm");visibility.hide();
  await b.finish(6500);
  assert.deepEqual(statuses(b),["lpChatStarted","applied"],b.status());
  assert.equal(visibility.calls(),0);
  assert.deepEqual(br.log.chatted,[1]);
  assert.deepEqual(br.log.closes,["list1"]);
  assert.deepEqual(br.log.sent,[2]);
  assert.equal(br.tab(),null);
  noDecoys(br.log);
});
