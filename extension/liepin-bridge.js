// Only for a Liepin card whose official link points to a separate detail.
// No tab discovery. Never activate or reuse a tab supplied by the page.
(() => {
  "use strict";
  const R=globalThis.BBCRules;
  const changed="猎聘后台页已切换、关闭或由你接管，已停止。";
  const touched=new Set(),owned=new Set();
  chrome.tabs?.onActivated?.addListener(({tabId})=>{if(owned.has(tabId)) touched.add(tabId);});
  chrome.tabs?.onRemoved?.addListener(id=>{owned.delete(id);touched.delete(id);});
  async function hidden(h) {
    if(!h || !Number.isInteger(h.tab) || touched.has(h.tab)) throw Error(changed);
    let tab;
    try {tab=await chrome.tabs.get(h.tab);} catch {throw Error(changed);}
    if(!tab || tab.active!==false || tab.windowId!==h.win || tab.discarded || touched.has(h.tab)) throw Error(changed);
    return tab;
  }
  async function ask(h,op,until,action) {
    const tab=await hidden(h);
    if(tab.status==="loading" && op==="read") return {outcome:"loading"};
    let response;
    try {
      response=await chrome.tabs.sendMessage(h.tab,
        {scope:"niuma-liepin-detail",op,nonce:h.nonce,job:h.job,until,action},{frameId:0});
    } catch {
      if(op==="read") return {outcome:"loading"};
      throw Error(changed);
    }
    if(!response || response.nonce!==h.nonce || response.id!==h.job.id || touched.has(h.tab)) {
      if(op==="read" && !touched.has(h.tab)) return {outcome:"loading"};
      throw Error(changed);
    }
    return response;
  }
  async function check(h) {
    if((await ask(h,"check")).outcome!=="bound") throw Error(changed);
    await hidden(h);
  }
  async function open(batch,job,tab) {
    const url=R.lpHref(job.id);
    if(!url || !Number.isInteger(tab.windowId)) throw Error("没有可确认的猎聘站内职位链接。");
    const last=batch.helper;
    let helper;
    if(last) {
      await check(last);
      // Reuse only the exact, untouched document of the previous check.
      if(last.tab===tab.id || last.win!==tab.windowId) throw Error(changed);
      helper=await chrome.tabs.update(last.tab,{url,active:false});
    } else {
      helper=await chrome.tabs.create({windowId:tab.windowId,url,active:false});
      if(Number.isInteger(helper?.id)) owned.add(helper.id);
    }
    if(!helper || helper.active!==false || helper.id===tab.id || !Number.isInteger(helper.id) ||
        helper.windowId!==tab.windowId || (last && helper.id!==last.tab)) throw Error(changed);
    return {tab:helper.id,win:helper.windowId,nonce:crypto.randomUUID(),job};
  }
  async function close(batch) {
    const h=batch.helper;
    if(!h) return;
    try {
      await check(h);
      await chrome.tabs.remove(h.tab);
    } catch { /* Never close a changed, active or unrecognized tab. */ }
    finally {owned.delete(h.tab);touched.delete(h.tab);}
  }
  globalThis.LPBridge=Object.freeze({open,close,
    read:batch=>ask(batch.helper,"read"),
    submit:batch=>ask(batch.helper,"submit",batch.pending.until,batch.pending.action),
    receipt:batch=>ask(batch.helper,"receipt")});
})();
