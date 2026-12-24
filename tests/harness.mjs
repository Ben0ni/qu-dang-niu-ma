import vm from "node:vm";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseHTML} from "linkedom";
import {randomUUID} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";
import assert from "node:assert/strict";
const base=process.env.BBC_FOLDER ? resolve(process.env.BBC_FOLDER) : fileURLToPath(new URL("../extension/",import.meta.url));
export const source=name=>readFileSync(resolve(base,name),"utf8");
export const manifest=JSON.parse(source("manifest.json"));
const start=Date.now(),factor=8;
class FastDate extends Date {
  static now(){return start+(Date.now()-start)*factor;}
}
export const shared={Date: FastDate,URL,crypto:{randomUUID},structuredClone,console};
const url="https://www.zhipin.com/web/geek/job?query=demo&city=101020100";
function store(){
  const state={};
  return {state, async get(keys){
    if(!Array.isArray(keys)) keys=[keys];
    return structuredClone(Object.fromEntries(keys.filter(k=>k in state).map(k=>[k,state[k]])));
  },async set(vals){Object.assign(state,structuredClone(vals));},async remove(k){delete state[k]}};
}
export function extension(tabs){
  const local=store(),session=store();
  let handle;
  const chrome={tabs,runtime:{id:"test",onMessage:{addListener:f=>handle=f}},storage:{local,session},
    action:{onClicked:{addListener:()=>{}}}};
  // Use a separate clock source for the extension service worker. A test
  // can block page timers completely without blocking extension messages.
  const ctx=vm.createContext({...shared,chrome,setTimeout:(fn,ms)=>setTimeout(fn,Math.max(1,ms/factor)),
    importScripts:name=>vm.runInContext(source(name),ctx)});
  vm.runInContext(source(manifest.background.service_worker),ctx,{filename:"worker.js"});
  return {local,session,R:ctx.BBCRules,send(msg,sender){
    return new Promise((res,rej)=>{
      if(!handle(structuredClone(msg),sender,r=>res(structuredClone(r)))) rej(Error("Unexpected message"));
    });
  }};
}
export async function wait(check,ms=3800,note=()=>null) {
  const until=Date.now()+ms;
  do {
    if(check()) return;
    await sleep(6);
  } while(Date.now()<until);
  throw Error("Timed out "+JSON.stringify(note()));
}
export const role=n=>"example"+String(n).padStart(8,"0");
export const title=n=>"股票多因子量化研究员 "+n;
export const company=n=>"测试机构"+n;
export const card=(n,opt={})=>'<li class="job-card-box'+(opt.active?' active':'')+'" data-index="'+n+'"><div class="job-info"><div class="job-title clearfix">'+
  '<a href="/job_detail/'+role(n)+'.html?from=test" class="job-name" target="_blank">'+(opt.title || title(n))+'</a><span class="job-salary">35-50K</span></div>'+
  '<ul class="tag-list"><li>硕士</li></ul></div><div class="job-card-footer"><a class="boss-info" href="/gongsi/testco'+n+'.html"><span class="boss-name">'+company(n)+'</span></a>'+
  '<span class="company-location">'+(opt.place || "上海·浦东新区")+'</span></div>'+(opt.extra || "")+'</li>';
let tabNo=2;
export async function mount(html,opts={},ext=extension()){
  const {document,window}=parseHTML('<!DOCTYPE html><html><body><a href="/web/geek/chat" id="other">继续沟通</a><button id="decoy">立即沟通</button><main><ul class="job-list-box">'+html+'</ul><div class="job-detail-box"></div></main></body></html>');
  const list=document.querySelector(".job-list-box"),detail=document.querySelector(".job-detail-box");
  const proto=window.HTMLElement.prototype;
  proto.getBoundingClientRect=function(){return {width:140,height:60};};
  proto.scrollIntoView=function(){};
  const css=el=>({display:el.style.display || "block",visibility:el.style.visibility || "visible",
    opacity:el.style.opacity || "1",pointerEvents:el.style.pointerEvents || "auto",overflowY:el===list?"auto":"visible"});
  for(const box of [list,document.documentElement]) for(const [k,v] of Object.entries({scrollTop:0,scrollHeight:950,clientHeight:800})){
    Object.defineProperty(box,k,{value:v,writable:true,configurable:true});
  }
  const location={href:opts.url || url};
  let root;
  const create=document.createElement.bind(document);
  document.createElement=(...args)=>{
    const el=create(...args);
    if(args[0]==="div") {
      const attach=el.attachShadow.bind(el);
      el.attachShadow=o=>{root=attach(o);return root;};
    }
    return el;
  };
  const log={ops:[],opened:[],sent:[],continued:[],files:[],stays:0,decoy:0,nav:0,scroll:0};
  function event(node,type,trusted=true) {
    assert.ok(node,"Missing "+type+" target");
    const e=new window.Event(type,{bubbles:true,cancelable:true});
    if(trusted)Object.defineProperty(e,"isTrusted",{value:true});
    node.dispatchEvent(e);
    return e;
  }
  document.querySelector("#decoy").onclick=()=>log.decoy++;
  document.querySelector("#other").onclick=()=>log.decoy++;
  list.addEventListener("scroll",()=>log.scroll++);
  function fill(n,options={}){
    const li=list.querySelector('[data-index="'+n+'"]');
    for (const el of list.children)el.classList.toggle("active",el===li);
    detail.setAttribute("data-job-id",options.wrong?role(777):role(n));
    const label=options.label || "立即沟通";
    detail.innerHTML='<div class="job-detail-header"><div class="job-detail-info"><h1 class="job-name">'+(options.title||title(n))+'</h1><ul class="job-conditions"><li><i></i>上海</li><li>经验不限</li></ul></div>'+
      '<div class="job-detail-op"><a class="op-btn-chat" href="/web/geek/chat" '+(options.attrs||"")+'><span>'+label+'</span></a></div></div><div class="job-detail-body"><span>继续沟通</span><button>立即沟通</button></div>';
    detail.querySelector(".job-detail-body button").onclick=()=>log.decoy++;
    const btn=detail.querySelector(".op-btn-chat");
    btn.onclick=e=>{
      // A link default action runs after the click handlers.
      queueMicrotask(()=>{if(!e.defaultPrevented) log.nav++;});
      if(btn.textContent!=="立即沟通" || btn.getAttribute("aria-label")==="继续沟通") {log.continued.push(n); return;}
      log.sent.push(n);
      if(opts.noReceipt)return;
      if(opts.popup){opts.popup({btn,document,detail,log,n,location,list,create});return;}
      if(opts.afterClick)opts.afterClick({btn,document,detail,log,n});
      if(!opts.dialog){btn.textContent="继续沟通";return;}
      const dialog=create("section");
      dialog.className="dialog-wrap";
      if(opts.bound)dialog.setAttribute("data-job-id",role(n));
      dialog.innerHTML='<span>已向BOSS发送消息</span><button class="gochat">继续沟通</button>'+
        (opts.noStay?'':'<button class="stay">留在此页</button>')+
        (opts.file?'<button class="file">发送附件简历</button>':'');
      dialog.querySelector(".gochat").onclick=()=>{log.continued.push(n);log.nav++};
      if(!opts.noStay)dialog.querySelector(".stay").onclick=()=>{log.stays++;dialog.remove();};
      if(opts.file)dialog.querySelector(".file").onclick=()=>{log.files.push(n);dialog.append("附件简历已发送");};
      document.body.append(dialog);
    };
    return btn;
  }
  list.addEventListener("click",e=>{
    const link=e.target.closest("a.job-name"); if(!link)return;
    if(!e.defaultPrevented)log.nav++;
    const n=Number(link.closest("li").dataset.index);
    log.opened.push(n);
    if(opts.beforeFill)opts.beforeFill({n,document,location,log,list,detail});
    if(!opts.freeze) fill(n,opts.jobs?.[n] || {});
  });
  const tabId=tabNo++;
  const runtime={id:"test",onMessage:{addListener:()=>{}},
    sendMessage:async msg=>{
      log.ops.push(msg.op);
      const reply=await ext.send(msg,{url:location.href,id:"test",frameId:0,tab:{id:tabId,windowId:4},documentId:"doc"+tabId});
      if(opts.rpc)await opts.rpc({msg,reply,document,detail,location,log,event});
      return reply;
    }};
  const win=new window.EventTarget();
  let checkURL;
  const ctx=vm.createContext({...shared,chrome:{runtime},document,window:win,location,Event:window.Event,
    setTimeout:(f,t)=>setTimeout(f,Math.max(1,t/factor)),clearTimeout,getComputedStyle:css,
    setInterval:fn=>{checkURL=fn; return 1;},clearInterval:()=>{}});
  if(opts.setup) opts.setup({ctx,list,detail,location,log,document,event});
  for (const file of manifest.content_scripts[opts.siteIndex || 0].js) vm.runInContext(source(file),ctx,{filename:file});
  assert.ok(root);
  const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const button=k=>$('#actions [data-action="'+k+'"]');
  const status=()=>$("#status").textContent;
  const diag=()=>[status(),log];
  const click=(k,trusted=true)=>{
    const btn=button(k);
    assert.ok(btn && !btn.hidden && !btn.disabled,"inactive "+k+" "+JSON.stringify(diag()));
    event(btn,"click",trusted);
  };
  const check=(node,v=true)=>{node.checked=v;event(node,"change");};
  const field=(name,value)=>{
    const el=$('[name="'+name+'"]');
    if(typeof value==="boolean")el.checked=value;else el.value=String(value);
    event(el,"change");
  };
  const finish=async(ms=4000)=>wait(()=>button("stop").hidden && !status().includes("正在读取本机"),ms,diag);
  const scan=async n=>{
    if(n)field("count",n);
    const old=log.ops.length;
    click("scan");
    await wait(()=>log.ops.length>old && !$("#list").hidden && button("stop").hidden,opts.scanTimeout || 6000,diag);
  };
  const choose=async n=>{await scan(n);check($("#all"));};
  const probe=async()=>{
    const old=log.ops.length;
    click("probe");
    await wait(()=>log.ops.length>=old+2 && button("stop").hidden && status().includes("仅检查首项"),5000,diag);
  };
  const review=async(k="selected")=>{click(k);await wait(()=>!$("#confirm").hidden,2600,diag);};
  const go=async(k="selected",ms=4000)=>{await review(k);click("confirm");await finish(ms);};
  await wait(()=>!button("scan").disabled,1800,diag);
  return {document,window,win,location,root,ctx,ext,log,fill,list,detail,event,button,check,click,field,finish,scan,choose,probe,go,review,status,diag,$,all,checkURL};
}

// The next page timer is deliberately stranded when the user changes
// tabs. Even timers queued *before* hiding will never resolve on their own.
export function suspendTimers(b) {
  const {ctx,document}=b;
  Object.defineProperty(document,"visibilityState",{value:"visible",writable:true,configurable:true});
  const schedule=ctx.setTimeout;
  let stalled=0,calls=0;
  ctx.setTimeout=(fn,ms)=>{
    calls++;
    return schedule(()=>{
      if(document.visibilityState==="hidden"){stalled++;return;}
      fn();
    },ms);
  };
  function show(state) {
    document.visibilityState=state;
    b.event(document,"visibilitychange");
  }
  return {hide:()=>show("hidden"),show:()=>show("visible"),calls:()=>calls,stalled:()=>stalled};
}
