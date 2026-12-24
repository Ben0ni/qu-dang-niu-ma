"use strict";
importScripts("rules.js");
importScripts("activity.js");
importScripts("liepin-bridge.js");

// BOSS keeps its original keys and job IDs. Both platforms share one short
// execution lease so confirmation and browser UI cannot race across tabs.
const R = globalThis.BBCRules;
const local = chrome.storage.local, session = chrome.storage.session;
const expire = () => Date.now()+60000;
const used = records => records.filter(x=>x.date===R.dateKey()).length;
const guard = (ok,reason) => { if (!ok) throw new Error(reason); };
const current = (a,b) => R.same(a,b) && R.norm(a.tags)===R.norm(b.tags) &&
  (!R.validId(a.id,"liepin") || R.norm(a.salary)===R.norm(b.salary));

function card(raw,site) {
  guard(raw && R.validId(raw.id,site),"职位编号无效。");
  const out={id:raw.id};
  if(site==="liepin" && raw.action!==undefined) {
    guard(["apply","chat"].includes(raw.action),"未知猎聘操作。");
    out.action=raw.action;
  }
  for (const k of ["title","company","area","salary","tags"]) {
    const v=R.clean(raw[k]);
    guard(v.length<=300 && !/https?:\/\//i.test(v),"职位信息不完整。");
    out[k]=v;
  }
  guard(out.title && out.company && out.area,"缺少职位、公司或工作地。");
  return out;
}
// Keep just the most recent confirmed batch per platform. The worker
// supplies timestamps and stores only flags, a duration and an enum.
async function diagnostic(key,previous,activity,op) {
  if(!activity) return previous;
  const now=Date.now(),start=op==="begin";
  const code=activity.reason;
  const reason=typeof code==="string" && Object.hasOwn(BBCActivity.labels,code) ? code : "stopped";
  const maxDelay=Number.isFinite(activity.maxDelay)?Math.min(86400000,Math.max(0,Math.round(activity.maxDelay))):0;
  const value={
    startedAt:start?now:previous?.startedAt ?? now, at:now,
    background:activity.background===true || (!start && previous?.background===true),
    workerTimed:activity.workerTimed===true || (!start && previous?.workerTimed===true),
    maxDelay,reason:start?"open":reason
  };
  try {await local.set({[key]:value});} catch { /* Diagnostics must not prevent ending a batch. */ }
  return value;
}
function snapshot(settings, records, lastRun) {
  return {settings, lastRun, today:used(records), seen:records.map(r=>r.id),
    history:records.slice(-40).reverse().map(({title,company,area,status,at})=>({title,company,area,status,at}))};
}
function grant(job) {
  return {id:job.id,until:Date.now()+3000};
}
function initialLP(boss) {
  const cfg={...R.defaults,attachment:false};
  for (const k of ["city","keywords","blockedJobKeywords","blockedCompanyKeywords","minMonthlySalaryK","minDailySalary"])
    if(boss?.[k]!==undefined) cfg[k]=boss[k];
  return R.lpConfig(cfg);
}

function requester(sender) {
  const lp=!!R.lpList(sender.url);
  guard(sender.id===chrome.runtime.id && Number.isInteger(sender.tab?.id) &&
    sender.frameId===0 && (lp || R.listKey(sender.url)),"只支持猎聘或 BOSS 职位列表顶层页面。");
  return {lp,site:lp?"liepin":"boss",owner:String(sender.tab.id)+":"+String(sender.documentId || "")};
}
function checkOwner(batch,owner,site,token) {
  guard(batch && batch.owner===owner && batch.site===site && batch.token===token,"批次已结束，未继续操作。");
}

// One bounded wake-up for the requesting document. Never enqueue a click,
// renew the lease or hold the storage queue while waiting. A stopped or
// superseded run cannot use a late response to advance a new batch.
async function waitStep(msg,sender) {
  const {lp,owner,site}=requester(sender);
  guard(Number.isInteger(msg.ms) && msg.ms>=0 && msg.ms<=1000,"后台等待时间无效。");
  // BOSS preview runs are local and do not hold a submission lease.
  const preview=!lp && !msg.token && ["scan","probe"].includes(msg.mode);
  guard(preview || (typeof msg.token==="string" && msg.token),"缺少当前批次。");
  await new Promise(resolve=>setTimeout(resolve,msg.ms));
  if(!preview) {
    const {batch}=await session.get("batch");
    checkOwner(batch,owner,site,msg.token);
    guard(batch.expires>Date.now(),"页面已暂停过久，本批已停止。");
  }
  return {ready:true};
}

async function exchange(msg,sender) {
  const {lp,owner,site}=requester(sender);
  const pref=lp?"lpSettings":"settings", log=lp?"lpRecords":"records";
  const runKey=lp?"lpLastRun":"lastRun";
  const data=await local.get(lp?[pref,log,"settings",runKey]:[pref,log,runKey]);
  const settings=lp?(data[pref]?R.lpConfig(data[pref]):initialLP(data.settings)):(data[pref]??R.defaults), records=data[log] || [];
  const config=raw=>lp ? R.lpConfig(raw) : R.config(raw);
  if (msg.op==="read") return snapshot(settings,records,data[runKey]);
  if (msg.op==="save") {
    const next=config(msg.settings);
    await local.set({[pref]:next});
    return snapshot(next,records,data[runKey]);
  }
  let {batch}=await session.get("batch");
  if (msg.op==="begin") {
    guard(!batch || batch.expires<=Date.now(),"另一个职位标签页正在处理，请先停止原任务。");
    const cfg=config(msg.settings);
    const preview=lp && ["scan","probe"].includes(msg.mode);
    const room=preview?cfg.count:cfg.daily-used(records);
    guard(room>0,"已达到今日上限。");
    guard(preview || msg.mode==="auto" || msg.mode==="selected","未确认任务类型。");
    const selected=["selected","probe"].includes(msg.mode) ? msg.jobs.map(j=>card(j,site)) : null;
    if (selected) {
      guard(selected.length>0 && selected.length<=Math.min(room,cfg.count) &&
        new Set(selected.map(x=>x.id)).size===selected.length,"请检查勾选数量或今日剩余名额。");
      guard(selected.every(j=>!R.evaluateJob(j,cfg)),"筛选条件已改变，请重新查看名单。");
    }
    // Chat must be attached to specific, user-reviewed jobs, never an
    // open-ended run, a scan, a preview or a legacy apply-only request.
    const allowChat=lp && !preview && cfg.chatFallback && msg.allowChat===true && msg.mode==="selected";
    if(lp && selected && !preview) guard(allowChat || !selected.some(j=>j.action==="chat"),"本批未确认发起沟通。");
    batch={owner,site,preview,allowChat,token:crypto.randomUUID(),cfg,selected,day:R.dateKey(),expires:expire(),
      remaining:Math.min(room,selected?.length ?? cfg.count),pending:null};
    await session.set({batch});
    if(!preview) await diagnostic(runKey,null,msg.activity,"begin");
    return {token:batch.token,limit:batch.remaining,seen:records.map(r=>r.id)};
  }

  checkOwner(batch,owner,site,msg.token);
  if (msg.op==="end") {
    if(lp && !msg.keepDetail && !batch.pending) await LPBridge.close(batch);
    await session.remove("batch");
    const last=batch.preview?data[runKey]:await diagnostic(runKey,data[runKey],msg.activity,"end");
    return snapshot(settings,records,last);
  }
  // A visibility or lifecycle event must not keep the lease alive.
  if(msg.op==="activity"){
    guard(!batch.preview && batch.expires>Date.now(),"批次已结束。");
    await diagnostic(runKey,data[runKey],msg.activity,"activity");
    return {};
  }
  guard(batch.expires>Date.now(),"页面已暂停过久，本批已停止。");
  batch.expires=expire();
  if (msg.op==="touch") {
    await session.set({batch});
    return {};
  }
  const checkJob=()=>{
    const j=card(msg.job,site);
    guard(!batch.pending && batch.remaining>0 && batch.day===R.dateKey() &&
      (batch.preview || used(records)<batch.cfg.daily),"已达到本批或今日上限，或日期已变更。");
    guard(!R.evaluateJob(j,batch.cfg),"岗位不符合本批的城市或关键词。");
    guard(!batch.selected || batch.selected.some(entry=>current(entry,j)),"此职位不在确认的名单内。");
    return j;
  };
  if (lp && msg.op==="openDetail") {
    const j=checkJob();
    guard(!records.some(r=>r.id===j.id),"该职位已有处理记录。");
    batch.helper=await LPBridge.open(batch,j,sender.tab);
    await session.set({batch});
    return {};
  }
  if (lp && msg.op==="readDetail") {
    guard(!batch.pending && batch.helper?.job.id===msg.id,"未找到对应的猎聘详情。");
    return LPBridge.read(batch);
  }
  if (msg.op==="claim") {
    guard(!batch.preview,"查看名单或检查首项时不能投递。");
    const j=checkJob();
    if (records.some(r=>r.id===j.id)) return {duplicate:true};
    const detail=lp && msg.detail===true;
    const action=lp?(msg.action??"apply"):"boss";
    if(lp){
      guard(action==="apply" || (action==="chat" && batch.allowChat),"本批未确认发起沟通。");
      const picked=batch.selected?.find(entry=>current(entry,j));
      guard((!picked || (picked.action??"apply")===action) && (!j.action || j.action===action),"操作与确认的名单不符。");
    }
    if(detail) guard(current(batch.helper?.job,j),"所选岗位与后台详情不符。");
    const {id,title,company,area}=j;
    // Persist before giving a single-use, short-lived click grant.
    records.push({id,title,company,area,at:Date.now(),date:batch.day,status:action==="chat"?"lpChatUncertain":lp?"applyUncertain":"uncertain"});
    await local.set({[log]:records});
    const auth=grant(j);
    batch.pending={id,file:false,detail,action,until:auth.until};
    if(lp) auth.action=action;
    batch.remaining--;
    await session.set({batch});
    return auth;
  }
  const row=records.at(-1);
  guard(batch.pending && row && row.id===msg.id && row.id===batch.pending.id,"没有对应的待确认操作。");
  if(lp && batch.pending.detail && msg.op==="submitDetail") {
    guard(!batch.preview && !batch.pending.dispatched && batch.pending.until>Date.now(),"投递许可已失效。");
    batch.pending.dispatched=true;
    await session.set({batch});
    const reply=await LPBridge.submit(batch);
    if(reply.outcome==="notClicked") {
      batch.pending.refused=true;
      await session.set({batch});
    }
    return reply;
  }
  if(lp && batch.pending.detail && msg.op==="detailReceipt") {
    guard(batch.pending.dispatched && !batch.pending.refused,"未发送投递操作。");
    return LPBridge.receipt(batch);
  }
  if (msg.op==="cancelBeforeClick") {
    guard(row.status===(batch.pending.action==="chat"?"lpChatUncertain":lp?"applyUncertain":"uncertain") && !batch.pending.file &&
      (!batch.pending.dispatched || batch.pending.refused),"已发出的操作不能取消。");
    records.pop();
    batch.pending=null;
    batch.remaining++;
  } else if (msg.op==="file") {
    guard(!lp && batch.cfg.attachment && !batch.pending.file && row.status==="uncertain","当前批次未授权发送附件。");
    batch.pending.file=true;
    row.status="fileUncertain";
    await local.set({[log]:records});
    await session.set({batch});
    return grant(row);
  } else if (msg.op==="result") {
    const allowed=batch.pending.action==="chat"?["lpGreeted","lpChatStarted","lpChatUncertain"]:lp?["applied","applyUncertain"]:["greeted","requested","sent","uncertain","fileUncertain"];
    guard(allowed.includes(msg.status),"未知回执。");
    guard(!["requested","sent","fileUncertain"].includes(msg.status) || batch.pending.file,"未授权附件操作。");
    if(lp && batch.pending.detail && ["applied","lpChatStarted","lpGreeted"].includes(msg.status))
      guard(batch.pending.dispatched && !batch.pending.refused,"未发送后台投递。");
    row.status=msg.status;
    batch.pending=null;
    if (["uncertain","fileUncertain","applyUncertain","lpChatUncertain"].includes(msg.status)) batch.remaining=0;
  } else {
    throw Error("不支持的操作。");
  }
  await local.set({[log]:records});
  await session.set({batch});
  return {today:used(records)};
}

let queue=Promise.resolve();
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (msg?.scope!=="boss-batch-contact") return false;
  const wake=msg.op==="waitStep";
  const task=wake ? waitStep(msg,sender) : queue.then(()=>exchange(msg,sender));
  if(!wake) queue=task.then(()=>{},()=>{});
  task.then(data=>reply({ok:true,data}),err=>reply({ok:false,error:err.message || "无法保存记录，已停止。"}));
  return true;
});

chrome.action.onClicked.addListener(async tab=>{
  if (!Number.isInteger(tab.id)) return;
  const tabId=tab.id;
  let open=false;
  try {
    const response=await chrome.tabs.sendMessage(tabId,{scope:"bbc-panel",op:"show"},{frameId:0});
    open=!!response?.shown;
  } catch { /* No content script on this page. Keep the user's tab untouched. */ }
  await Promise.allSettled([
    chrome.action.setBadgeText({tabId,text:open?"":"!"}),
    chrome.action.setTitle({tabId,title:open?"去当牛马 · 职位面板已展开":"请切换到 BOSS 或猎聘职位搜索结果页。刚更新扩展时，手动刷新一次该页。"})
  ]);
});
