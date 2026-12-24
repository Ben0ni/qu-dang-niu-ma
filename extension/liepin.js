(() => {
  "use strict";
  const R=globalThis.BBCRules,D=globalThis.LPDOM;
  const key=()=>R.lpList(location.href);
  if(!key() || window.__niumaLiepinList) return;
  window.__niumaLiepinList=true;
  const state={key:key(),cfg:R.lpConfig(),today:0,seen:new Set(),
    jobs:[],chosen:new Set(),plan:null,task:null,pending:false,ready:false};
  const ui=globalThis.BBCPanel({
    action:name=>void action(name),
    change:()=>void save(),
    tab:name=>{
      if(state.pending || state.task || state.plan) return;
      ui.tab(name);
      if(name==="history") void refresh();
    },
    select:(id,checked)=>{
      if(state.pending || state.task || state.plan) return;
      if(id===null) state.chosen=new Set(checked?state.jobs.map(j=>j.id):[]);
      else if(checked && state.jobs.some(j=>j.id===id)) state.chosen.add(id);
      else state.chosen.delete(id);
      ui.selection(state.chosen);
    }
  },"liepin");

  async function rpc(op,params={}) {
    let reply;
    try {reply=await chrome.runtime.sendMessage({scope:"boss-batch-contact",op,...params});}
    catch {throw Error("扩展连接已断开，请核实投递记录，重新载入职位页。");}
    if(!reply?.ok) throw Error(reply?.error || "本地记录暂不可用，已停止。");
    return reply.data;
  }
  const send=(run,op,params={})=>rpc(op,{token:run.token,...params});
  function draw(){
    state.jobs=state.jobs.filter(j=>!state.seen.has(j.id));
    state.chosen=new Set(state.jobs.filter(j=>state.chosen.has(j.id)).map(j=>j.id));
    ui.roster(state.jobs,state.chosen,null,new Set());
  }
  function clearJobs(){
    state.jobs=[];
    state.chosen.clear();
    draw();
  }
  function snapshot(data){
    state.today=data.today;
    state.seen=new Set(data.seen);
    ui.history(data.history,data.lastRun);
    ui.counters(data.today,state.cfg.daily);
    draw();
  }
  function setConfig(cfg){
    if(["city","keywords","blockedJobKeywords","blockedCompanyKeywords","minDailySalary","minMonthlySalaryK","chatFallback"]
        .some(k=>cfg[k]!==state.cfg[k])) clearJobs();
    state.cfg=cfg;
    ui.counters(state.today,cfg.daily);
  }
  async function save(){
    if(!state.ready || state.pending || state.task || state.plan) return;
    try {
      const cfg=ui.read();
      setConfig(cfg);
      const info=await rpc("save",{settings:cfg});
      if(!state.task && !state.plan && !state.pending && cfg===state.cfg) {
        snapshot(info);
        ui.status("猎聘偏好已保存。确认前不会投递或沟通。");
      }
    } catch(err) {ui.status(err.message,"warn");}
  }
  async function refresh(initial=false){
    try {
      const data=await rpc("read");
      if(state.task || state.plan || state.pending) return;
      if(initial){
        setConfig(data.settings);
        ui.settings(data.settings);
        state.ready=true;
        ui.ready();
        ui.status("先看名单可逐项勾选。确认本批前不会联系招聘方。");
      }
      snapshot(data);
    } catch(err) {ui.status(err.message,"warn");}
  }
  function check(run,after=false){
    run.activity.check();
    if(run.stop || run!==state.task) throw Error(run.stop || "本批已结束。");
    if(!run.key || key()!==run.key) throw Error("搜索条件已改变，请重新查找。");
    if(document.querySelectorAll("#boss-batch-contact-plus").length!==1) throw Error("检测到多个面板，请仅保留一份扩展。");
    if(!after) D.clear(!run.preview);
  }
  async function beat(run){
    if(Date.now()-run.touched>12000){
      await send(run,"touch");
      run.touched=Date.now();
    }
  }
  function drop(run,why,id){
    const label=D.statuses[why] || why;
    run.skips.set(label,(run.skips.get(label)||0)+1);
    if(id){
      state.jobs=state.jobs.filter(j=>j.id!==id);
      state.chosen.delete(id);
    }
  }
  function cityHint(run) {
    if(run.mode!=="scan" && run.mode!=="auto") return "";
    if(!run.outside.size || run.inCity || run.outside.size>1) return "";
    const [city]=run.outside;
    return "已读到的工作地是"+city+"，目标是"+run.cfg.city+"。请在猎聘切换到"+run.cfg.city+"再搜索。";
  }
  const summary=run=>{
    const reasons=[...run.skips].map(([k,n])=>k+" "+n);
    const chats=state.jobs.filter(j=>j.action==="chat").length;
    const eligible="可直接投递 "+(state.jobs.length-chats)+" 个"+(chats?" · 可聊一聊 "+chats+" 个":"");
    return (run.preview ? (run.mode==="probe"?"仅检查首项，不联系、不占额度。":"已看 "+(run.processed.size+run.invalidCount)+" 个 · "+eligible+"，未联系。") :
      "本批已投递 "+run.applied+" 个"+(run.greeted?" · 已打招呼 "+run.greeted:"")+
      (run.started?" · 已发起沟通 "+run.started+"（消息未确认）":"")+(run.uncertain?" · 待核实 "+run.uncertain:""))+
      (reasons.length?"\n略过 · "+reasons.join(" / "):"");
  };
  function progress(run,j){
    const viewed="已看 "+(run.processed.size+run.invalidCount)+" 个";
    const line=run.mode==="probe"?"检查首项，不联系招聘方":run.preview?
      viewed+" · 已找到 "+state.jobs.length+" / "+run.limit :
      (run.mode==="auto"?viewed+" · ":"")+"本批尝试 "+run.attempted+" / "+run.limit+
      " · 已投递 "+run.applied+(run.started+run.greeted?" · 已沟通 "+(run.started+run.greeted):"");
    const skips=[...run.skips].map(([k,n])=>k+" "+n).join(" / ");
    const hint=cityHint(run);
    ui.status(line+(j?"\n"+j.company+" · "+j.title:"")+(hint?"\n"+hint:"")+(skips?"\n略过 · "+skips:""));
  }

  function find(job) {
    const row=D.one(D.cards(job.id).filter(r=>r.job?.id===job.id));
    return row && D.sameCard(row.job,job)?row:null;
  }
  function inline(row,job) {
    const ops=D.all(row.node,".job-apply-operate .apply-box,.job-apply-box,[data-role=job-apply]");
    return ops.length===1?D.inspect(ops[0],job):{outcome:ops.length?"ambiguous":"missing"};
  }
  function localTarget(row,job,cfg){
    return row.split?D.inspectSplit(job,cfg):inline(row,job);
  }
  async function prepare(run,job) {
    check(run);
    const row=find(job);
    if(!row) return {outcome:"different"};
    if(row.split) {
      const current=D.inspectSplit(job,run.cfg);
      if(!["loading","different"].includes(current.outcome)) return current;
      // Only select an in-page search card. Company links open a new tab.
      if(!row.node.matches(".search-job-card") || row.node.closest("a,button,form,[disabled],[aria-disabled=true]") ||
          getComputedStyle(row.node).pointerEvents==="none") return {outcome:"disabled"};
      row.node.scrollIntoView({block:"nearest",behavior:"instant"});
      check(run);
      if(!D.visible(row.node) || !D.sameCard(D.readCard(row.node).job,job)) return {outcome:"different"};
      row.node.click();
      const ready=run.activity.timer(5500,12000);
      let next;
      do {
        await run.activity.sleep(125);
        check(run);
        next=D.inspectSplit(job,run.cfg);
        if(!["loading","different"].includes(next.outcome)) break;
      } while(ready.left()>0);
      return next;
    }
    const target=inline(row,job);
    if(target.outcome!=="missing") return target;
    if(!row.link || R.lpId(row.link.getAttribute("href"))!==job.id || !R.lpHref(job.id))
      return {outcome:D.all(row.node,"button,a").some(n=>/^(?:聊一聊|继续聊)$/.test(D.compact(n)))?"chat":"missing"};

    // Old search cards often reveal only a chat action. Inspect the job
    // header in an inactive tab, never by probing an application endpoint.
    // Keep detail views sequential, including the jobs that get skipped.
    if(run.lastOpen) await run.activity.sleep(Math.max(0,run.lastOpen+750-Date.now()));
    check(run);
    if(!find(job)) return {outcome:"different"};
    await send(run,"openDetail",{job});
    run.lastOpen=Date.now();
    const loaded=run.activity.timer(12000,18000);
    do {
      check(run);
      const result=await send(run,"readDetail",{id:job.id});
      if(result.outcome==="blocked"){
        run.keep=true;
        throw Error(result.reason || "请先处理猎聘后台页的提示。");
      }
      if(result.outcome!=="loading") return {outcome:result.outcome,detail:true,action:result.action};
      await run.activity.sleep(300);
    } while(loaded.left()>0);
    run.keep=true;
    throw Error("猎聘后台详情未就绪，已保留页面。请检查是否要求登录或验证。");
  }

  async function waitReceipt(run,job,watch,detail,action) {
    const receipt=run.activity.timer(8500,21000,detail);
    let received=false;
    do {
      check(run,true);
      if(watch && receipt.slow()) watch.background=true;
      const res=detail ? await send(run,"detailReceipt",{id:job.id}) :
        D.receipt(watch,watch.read(),job);
      if(action==="chat"){
        if(["lpGreeted","lpChatStarted"].includes(res.outcome)) return {status:res.outcome,problem:res.reason};
        if(res.outcome!=="waiting") return {problem:res.reason || "未收到猎聘的沟通确认，请查看站内消息。"};
        await run.activity.sleep(180);
        continue;
      }
      if(res.outcome==="applied") return {applied:true};
      if(res.received) received=true;
      if(res.outcome!=="waiting") return {applied:received,problem:res.reason || "无法确认猎聘投递结果。"};
      await run.activity.sleep(180);
    } while(receipt.left()>0);
    check(run,true);
    if(action==="chat") return {problem:"无法确认开聊结果或窗口状态，请在猎聘消息中核实，不自动重试。"};
    return {applied:received,problem:received?"已投递，成功弹窗尚未关闭。":"未收到明确投递回执，已停止，不会重投。"};
  }
  async function apply(run,job,prepared) {
    check(run);
    const detail=!!prepared.detail,action=prepared.action;
    if(!find(job)) return drop(run,"different",job.id);
    const grant=await send(run,"claim",{job,detail,action});
    if(grant.duplicate) return drop(run,"本机已尝试",job.id);
    let dispatched=false,watch=null,answer;
    try {
      check(run);
      const row=find(job);
      if(!row || grant.id!==job.id || grant.action!==action || grant.until<=Date.now()) throw Error("操作前岗位或授权已变化。");
      if(detail) {
        if(!row.link || R.lpId(row.link.getAttribute("href"))!==job.id) throw Error("岗位链接已变化。");
        dispatched=true;
        const info=await send(run,"submitDetail",{id:job.id});
        if(info.outcome==="notClicked") dispatched=false;
        if(info.outcome!=="clicked") throw Error(info.reason || "后台详情未能确认操作。");
      } else {
        const read=()=>localTarget(row,job,run.cfg);
        const fresh=read();
        if(fresh.action!==action || fresh.button!==prepared.button) {
          drop(run,fresh.action?"changed":fresh.outcome,job.id);
          return;
        }
        check(run);
        if(grant.until<=Date.now()) throw Error("页面暂停过久，未点击。");
        dispatched=true;
        watch=D.click(fresh);
        watch.read=read;
      }
      answer=await waitReceipt(run,job,watch,detail,action);
    } finally {
      if(!dispatched) await send(run,"cancelBeforeClick",{id:job.id});
      else {
        run.attempted++;
        state.seen.add(job.id);
        const status=action==="chat" ? (answer?.status || "lpChatUncertain") :
          answer?.applied?"applied":"applyUncertain";
        if(status==="applied") run.applied++;
        else if(status==="lpGreeted") run.greeted++;
        else if(status==="lpChatStarted") run.started++;
        else run.uncertain++;
        if(detail && (!answer || answer.problem)) run.keep=true;
        await send(run,"result",{id:job.id,status});
      }
    }
    if(answer?.problem) throw Error(answer.problem);
  }

  function scroller(node){
    for(let n=node?.parentElement;n && n!==document.body;n=n.parentElement){
      if(n.scrollHeight>n.clientHeight+4 && /^(?:scroll|auto)$/.test(getComputedStyle(n).overflowY)) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  async function more(run,rows) {
    const box=scroller(rows[0]?.node);
    if(!box || !box.clientHeight) return false;
    const max=Math.max(0,box.scrollHeight-box.clientHeight);
    const old=box.scrollTop, to=Math.min(max,old+Math.max(300,box.clientHeight*.9));
    if(to<=old+1 && D.first(document,".list-pagination-box")) return false;
    if(to>old){
      if((box===document.scrollingElement || box===document.documentElement) && window.scrollTo) window.scrollTo({top:to,behavior:"instant"});
      else box.scrollTop=to;
    }
    if(to<max-2) {await run.activity.sleep(150);return box.scrollTop>old+1;}
    const moreCards=run.activity.timer(2250,5500);
    do {
      await run.activity.sleep(250);
      check(run);
      if(D.cards().some(r=>r.job && !run.processed.has(r.job.id))) return true;
    } while(moreCards.left()>0);
    return false;
  }
  async function handle(run,j) {
    check(run);
    if(state.seen.has(j.id)) return drop(run,"本机已尝试",j.id);
    const why=R.evaluateJob(j,run.cfg);
    if(why) return drop(run,why,j.id);
    await beat(run);
    run.examined++;
    progress(run,j);
    const target=await prepare(run,j);
    check(run);
    const eligible=target.action==="apply" || (run.cfg.chatFallback && target.action==="chat");
    if(!eligible || !find(j)){
      const reason=eligible?"different":target.outcome;
      drop(run,reason,j.id);
      run.misses=["different","loading","ambiguous"].includes(reason)?run.misses+1:0;
      if(run.misses>=3) throw Error("连续 3 个岗位无法对应详情，已停止。");
      return;
    }
    run.misses=0;
    if(run.mode==="scan") {state.jobs.push({...j,action:target.action});progress(run);return;}
    if(j.action && j.action!==target.action) return drop(run,"changed",j.id);
    if(run.mode==="probe") {run.note=(target.action==="chat"?"首项可聊一聊":"首项可直接投递")+" · "+j.company+" · "+j.title;return;}
    await apply(run,j,target);
    progress(run);
  }
  async function process(run) {
    if(run.selected.length) {
      for(const j of run.selected) {
        if(!run.preview && run.attempted>=run.limit) break;
        await handle(run,j);
        if(!run.preview && run.attempted<run.limit) await run.activity.sleep(600);
      }
      return;
    }
    const room=()=>run.preview?state.jobs.length<run.limit:run.attempted<run.limit;
    let moves=0,empty=0;
    while(room()){
      check(run);
      await beat(run);
      const rows=D.cards();
      if(!rows.length && !moves && empty++<8) {await run.activity.sleep(300);continue;}
      if(!rows.length && !moves) throw Error("未识别到猎聘搜索卡片，请确认在「职位」搜索结果页，且列表已加载。");
      const counts=new Map();
      for(const {job} of rows) if(job) counts.set(job.id,1+(counts.get(job.id)||0));
      for(const row of rows) {
        if(!room()) return;
        check(run);
        if(!row.job) {
          if(!run.invalid.has(row.node)) {run.invalid.add(row.node);run.invalidCount++;drop(run,row.reason);}
          continue;
        }
        const id=row.job.id;
        if(run.processed.has(id)) continue;
        run.processed.add(id);
        if(counts.get(id)>1) {drop(run,"重复编号");continue;}
        if(R.cityMatches(run.cfg.city,row.job.area)) run.inCity++;
        else {
          const city=row.job.area.split(/[·•・,，\s—-]/)[0];
          if(/^[\u3400-\u9fff]{2,8}$/.test(city)) run.outside.add(city);
        }
        await handle(run,row.job);
        if(run.processed.size%8===0) {progress(run);await run.activity.sleep(0);}
        if(!run.preview && room() && run.attempted && state.seen.has(id)) await run.activity.sleep(600);
      }
      if(!room()) break;
      progress(run);
      if(!counts.size) {run.note="未找到可用的猎聘职位卡片。";break;}
      if(++moves>120 || !await more(run,rows)) {
        run.note=D.first(document,".list-pagination-box")?"本页已查完，可在猎聘翻页后重新查找。":"当前列表已查完。";
        break;
      }
    }
  }

  async function start(plan) {
    const run={...plan,preview:["scan","probe"].includes(plan.mode),skips:new Map(),invalid:new WeakSet(),invalidCount:0,outside:new Set(),inCity:0,
      processed:new Set(),attempted:0,examined:0,applied:0,greeted:0,started:0,uncertain:0,misses:0,touched:Date.now(),token:""};
    run.activity=globalThis.BBCActivity.track(run,rpc);
    state.task=run;
    state.plan=null;
    ui.tab(run.selected.length?"list":"prefs");
    ui.running(true,run.mode);
    let failure="";
    try {
      if(plan.mode==="scan") clearJobs();
      check(run);
      const x=await rpc("begin",{mode:run.mode,activity:run.activity.info(),jobs:run.selected,settings:run.cfg,
        allowChat:run.mode==="selected" && run.confirmed===true && run.selected.some(j=>j.action==="chat")});
      run.token=x.token;
      run.limit=Math.min(x.limit,run.previewLimit || x.limit);
      state.seen=new Set(x.seen);
      progress(run);
      await process(run);
    } catch(e) {failure=e.message || "猎聘页面响应异常。";}
    finally {
      const activity=run.activity.finish(failure || run.stop);
      try {
        snapshot(run.token ? await send(run,"end",{keepDetail:!!run.keep,activity}) : await rpc("read"));
      } catch(e) {draw();failure ||= e.message;}
      state.task=null;
      ui.running(false);
      if(key()!==run.key || state.key!==run.key) {
        clearJobs();
        ui.tab("prefs");
        failure="搜索条件已改变，请重新查找。";
      } else ui.tab(run.preview || (run.selected.length && state.jobs.length)?"list":"history");
      if(run.stop && !failure) failure=run.stop;
      const hint=cityHint(run);
      const line=failure?"已停止 · "+failure:(hint || run.note || "本批完成。");
      ui.status(line+"\n"+summary(run),failure || hint || run.uncertain || (run.mode==="probe" && !run.note)?"warn":"ok");
    }
    return !failure && !run.stop && run.key===key();
  }

  function reset(){
    const current=key();
    if(state.key===current) return;
    state.key=current;
    if(state.task) state.task.stop="职位列表已切换。";
    state.plan=null;
    clearJobs();
    ui.visible(!!current);
    ui.tab("prefs");
    ui.status("搜索条件已更改，请重新查找。不会自动恢复投递。","warn");
  }
  async function action(name) {
    if(name==="stop") {
      if(state.task) {
        state.task.stop="已手动停止。";
        ui.status("正在停止，已发出的操作无法撤回。","warn");
      }
      return;
    }
    if(state.task || state.pending || !state.ready) return;
    reset();
    if(!state.key) return;
    if(name==="back"){
      ui.tab(state.plan?.mode==="selected"?"list":"prefs");
      state.plan=null;
      ui.status("已取消，未投递或沟通。");
      return;
    }
    if(name==="confirm") {
      if(state.plan && state.plan.key===key() && ui.page()==="confirm") await start({...state.plan,confirmed:true});
      return;
    }
    if(state.plan || !["scan","probe","auto","selected"].includes(name)) return;
    state.pending=true;
    try {
      const origin=key(),cfg=ui.read();
      setConfig(cfg);
      snapshot(await rpc("save",{settings:cfg}));
      if(!origin || origin!==key()) throw Error("搜索结果已变化，请重新查找。");
      const picked=["selected","probe"].includes(name);
      let selected=picked?state.jobs.filter(j=>state.chosen.has(j.id)):[];
      if(picked && !selected.length) throw Error("请先勾选岗位。");
      const plan={mode:name,key:origin,cfg,selected:name==="probe"?selected.slice(0,1):selected};
      if(name==="scan" || name==="probe") {await start(plan);return;}
      const room=Math.min(cfg.count,cfg.daily-state.today);
      if(room<1) throw Error("猎聘今日已达每日上限，还可查看名单。");
      if(selected.length>room) throw Error("本批最多 "+room+" 个，请减少勾选或调整上限。");
      D.clear(true);
      // Mixed batches are assembled in a read-only lease first. Show the
      // exact list and action for every job, then require a trusted click.
      if(name==="auto" && cfg.chatFallback){
        if(!await start({...plan,mode:"scan",previewLimit:room}) || !state.jobs.length) return;
        selected=state.jobs.slice(0,room);
        state.chosen=new Set(selected.map(j=>j.id));
        draw();
        D.clear(true);
      }
      const fixed=selected.length>0;
      const chats=selected.filter(j=>j.action==="chat").length;
      const title=fixed?"所选 "+selected.length+" 个 · 投简历 "+(selected.length-chats)+" · 聊一聊 "+chats:
        "在猎聘自动查找并投递，最多 "+room+" 个";
      const review=fixed?selected:
        "按筛选条件向下查找，不限于手动勾选的名单。\n"+cfg.city+" · "+cfg.keywords;
      ui.confirm(title,review,false,chats);
      ui.status("猎聘今日已尝试 "+state.today+" / "+cfg.daily+"。确认前不会联系招聘方。");
      state.plan={...plan,mode:fixed?"selected":"auto",selected};
    } catch(err){ui.status(err.message,"warn");}
    finally {state.pending=false;}
  }

  function userControl(event) {
    if(!event.isTrusted || (!state.task && !state.plan) || !event.target?.closest) return;
    // Stop on intent, before a click or text entry is finished. A site
    // autofocus or the extension's own synthetic click is not a takeover.
    const chat=event.target.closest(D.IM_PARTS+",.im-ui-basic-entry");
    if(!chat && (event.type!=="click" ||
      !event.target.closest(D.CARD+","+D.DETAIL+",[role=dialog],.ant-modal,.list-pagination-box,.lp-search-filter-section,.filter-options-container"))) return;
    const line=chat?"你已接管猎聘聊天窗，插件已停止，不会自动收起或重试。":
      "你正在操作猎聘页面，插件已停止。请先核实记录。";
    if(state.task) state.task.stop=line;
    if(state.plan) {ui.tab(state.plan.selected.length?"list":"prefs");state.plan=null;}
    ui.status(line,"warn");
  }
  for(const name of ["click","pointerdown","keydown","beforeinput","input","compositionstart","paste"])
    document.addEventListener(name,userControl,{capture:true,passive:true});
  window.addEventListener("pagehide",()=>{
    if(state.task) state.task.stop="页面已关闭或切换。";
    state.plan=null;
    if(ui.page()==="confirm") ui.tab("prefs");
  });
  window.addEventListener("popstate",reset);
  window.addEventListener("focus",()=>{reset();if(state.ready && state.key && !state.task && !state.plan) void refresh();});
  setInterval(reset,1100);
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.scope!=="bbc-panel" || msg.op!=="show" || sender.id!==chrome.runtime.id) return false;
    reset();
    if(state.key) {ui.visible(true);ui.unfold();}
    reply({shown:!!state.key});
    return false;
  });
  void refresh(true);
})();
