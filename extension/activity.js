// List-page timing and a minimal, per-platform diagnostic. No page text,
// job identifiers, URLs or chat content cross the diagnostic boundary.
(() => {
  "use strict";
  const labels=Object.freeze({
    open:"未记录结束", done:"已完成", exhausted:"列表已查完", manual:"手动停止或接管",
    frozen:"页面被冻结", left:"离开了列表页", expired:"页面暂停过久", disconnected:"扩展连接中断",
    safety:"平台提示需处理", dialog:"窗口未收起", receipt:"回执待核实",
    detail:"未确认职位详情", changed:"列表已切换", stopped:"已停止"
  });
  function outcome(run,failure) {
    if(!failure) return run.note || run.reason ? "exhausted" : "done";
    if(/手动停止|接管|你正在操作/.test(failure)) return "manual";
    if(/暂停过久|已过期|许可已失效/.test(failure)) return "expired";
    if(/扩展连接|扩展已断开/.test(failure)) return "disconnected";
    if(/验证|访问限制|登录|付费|上限/.test(failure)) return "safety";
    if(/列表已切换|搜索条件已改变|搜索结果已改变/.test(failure)) return "changed";
    if(/收起|窗口仍在|关闭弹窗|成功弹窗尚未关闭/.test(failure)) return "dialog";
    if(run.uncertain || /回执|开聊结果/.test(failure)) return "receipt";
    if(/岗位|详情|入口/.test(failure)) return "detail";
    return "stopped";
  }
  const hidden=()=>document.visibilityState==="hidden";
  function track(run,rpc) {
    const preview=run.mode==="scan" || run.mode==="probe";
    let hides=0,ended="",maxDelay=0,workerTimed=false,handoff=null;
    // A background deadline applies only to the wait that actually
    // overlapped a hidden interval. It never renews a grant or batch.
    function timer(normal,background,offscreen=false) {
      const start=Date.now(),before=hides,initial=offscreen || hidden();
      const slow=()=>initial || hides!==before || hidden();
      return {slow,left:()=>(slow()?background:normal)-(Date.now()-start)};
    }
    // There is only one outstanding wait per run. If the user hides the
    // page mid-wait, transfer just the remainder to the extension worker.
    // The response resolves this promise, never an action or another run.
    async function sleep(ms) {
      const due=Date.now()+ms;
      await new Promise((resolve,reject)=>{
        let local;
        const transfer=()=>{
          if(handoff!==transfer) return;
          handoff=null;
          if(local!==undefined) clearTimeout(local);
          const remaining=Math.max(0,Math.min(ms,due-Date.now()));
          rpc("waitStep",{token:run.token,mode:run.mode,ms:remaining}).then(result=>{
            if(!result?.ready) return reject(Error("扩展连接已中断，请核对记录。"));
            workerTimed=true;
            resolve();
          },reject);
        };
        handoff=transfer;
        if(hidden()) transfer();
        else local=setTimeout(()=>{
          if(handoff!==transfer) return;
          handoff=null;
          resolve();
        },ms);
      });
      maxDelay=Math.max(maxDelay,Date.now()-due);
    }
    const info=()=>({background:hides>0,workerTimed,maxDelay,reason:ended || "open"});
    function report(){
      if(!preview && run.token) void rpc("activity",{token:run.token,activity:info()}).catch(()=>{});
    }
    function visibility(){
      if(!hidden()) return;
      if(++hides===1) report();
      handoff?.();
    }
    function stop(reason){
      if(ended) return;
      ended=reason;
      report();
    }
    const freeze=()=>stop("frozen"),leave=()=>stop("left");
    document.addEventListener("visibilitychange",visibility);
    document.addEventListener("freeze",freeze);
    window.addEventListener("pagehide",leave);
    visibility();
    return {timer,sleep,info,
      check(){
        if(ended) throw Error(labels[ended]+"，已停止。请核对记录，不会自动重试。");
      },
      finish(failure){
        document.removeEventListener("visibilitychange",visibility);
        document.removeEventListener("freeze",freeze);
        window.removeEventListener("pagehide",leave);
        return {...info(),reason:ended || outcome(run,failure)};
      }
    };
  }
  globalThis.BBCActivity=Object.freeze({labels,track});
})();
