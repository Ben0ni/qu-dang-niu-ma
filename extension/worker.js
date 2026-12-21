"use strict";
importScripts("rules.js");

// One shared queue for all BOSS tabs. Only a user-started content script can
// claim an attempt. This worker never opens a tab, navigates or sends a message to BOSS.
const R = globalThis.BBCRules;
const local = chrome.storage.local, session = chrome.storage.session;
const expire = () => Date.now()+60000;
const used = records => records.filter(x=>x.date===R.dateKey()).length;
const guard = (ok,reason) => { if (!ok) throw new Error(reason); };
const current = (a,b) => R.same(a,b) && R.norm(a.tags)===R.norm(b.tags);

function card(raw) {
  guard(raw && typeof raw.id==="string" && R.jobPattern.test(raw.id),"职位编号无效。");
  const out={id:raw.id};
  for (const k of ["title","company","area","salary","tags"]) {
    const v=R.clean(raw[k]);
    guard(v.length<=300 && !/https?:\/\//i.test(v),"职位信息不完整。");
    out[k]=v;
  }
  guard(out.title && out.company && out.area,"缺少职位、公司或工作地。");
  return out;
}
function snapshot(settings, records) {
  return {settings, today:used(records), seen:records.map(r=>r.id),
    history:records.slice(-40).reverse().map(({title,company,area,status,at})=>({title,company,area,status,at}))};
}
function grant(job) {
  // If the tab is frozen, a delayed response cannot trigger a late click.
  return {id:job.id,until:Date.now()+3000};
}

async function exchange(msg,sender) {
  guard(sender.id===chrome.runtime.id && Number.isInteger(sender.tab?.id) &&
    sender.frameId===0 && R.listKey(sender.url),"只支持 BOSS 职位列表顶层页面。");
  const owner=String(sender.tab.id)+":"+String(sender.documentId || "");
  const {settings=R.defaults,records=[]}=await local.get(["settings","records"]);
  if (msg.op==="read") return snapshot(settings,records);
  if (msg.op==="save") {
    const next=R.config(msg.settings);
    await local.set({settings:next});
    return snapshot(next,records);
  }
  let {batch}=await session.get("batch");
  if (msg.op==="begin") {
    guard(!batch || batch.expires<=Date.now(),"另一个 BOSS 标签页正在处理，请先停止原任务。");
    const cfg=R.config(msg.settings);
    const room=cfg.daily-used(records);
    guard(room>0,"已达到今日上限。");
    guard(msg.mode==="auto" || msg.mode==="selected","未确认任务类型。");
    const selected=msg.mode==="selected" ? msg.jobs.map(card) : null;
    if (selected) {
      guard(selected.length>0 && selected.length<=Math.min(room,cfg.count) &&
        new Set(selected.map(x=>x.id)).size===selected.length,"请检查勾选数量或今日剩余名额。");
      guard(selected.every(j=>!R.evaluateJob(j,cfg)),"筛选条件已改变，请重新查看名单。");
    }
    batch={owner,token:crypto.randomUUID(),cfg,selected,day:R.dateKey(),expires:expire(),
      remaining:Math.min(room,selected?.length ?? cfg.count),pending:null};
    await session.set({batch});
    return {token:batch.token,limit:batch.remaining,seen:records.map(r=>r.id)};
  }

  guard(batch && batch.owner===owner && batch.token===msg.token,"批次已结束，未继续操作。");
  if (msg.op==="end") {
    await session.remove("batch");
    return snapshot(settings,records);
  }
  guard(batch.expires>Date.now(),"页面已暂停过久，本批已停止。");
  batch.expires=expire();
  if (msg.op==="touch") {
    await session.set({batch});
    return {};
  }
  if (msg.op==="claim") {
    const j=card(msg.job);
    guard(!batch.pending && batch.remaining>0 && batch.day===R.dateKey() &&
      used(records)<batch.cfg.daily,"已达到本批或今日上限，或日期已变更。");
    guard(!R.evaluateJob(j,batch.cfg),"岗位不符合本批的城市或关键词。");
    guard(!batch.selected || batch.selected.some(entry=>current(entry,j)),"此职位不在确认的名单内。");
    if (records.some(r=>r.id===j.id)) return {duplicate:true};
    const {id,title,company,area}=j;
    // Persist before granting the click. A lost tab or browser restart must
    // never turn a missing receipt into a new application.
    records.push({id,title,company,area,at:Date.now(),date:batch.day,status:"uncertain"});
    await local.set({records});
    batch.pending={id,file:false};
    batch.remaining--;
    await session.set({batch});
    return grant(j);
  }
  const row=records.at(-1);
  guard(batch.pending && row && row.id===msg.id && row.id===batch.pending.id,"没有对应的待确认操作。");
  if (msg.op==="cancelBeforeClick") {
    guard(row.status==="uncertain" && !batch.pending.file,"已发出的操作不能取消。");
    records.pop();
    batch.pending=null;
    batch.remaining++;
  } else if (msg.op==="file") {
    guard(batch.cfg.attachment && !batch.pending.file && row.status==="uncertain","当前批次未授权发送附件。");
    batch.pending.file=true;
    row.status="fileUncertain";
    await local.set({records});
    await session.set({batch});
    return grant(row);
  } else if (msg.op==="result") {
    guard(["greeted","requested","sent","uncertain","fileUncertain"].includes(msg.status),"未知回执。");
    guard(!["requested","sent","fileUncertain"].includes(msg.status) || batch.pending.file,"未授权附件操作。");
    row.status=msg.status;
    batch.pending=null;
    if (["uncertain","fileUncertain"].includes(msg.status)) batch.remaining=0;
  } else {
    throw Error("不支持的操作。");
  }
  await local.set({records});
  await session.set({batch});
  return {today:used(records)};
}

let queue=Promise.resolve();
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if (msg?.scope!=="boss-batch-contact") return false;
  const task=queue.then(()=>exchange(msg,sender));
  queue=task.then(()=>{},()=>{});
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
    chrome.action.setTitle({tabId,title:open?"去当牛马 · 职位面板已展开":"请切换到 BOSS 搜索结果页。刚更新扩展时，手动刷新一次该页。"})
  ]);
});
