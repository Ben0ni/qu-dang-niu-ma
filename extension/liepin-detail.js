// Inert on ordinary user-opened details. Only the service worker can bind
// one of its own background pages, for one job and one possible attempt.
(() => {
  "use strict";
  const R=globalThis.BBCRules,D=globalThis.LPDOM;
  const id=R.lpId(location.href);
  if(!id || window.__niumaLiepinDetail) return;
  window.__niumaLiepinDetail=true;
  let nonce="",job=null,watch=null,stopped=false,attempted=false;
  const hidden=()=>document.visibilityState==="hidden";
  const stop=()=>{stopped=true;};
  document.addEventListener("visibilitychange",()=>{if(!hidden()) stop();});
  for(const name of ["pointerdown","keydown","beforeinput","input","compositionstart","paste","click"])
    document.addEventListener(name,e=>{if(e.isTrusted) stop();},true);
  window.addEventListener("pagehide",stop);

  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(m?.scope!=="niuma-liepin-detail" || sender.id!==chrome.runtime.id || sender.tab ||
        !m.nonce || m.job?.id!==id || stopped || !hidden() || R.lpId(location.href)!==id) return false;
    if(!nonce && m.op==="read") {nonce=m.nonce;job=m.job;}
    if(m.nonce!==nonce || !D.sameCard(job,m.job)) return false;
    const done=(outcome,extra={})=>reply({id,nonce,outcome,...extra});
    try {
      if(m.op==="check") done("bound");
      else if(m.op==="read"){
        D.clear(false);
        const target=D.inspectDetail(job);
        done(target.outcome,{action:target.action});
      } else if(m.op==="submit") {
        if(attempted || !Number.isFinite(m.until) || m.until<Date.now() || m.until>Date.now()+3000) {
          done("notClicked",{reason:"本次操作许可已失效。"});
          return false;
        }
        D.clear(true);
        const target=D.inspectDetail(job);
        const action=m.action??"apply";
        if(target.action!==action || !["apply","chat"].includes(action) || !target.button || !hidden())
          done("notClicked",{reason:"猎聘入口已变化，未点击。"});
        else {
          attempted=true;
          watch=D.click(target);
          done("clicked");
        }
      } else if(m.op==="receipt" && watch) {
        const result=D.receipt(watch,D.inspectDetail(job),job);
        done(result.outcome,result);
      } else done("unknown");
    } catch(error) {
      done(m.op==="submit" && !attempted ? "notClicked" : "blocked",{reason:error.message});
    }
    return false;
  });
})();
