(() => {
  "use strict";
  const R=globalThis.BBCRules;
  const css=`
  :host{all:initial;color-scheme:dark}
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  .box,#mini{--line:#323233;--ink:#f3f3f0;--muted:#a6a6a9;font:400 13px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;letter-spacing:.02em;font-variant-numeric:tabular-nums;color:var(--ink);background:#0c0c0d;text-align:left}
  .box{border:1px solid #313133;border-radius:9px;box-shadow:0 12px 36px #0002;width:min(365px,calc(100vw - 28px));max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden}
  header{position:relative;isolation:isolate;display:flex;align-items:center;gap:8px;min-height:65px;padding:0 14px 0 19px;background:#040405;overflow:hidden}
  .threads{position:absolute;inset:0;z-index:-1;pointer-events:none;mask-image:linear-gradient(90deg,#0005,#0003 28%,#000 48%,#000 58%,#0004 76%,#0007)}
  .threads i{position:absolute;top:0;bottom:0;display:block;width:1px}
  @media(prefers-reduced-motion:no-preference){
    .threads i:nth-child(4n+1){animation:flow 12s ease-in-out infinite alternate}
    .threads i:nth-child(5n+3){animation:flow 16s ease-in-out infinite alternate-reverse}
  }
  @keyframes flow{from{transform:translateX(-3px)}to{transform:translateX(4px)}}
  h2{font-size:18px;font-weight:500;line-height:1.3;white-space:nowrap;margin:0;letter-spacing:.2em;color:#fff}
  b{font-weight:500}
  small,.muted{display:block;color:var(--muted);font-size:12px}
  #today{margin-left:auto;min-width:0;overflow-wrap:anywhere;text-align:right;color:#c4c4c7;font-size:11px;letter-spacing:.08em}
  nav .site{margin-left:auto;color:#bcbcbc;font-size:11px;white-space:nowrap}
  nav .edition{font:10px ui-monospace,Menlo,monospace;letter-spacing:.03em;color:#929296;margin-left:-14px}
  @media(max-width:375px){nav{gap:14px}nav .edition{margin-left:-6px}}
  #found{margin-left:2px;font-size:11px}
  nav{margin:0 18px;display:flex;align-items:center;gap:22px;border-bottom:1px solid var(--line)}
  button,input,textarea{font:inherit;color:inherit}
  button{cursor:pointer;background:none;border:none;padding:0 2px;white-space:nowrap}
  button:hover:not(:disabled){color:white}
  button:disabled{opacity:.44;cursor:default}
  button:focus-visible,summary:focus-visible,input:focus-visible,textarea:focus-visible{outline:1px solid #e9e9e0;outline-offset:2px}
  nav button{color:var(--muted);padding:12px 0 10px;border-bottom:1px solid transparent;position:relative;top:1px}
  nav button[aria-pressed=true]{color:var(--ink);border-bottom:1px solid var(--ink)}
  .icon{font-size:18px;line-height:22px;width:24px;color:#ccc}
  main{min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:16px 18px}
  section{display:grid;gap:15px}
  .columns{display:grid;grid-template-columns:1.15fr 1fr 1fr;gap:14px}
  label{font-size:12px;color:#c5c5c5;display:block;min-width:0}
  input:not([type=checkbox]),textarea{background:#101011;border:0;border-bottom:1px solid #404043;border-radius:0;color:var(--ink);padding:6px 5px;width:100%;margin-top:4px;line-height:1.6;font-size:13px;min-width:0}
  .columns input:not([type=checkbox]){background:transparent;font-size:15px;padding:2px 0 6px}
  textarea{display:block;resize:vertical;min-height:64px;max-height:145px;border:1px solid #353537;border-radius:4px;padding:8px 10px;letter-spacing:.01em}
  input:not([type=checkbox]):focus,textarea:focus{outline:none;border-color:#d0d0ce}
  input[type=number]:not(:hover):not(:focus)::-webkit-inner-spin-button{opacity:0}
  .check{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--ink);cursor:pointer}
  input[type=checkbox]{accent-color:#eee;margin:0;width:15px;height:15px;flex:none;cursor:pointer}
  .check b,.check small,.job b,.job small{display:block;white-space:normal;overflow-wrap:anywhere}
  .check small{margin-top:2px}
  details{border-top:1px solid var(--line);padding-top:10px;color:var(--muted)}
  summary{cursor:pointer;font-size:12px;list-style:none}
  summary::-webkit-details-marker{display:none}
  summary::after{content:"＋";float:right;font-size:14px;line-height:18px;color:var(--ink)}
  details[open] summary::after{content:"−"}
  .options{display:grid;grid-template-columns:1fr 1fr;gap:9px;padding:10px 0 2px}
  .options small{grid-column:1/-1}
  .tools{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .jobs{display:grid;max-height:min(352px,42vh);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
  .job{padding:9px 0;border-top:1px solid var(--line)}
  .job small{margin-top:2px}
  .job .meta{color:#c6d5c8}
  .job .chat-kind{color:#bec9dc}
  .job.check span{min-width:0}
  .job .issue{color:#efd0ac}
  .job.previous{cursor:default;color:var(--muted)}
  .job.previous .meta{color:#afc2bb}
  #guide{margin-top:6px;color:#d1d1d3;font-size:12px;line-height:1.55;overflow-wrap:anywhere}
  .text{font-size:12px;color:#ccc}
  #confirm{line-height:1.75}
  #review{overflow-wrap:anywhere;white-space:pre-line}
  #review[role=list]{max-height:min(326px,35vh);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-bottom:1px solid var(--line)}
  #review[role=list]:focus-visible{outline:1px solid #858589;outline-offset:2px}
  #review .job{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:baseline;line-height:1.55}
  #review .job>small{white-space:nowrap;font-size:12px}
  #what{font-weight:500;font-size:15px}
  footer{border-top:1px solid var(--line);padding:13px 18px 17px}
  #status{color:#bbb;white-space:pre-line;overflow-wrap:anywhere;font-size:12px;max-height:112px;overflow:auto}
  #status[data-kind=warn]{color:#efd0ac}
  #status[data-kind=ok]{color:#c1d9c4}
  #actions{display:flex;align-items:stretch;gap:8px;margin-top:11px}
  #actions:has(>button:not([hidden])){display:flex}
  #actions:not(:has(>button:not([hidden]))){display:none}
  .pill{flex:1;border-radius:20px;border:1px solid #575757;line-height:20px;padding:9px 10px;font-weight:450;letter-spacing:.065em}
  .primary{background:#efefed;border-color:#efefed;color:#111}
  .primary:hover:not(:disabled){background:#fff;color:#000}
  [data-action=stop]{color:#ffe1cb;border-color:#886a57}
  #mini{display:flex;align-items:center;gap:10px;border:1px solid #444;border-radius:22px;padding:8px 13px;background:#080809;color:#efefed;box-shadow:0 6px 18px #0002;font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}
  #mini .mark{display:inline-block;width:15px;height:15px;margin-right:9px;background:linear-gradient(90deg,#a7bbcd 1px,transparent 1px 4px,#fff 4px 5px,transparent 5px 10px,#d6d0e1 10px 11px,transparent 11px 14px,#ccd8cb 14px)}
  @media(max-width:360px){.columns{gap:7px}#actions{gap:6px}h2{font-size:16px}.pill{padding-inline:5px}}
  @media(max-height:490px){header{min-height:44px}nav button{padding-top:6px;padding-bottom:5px}footer{padding-top:9px;padding-bottom:10px}#status{max-height:46px}}
  #mini button{display:flex;align-items:center;max-width:245px;text-overflow:ellipsis;overflow:hidden}
  `;
  // The document never sees a job token or a button that can be triggered
  // through a page message. All variable labels are inserted as text.
  globalThis.BBCPanel=function mount(handlers,site="boss") {
    const lp=site==="liepin";
    const applyLabel=lp?"核对所选":"沟通所选";
    const host=document.createElement("div");
    host.id="boss-batch-contact-plus";
    host.style.cssText="all:initial!important;position:fixed!important;bottom:16px!important;right:16px!important;z-index:2147483647!important;display:block!important;";
    const root=host.attachShadow({mode:"closed"});
    const style=document.createElement("style");
    style.textContent=css;
    root.append(style);
    const wrap=document.createElement("div");
    wrap.innerHTML=`
    <div id="mini" hidden>
      <button type="button" data-action="fold"><i class="mark"></i><span id="brief">去当牛马</span></button>
      <button type="button" data-action="stop" hidden>停止</button>
    </div>
    <div class="box" role="region" aria-label="去当牛马 · 职位助手">
      <header><div class="threads" aria-hidden="true"></div><h2>去当牛马</h2><small id="today" title="本机今日尝试次数，含待核实的记录。已跳过的岗位不计入。"></small>
        <button type="button" class="icon" title="收起面板，任务继续" aria-label="收起面板" data-action="fold">−</button>
      </header>
      <nav aria-label="职位操作">
        <button type="button" data-tab="prefs">筛选</button>
        <button type="button" data-tab="list">名单 <span id="found">0</span></button>
        <button type="button" data-tab="history">记录</button>
        <span class="site">${lp?"猎聘":"BOSS"}</span><span class="edition">v1.7.5</span>
      </nav>
      <main>
        <section id="prefs">
          <div class="columns">
            <label>工作城市<input name="city" maxlength="24" autocomplete="off"></label>
            <label>本批数量<input name="count" type="number" min="1" max="100" step="1" title="单批可填 1 到 100"></label>
            <label>每日上限<input name="daily" type="number" min="1" step="1" title="按当天累计，可填写大于 100 的正整数"></label>
          </div>
          <label>职位关键词 · 包含任一词
            <textarea name="keywords" rows="3" maxlength="500" placeholder="用逗号或换行分隔" spellcheck="false"></textarea>
          </label>
          ${lp ? '<label class="check"><input type="checkbox" name="chatFallback"><span>无直接投递入口时用「聊一聊」<small>优先投简历，每个岗位只做一件事。关闭后只投简历。</small></span></label><small>确认前不联系招聘方。独立详情会复用一个后台标签页。</small>' :
          '<label class="check"><input name="attachment" type="checkbox"><span>尝试发送 BOSS 附件简历<small>没有明确的附件入口时，只打招呼。</small></span></label>'}
          <details>
            <summary>排除词与薪资</summary>
            <div class="options">
              <label>排除职位词<input name="blockedJobKeywords" maxlength="500" placeholder="默认不限"></label>
              <label>排除公司词<input name="blockedCompanyKeywords" maxlength="500" placeholder="默认不限"></label>
              <label>最低日薪（元）<input name="minDailySalary" type="number" min="0"></label>
              <label>最低月薪（K）<input name="minMonthlySalaryK" type="number" min="0" step=".5"></label>
              <small>排除词用逗号分隔，薪资填 0 不限。面议或无法识别的薪资保留。</small>
            </div>
          </details>
        </section>
        <section id="list" hidden>
          <div class="tools">
            <label class="check"><input id="all" type="checkbox">全选</label><small id="picked">已选 0</small>
            <button class="text" data-action="scan" type="button">重新查找</button>
          </div>
          <div id="rows" class="jobs"></div>
        </section>
        <section id="history" hidden>
          <small>最近 40 次尝试 · 待核实也计入今日额度，不会重试。${lp?"简历查「我的投递」，沟通查猎聘消息。发起会话不代表已发送简历。":"若 BOSS 已提示发送成功，请选「留在此页」。"}</small>
          <small id="lastRun" hidden></small>
          <div id="past" class="jobs"></div>
        </section>
        <section id="confirm" hidden>
          <b id="what"></b>
          <div id="review"></div>
          <small id="fileNote"></small>
          <small>${lp?"确认后将按以上范围实际操作。":"将真实联系招聘方，发出后无法撤销。"}仅在已取得平台许可时使用。</small>
        </section>
      </main>
      <footer>
        <div id="status" role="status" aria-live="polite">正在读取本机偏好…</div>
        <small id="guide" hidden></small>
        <div id="actions">
          <button class="pill" type="button" data-action="scan">先看名单</button>
          <button class="pill primary" type="button" data-action="auto">${lp?"自动找并投递":"自动找并沟通"}</button>
          <button class="pill" type="button" data-action="probe" title="检查勾选的第一个岗位，不发送" hidden>检查首项</button>
          <button class="pill primary" type="button" data-action="selected" hidden>${applyLabel}</button>
          <button class="pill" type="button" data-action="back" hidden>返回</button>
          <button class="pill primary" type="button" data-action="confirm" hidden>${lp?"确认本批":"确认沟通"}</button>
          <button class="pill" type="button" data-action="stop" hidden>停止任务</button>
        </div>
      </footer>
    </div>`;
    const wires=wrap.querySelector(".threads");
    const colors=["#b3c7e8","#d9dbe6","#9ac1b8","#a89cbc","#b6bde0"];
    for(const [i,x] of [2,6,11,14,17,22,28,30,35,39,40,43,48,51,53,59,60,64,68,74,81,84,90,92,95,99].entries()) {
      const v=document.createElement("i");
      v.style.cssText="left:"+x+"%;opacity:"+(0.16+((i*13)%23)/100)+";background:"+colors[i%colors.length]+";animation-delay:-"+(i%7)+"s";
      wires.append(v);
    }
    root.append(wrap);
    document.documentElement.append(host);
    const $=q=>root.querySelector(q), all=q=>Array.from(root.querySelectorAll(q));
    const el=(tag,str,cls)=>{
      const n=document.createElement(tag);
      n.textContent=str;
      if(cls) n.className=cls;
      return n;
    };
    const fields=all("[name]");
    let page="prefs", running=false, locked=true, chosen=0, total=0;
    let dailyUsed=0, mode="", listed=0;
    function sync() {
      for(const btn of all("[data-tab]")) {
        btn.disabled=locked || running || page==="confirm";
        btn.setAttribute("aria-pressed",String(btn.dataset.tab===page));
      }
      $("nav").hidden=page==="confirm";
      for (const f of fields) f.disabled=running||locked;
      for (const item of all("main section")) item.hidden=item.id!==page;
      const buttons=running ? ["stop"] :
        page==="prefs" ? ["scan","auto"] :
        page==="list" ? ["probe","selected"] :
        page==="confirm" ? ["back","confirm"] : [];
      for (const b of all("#actions button")) {
        b.hidden=!buttons.includes(b.dataset.action);
        b.disabled=locked || (["probe","selected"].includes(b.dataset.action) && !chosen);
      }
      $("#mini [data-action=stop]").hidden=!running;
      $("#list [data-action=scan]").disabled=running||locked;
      $("#all").disabled=running||locked||!total;
      for (const c of all("#rows input")) c.disabled=running||locked||c.dataset.previous==="1";
      const guide=$("#guide");
      let tip="";
      if(lp) {
        const mixed=$("[name=chatFallback]").checked;
        $("#actions [data-action=auto]").textContent=mixed?"找岗并确认":"自动找并投递";
        if(running && mode==="scan") tip="正在检查职位入口，尚未联系招聘方。";
        else if(running) tip="请勿切换猎聘岗位或接管后台详情页。";
        else if(page==="list" && total) tip=chosen ? "仅处理勾选项。「检查首项」不会联系招聘方。" : "请勾选岗位，或点全选。";
        else if(page==="confirm") tip="每个岗位只执行一次。入口变化会跳过，不替补。";
      } else if(running && (mode==="selected" || mode==="auto")) {
        tip="正在自动处理。发送成功后插件会选「留在此页」，无需点「继续沟通」。";
      } else if(!running && page==="list" && total) {
        tip=chosen ? "在插件里点「沟通所选」再点「确认沟通」。无需点网页上的「继续沟通」。" :
          "请先勾选岗位。「检查首项」可选，不会发消息。";
      } else if(!running && page==="confirm") {
        tip="确认后插件会自动处理，跳过已沟通的岗位。无需点 BOSS 网页上的按钮。";
      }
      guide.hidden=!tip;
      guide.textContent=tip;
      $("#brief").textContent=running ? "去当牛马 · 处理中" : "去当牛马 · 今日尝试 "+dailyUsed;
    }
    function fold(){
      $(".box").hidden=!$(".box").hidden;
      $("#mini").hidden=!$(".box").hidden;
    }
    function read(){
      const raw={};
      for(const f of fields) raw[f.name]=f.type==="checkbox" ? f.checked : f.value;
      return lp?R.lpConfig(raw):R.config(raw);
    }
    function settings(cfg) {
      for(const f of fields) {
        if(f.type==="checkbox") f.checked=cfg[f.name];
        else f.value=String(cfg[f.name]);
      }
    }
    function status(line,kind="") {
      $("#status").textContent=line;
      $("#status").dataset.kind=kind;
      $("#status").scrollTop=0;
    }
    function tab(name) {
      page=name;
      $("main").scrollTop=0;
      sync();
    }
    function counters(used,day){
      dailyUsed=used;
      $("#today").textContent="今日尝试 "+used+" / "+day;
      sync();
    }
    function history(rows,lastRun){
      const line=$("#lastRun");
      line.hidden=!lastRun;
      if(lastRun){
        const time=new Date(lastRun.at).toLocaleTimeString("zh-CN",{hour12:false});
        const delay=lastRun.maxDelay>=500?" · 最大计时延迟 "+(lastRun.maxDelay/1000).toFixed(1)+" 秒":"";
        line.textContent="最近一批 "+time+" · "+globalThis.BBCActivity.labels[lastRun.reason]+
          (lastRun.workerTimed?" · 已用后台计时":lastRun.background?" · 曾在后台":" · 前台")+delay;
      }
      const parent=$("#past");
      parent.replaceChildren();
      if (!rows.length) parent.append(el("small",lp?"暂无猎聘操作记录。":"暂无沟通记录。"));
      for(const r of rows) {
        const n=el("div","","job");
        const stamp=new Date(r.at).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
        n.append(el("b",r.title),el("small",r.company+" · "+r.area),
          el("small",stamp+" · "+(R.labels[r.status] || "待核实"),"meta"));
        parent.append(n);
      }
    }
    function selection(ids) {
      chosen=ids.size;
      $("#all").checked=total>0 && chosen===total;
      $("#all").indeterminate=chosen>0 && chosen<total;
      $("#picked").textContent="已选 "+chosen+" / "+total+(listed>total?" 可选":"");
      for (const cb of all("#rows input")) cb.checked=ids.has(cb.dataset.job);
      $("#actions [data-action=selected]").textContent=chosen ? applyLabel+" "+chosen : applyLabel;
      sync();
    }
    function roster(rows,ids,issues,previous){
      const parent=$("#rows");
      parent.replaceChildren();
      listed=rows.length;
      total=rows.filter(j=>!previous.has(j.id)).length;
      $("#found").textContent=String(listed);
      if(!listed) parent.append(el("small",lp?"暂无可选岗位。可查看下方筛选结果，或换一页重新查找。":"还没有待选岗位。点「先看名单」只读取职位，不发消息。"));
      for(const j of rows) {
        const item=el("label","","job check");
        const cb=document.createElement("input");
        cb.type="checkbox";
        cb.dataset.job=j.id;
        const t=el("span","");
        t.append(el("b",j.title),el("small",[j.company,j.area,j.salary].filter(Boolean).join(" · ")));
        if(lp) t.append(el("small",j.action==="chat"?"聊一聊":"投简历",j.action==="chat"?"chat-kind":"meta"));
        if(previous.has(j.id)) {
          cb.dataset.previous="1";
          item.classList.add("previous");
          t.append(el("small",lp?(issues?.get(j.id)||"入口已变化，未投递"):"此前已沟通 · 已跳过，本次未发送","meta"));
        } else if(issues?.has(j.id)) t.append(el("small",issues.get(j.id),"issue"));
        item.append(cb,t);
        parent.append(item);
      }
      selection(ids);
    }
    function confirm(summary,detail,attach,chatCount=0) {
      $("#what").textContent=summary;
      const review=$("#review");
      review.replaceChildren();
      if(lp && Array.isArray(detail)) {
        review.setAttribute("role","list");
        review.setAttribute("aria-label","本批岗位及操作");
        review.setAttribute("tabindex","0");
        for(const j of detail) {
          const row=el("div","","job"),info=el("div","");
          row.setAttribute("role","listitem");
          const chat=j.action==="chat";
          info.append(el("b",j.title),el("small",[j.company,j.area,j.salary].filter(Boolean).join(" · ")));
          row.append(el("small",chat?"聊一聊":"投简历",chat?"chat-kind":"meta"),info);
          review.append(row);
        }
      } else {
        for(const attr of ["role","aria-label","tabindex"]) review.removeAttribute(attr);
        review.textContent=detail;
      }
      review.scrollTop=0;
      if(lp) $("#actions [data-action=confirm]").textContent=chatCount?"确认本批":"确认投递";
      $("#fileNote").textContent=lp ? (chatCount?
        "「聊一聊」会发起沟通，可能触发猎聘默认招呼。确认对应岗位后会收起聊天窗，不发附件。":
        "本批只投猎聘站内简历，请先核对版本。") : attach ? "仅尝试使用 BOSS 当前附件，确认简历版本无误后再继续。" : "本批只打招呼，不发送附件。";
      tab("confirm");
    }
    root.addEventListener("click",event=>{
      const b=event.target.closest?.("button");
      if(!event.isTrusted || !b || b.disabled || b.hidden) return;
      if (b.dataset.action==="fold") return fold();
      if (b.dataset.tab) handlers.tab(b.dataset.tab);
      else handlers.action(b.dataset.action);
    });
    root.addEventListener("change",event=>{
      if(!event.isTrusted || locked || running) return;
      const f=event.target;
      if (f=== $("#all")) handlers.select(null,f.checked);
      else if(f.dataset.job) handlers.select(f.dataset.job,f.checked);
      else if(f.name) handlers.change();
    });
    for(const type of ["keydown","keyup","keypress","paste","input"]) {
      host.addEventListener(type,e=>e.stopPropagation());
    }
    sync();
    return {read,settings,status,counters,history,confirm,selection,roster,tab,fold,
      ready(){locked=false;sync();},
      running(value,taskMode=""){running=value;mode=taskMode;sync();},
      visible(value){host.hidden=!value;host.style.setProperty("display",value?"block":"none","important");},
      unfold(){if($(".box").hidden) fold();},
      page:()=>page};
  };
})();
