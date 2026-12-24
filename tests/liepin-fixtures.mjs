// Synthetic cards only. No browser, external request, login or résumé.
import {parseHTML} from "linkedom";
import vm from "node:vm";
import {extension,mount,manifest,shared,source} from "./harness.mjs";
import assert from "node:assert/strict";
export const url="https://www.liepin.com/zhaopin/?key=量化&city=020&dq=020";
export const number=n=>String(82000000+n);
export const id=(n,kind=2)=>"lp:"+kind+":"+number(n);
export const title=n=>"股票多因子量化研究员 "+n;
export const company=n=>"示例研究机构"+n;
export const job=n=>({id:id(n),title:title(n),company:company(n),area:"上海-浦东新区",salary:"35-50k·15薪",tags:"硕士"});
export const href=(n,kind=2)=>"https://www.liepin.com/"+(kind===1?"a/":"job/19")+number(n)+".shtml";
const scm=(n,kind)=>'data-tlg-scm="cid='+kind+'_'+number(n)+'&amp;ctype=job&amp;traceId=ignored"';
export function split(n,opt={}) {
  const j={...job(n),...opt};
  return '<div class="job-list-item"><div data-n="'+n+'" class="job-card-pc-container search-job-card" '+scm(n,j.kind||2)+' '+(j.attrs||"")+'>'+
    '<div><div><span title="'+j.title+'">'+j.title+'</span>'+(j.kind===7?'<span>校招网申</span>':'')+'</div><span>'+j.salary+'</span></div>'+
    '<div><span>'+j.tags+'</span></div><div><span data-nick="job-detail-company-info"><span></span><span title="'+j.company+'">'+j.company+'</span></span>'+
    '<span>'+j.area+'</span></div></div></div>';
}
export function classic(n,opt={}) {
  const j={...job(n),...opt},kind=j.kind||2;
  return '<div><div class="jobCardPcContainer" '+scm(n,kind)+'><div><div class="jobDetailBox">'+
    '<a data-nick="job-detail-job-info" target="_blank" href="'+(j.href||href(n,kind))+'?tracking=never-store"><div><div class="jobTitleBox">'+
    '<div class="ellipsis-1" title="招聘'+j.title+'">'+j.title+'</div><div><span>【</span><span class="ellipsis-1">'+j.area+'</span><span>】</span></div></div>'+
    '<span>'+j.salary+'</span></div><div><span>'+j.tags+'</span></div></a><div data-nick="job-detail-company-info"><div class="jobCompanyInfoBox">'+
    '<span class="companyName ellipsis-1">'+j.company+'</span></div></div></div></div>'+
    '<div class="jobCardRightBox"><div class="chatBtnBox"><button type="button">聊一聊</button></div></div>'+(j.extra||"")+'</div></div>';
}
function controls(opt) {
  if(opt.only) return '<button type="button" '+(opt.chatAttrs||"")+'>'+opt.only+'</button>'+(opt.extra||"");
  return '<button class="submit" type="button" '+(opt.attrs||"")+'>'+(opt.label||"投简历")+'</button><button type="button">聊一聊</button>'+(opt.extra||"");
}
export function bind(doc,container,n,opt,log) {
  for(const b of container.querySelectorAll("button,a")){
    b.onclick=()=>{
      if(b.textContent==="聊一聊" && opt.chat) {
        (log.chatted||=[]).push(n);
        if(typeof opt.chat==="function")opt.chat({doc,container,b,log,n});
        else b.textContent="继续聊";
        return;
      }
      if(!b.matches(".submit") || !["投简历","立即投递","投递简历"].includes(b.textContent)) {
        log.decoy++;return;
      }
      log.sent.push(n);
      if(opt.onSend) {opt.onSend({doc,container,b,log,n});return;}
      if(opt.noReceipt) return;
      if(opt.popup) {
        const dialog=doc.createElement("div");
        dialog.className="batch-apply-pop-wrap";
        dialog.setAttribute("data-testid","application-success-dialog");
        dialog.innerHTML='<div role="dialog" '+(opt.popupAttr||"")+'><h2 id="application-success-title">投递成功</h2>'+
          '<div class="batch-apply-pop-job-list"><button>投简历</button></div>'+
          '<button type="button" data-testid="batch-apply-btn">一键发简历(10)</button>'+
          (opt.noStay?"":'<button type="button" data-testid="continue-browse-btn">继续浏览</button>')+'</div>';
        dialog.querySelectorAll("button").forEach(x=>x.onclick=()=>{
          if(x.dataset.testid!=="continue-browse-btn") {log.decoy++;return;}
          log.stays++;dialog.remove();
        });
        doc.body.append(dialog);
      } else {
        b.textContent="已投递";b.disabled=true;
      }
    };
  }
}
export async function board(cards,opts={},ext=extension()){
  const seen=[];
  const board=await mount(cards,{...opts,url:opts.url||url,siteIndex:1,setup(input){
    const {document:doc,detail,list,log}=input;
    if(list.querySelector(".search-job-card"))list.id="lp-search-job-list";
    detail.className="search-job-detail-card";
    detail.id="search-job-detail";
    function fill(n,opt=opts.jobs?.[n] || {}){
      seen.push(n);
      detail.dataset.jobId=number(opt.wrong?997:n);
      detail.dataset.jobKind=String(opt.kind||2);
      detail.dataset.status=opt.loading?"loading":"ready";
      detail.innerHTML=opt.expired?'<p data-testid="detail-expired">该职位已暂停招聘</p>':
        '<div data-testid="detail-ready"><div><div><div><div><h2>'+(opt.title||title(n))+'</h2></div></div>'+
        '<div>'+controls(opt)+'</div></div><div><div><span>'+(opt.place||"上海-浦东新区")+'</span><span>硕士</span></div></div></div>'+
        '<section class="job-description"><button type="button">投简历</button></section></div>';
      bind(doc,detail,n,opt,log);
    }
    list.addEventListener("click",ev=>{
      const target=ev.target.closest(".search-job-card");
      if(!target) {log.decoy++;return;}
      const n=+target.dataset.n;
      log.opened.push(n);
      if(opts.beforeOpen) opts.beforeOpen({...input,n,fill});
      if(!opts.freeze) fill(n);
    });
    if(opts.setup)opts.setup({...input,fill});
  }},ext);
  return {...board,seen};
}
export function detailHTML(n,opt={}) {
  const j=job(n);
  return '<section class="job-apply-container"><div class="job-apply-content"><div class="name-box"><span class="name">'+(opt.title||j.title)+'</span></div>'+
    '<div class="job-properties"><span>'+(opt.place||j.area)+'</span><span>经验不限</span></div></div>'+
    '<div class="job-apply-operate"><div class="apply-box">'+controls(opt)+'</div></div></section>'+
    '<div class="company-info-container"><div class="company-card"><div class="name">'+(opt.company||j.company)+'</div></div></div>'+
    '<section class="love-job-container"><button>投简历</button></section>'+(opt.after||"");
}
export function browser(jobs={},options={}) {
  let active,removed,tab,listener,page,lastId=700;
  const log={opened:[],updated:[],closed:[],decoy:0,sent:[],stays:0,ops:[]};
  function load(url) {
    const n=Number(url.match(/(\d{8})\.shtml/)[1])-82000000, opt=jobs[n]||{};
    const docHTML=opt.html || detailHTML(n,opt);
    const {window,document}=parseHTML("<!doctype html><html><body>"+docHTML+"</body></html>");
    Object.defineProperty(document,"visibilityState",{value:"hidden",writable:true});
    window.HTMLElement.prototype.getBoundingClientRect=()=>({width:130,height:34});
    bind(document,document.body,n,opt,log);
    const runtime={id:"test",onMessage:{addListener:f=>{listener=f;}}};
    const ctx=vm.createContext({...shared,document,location:{href:url},window:new window.EventTarget(),chrome:{runtime},
      getComputedStyle:n=>({display:n.style.display||"block",visibility:n.style.visibility||"visible",opacity:n.style.opacity||"1",pointerEvents:"auto"})});
    listener=null;
    for(const f of manifest.content_scripts[2].js)vm.runInContext(source(f),ctx,{filename:f});
    page={document,ctx};
  }
  function check(t){
    assert.ok(tab && tab.id===t,"operated on unrelated tab");
  }
  const tabs={
    onActivated:{addListener:fn=>{active=fn;}},onRemoved:{addListener:fn=>{removed=fn;}},
    async get(t){check(t);return {...tab};},
    async create(arg){
      assert.equal(arg.active,false);assert.equal(arg.windowId,4);
      assert.ok(!tab,"only one background tab at a time");
      tab={id:lastId++,windowId:4,active:false,status:"complete"};
      log.opened.push(arg.url);
      load(arg.url);
      return {...tab};
    },
    async update(t,arg){
      check(t);
      assert.equal(arg.active,false);
      log.updated.push(arg.url);load(arg.url);
      return {...tab};
    },
    async remove(t){
      check(t);assert.equal(tab.active,false);log.closed.push(t);removed(t);tab=null;listener=null;
    },
    async sendMessage(t,m,opts){
      check(t);
      assert.equal(opts.frameId,0);
      log.ops.push(m.op);
      if(options.filter && options.filter(m,tab,page)) throw Error("no listener");
      let response;
      listener?.(structuredClone(m),{id:"test"},r=>{response=structuredClone(r);});
      return response;
    }
  };
  return {ext:extension(tabs),log,tabs,tab:()=>tab,page:()=>page,
    take(){tab.active=true;active({tabId:tab.id});},release(){tab.active=false;},
    direct(m,sender={id:"test"}){let result;listener?.(m,sender,r=>{result=r;});return result;}};
}
