(() => {
  "use strict";

  const R = globalThis.BBCRules;
  if (!R.listKey(location.href) || window.__bossBatchContactLoaded) return;
  window.__bossBatchContactLoaded = true;

  const text = (element) => element?.textContent?.replace(/\s+/g, "").trim() || "";
  const isVisible = (element) => {
    if (!element?.isConnected || element.closest("[hidden],[inert],[aria-hidden=true]")) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
  };


  const state={
    running:false, task:null, plan:null, pending:false, viewKey:R.listKey(location.href),
    list:[], chosen:new Set(), previous:new Set(), issues:new Map(), seen:new Set(), today:0, history:[],
    settings:R.defaults, ready:false
  };
  const ROW="li.job-card-box,li.job-card-wrapper,.job-card-wrap,.job-card-wrapper,.job-card-box,.job-list-item,.job-item,.job-list-box .job-card,.job-list li,.job-list-box li";
  const DETAIL=".job-detail-info,.job-detail-box,.job-detail-panel,.job-detail-container,.job-detail-header,.job-detail-wrap,.job-detail-card,.job-detail-main";
  const LINK='a[href*="/job_detail/"]';
  const ACTIVE=".active,.selected,.current,.cur,.card-active,.card-selected,.job-card-selected,.job-card-current,.job-card-box-selected,[aria-current=page],.job-card-active,.job-card-box-active,.is-current,.is-active,.is-selected,[aria-selected=true],[aria-current=true]";
  const TITLE=".job-name,.job-detail-name,.job-title .name,.job-title h1,.job-title h2,h1,h2,.job-title,.job-name-box";
  const COMPANY=".company-name,.boss-company-name,.company-text .name,.company-info .name,.company-brand,.company-title,.job-company,.brand-name,a[href*='/gongsi/'],.company";
  const AREA=".job-area,.job-location,.text-city,.job-area-text,.city,.job-area-wrapper,.job-address,.job-city,.location-name";
  const FOOT=".job-card-footer,.job-card-foot,.job-footer,.job-card-bottom,.card-footer";
  // .boss-name is the brand in the footer of these cards. In a detail or
  // chat it may be a person's name, so never add it to COMPANY globally.
  const FOOT_BRAND=".boss-info .boss-name,.brand-info .brand-name,.boss-name,.company-name,.company-text,.brand-name,.company-brand,.company-title,a[href*='/gongsi/']";
  const FOOT_PLACE=".company-location,.job-location,.job-area,.workplace,.job-address,.job-city,.location,.area,.city,.address";
  const WAGE=".job-salary,.salary,.salary-text,.salary-num";
  const MODAL="[role=dialog],.dialog-wrap,.dialog-container,.dialog-content,.dialog-body,.dialog-con,.dialog,.boss-dialog,.ui-dialog,.modal,.el-dialog";
  const NOTICES=MODAL+",.toast,.boss-toast,.message-toast,.el-message,[role=alert]";
  const ACTIONS="a,button,[role=button],.op-btn-chat,.btn-startchat,.btn,.btn-chat";
  const EXISTING=/^(?:继续沟通|已沟通|已打招呼)$/;
  const compact=value=>String(value||"").replace(/[\s\u200b-\u200d\ufeff]/g,"");
  const existingControl=el=>EXISTING.test(compact(el?.innerText || el?.textContent)) ||
    (el?.matches?.(ACTIONS) && ["aria-label","title"].some(k=>EXISTING.test(compact(el.getAttribute(k)))));
  const RECEIVED=/已(?:成功)?向BOSS发送(?:了)?消息|沟通成功|已成功沟通|已向BOSS打招呼|已打招呼/i;
  const MANUAL=/交换(?:手机|微信|电话|联系)|支付|开通VIP|购买权益|付费|选择.{0,5}简历|更换简历|选择附件|确认交换/;
  const BLOCK=/验证码|安全验证|操作(?:过于)?频繁|访问(?:过于)?频繁|访问异常|账号存在风险|账号已被限制|沟通次数已达|今日沟通.{0,18}上限|请完成验证|拖动滑块|访问受限/;
  const LOGIN=/请先登录|扫码登录|登录后(?:查看|继续|沟通)|验证码登录/;
  const only = xs => xs.length===1 ? xs[0] : null;
  const items = (el,q) => Array.from(el.querySelectorAll(q)).filter(isVisible);
  const label = el=>R.clean(el?.innerText || el?.textContent || "");
  const first = (el,q)=>{
    for(const sel of q.split(",")){
      const x=label(items(el,sel)[0]);
      if(x) return x;
    }
    return "";
  };
  const equal=(a,b)=>R.norm(a)===R.norm(b);
  const roleIds=el=>new Set(items(el,LINK).map(R.jobId));
  const enabled=e=>isVisible(e) && !e.closest("form,[disabled],[aria-disabled=true],.disabled,.is-disabled,[download]") &&
    !e.querySelector("input,select,textarea") && getComputedStyle(e).pointerEvents!=="none";
  const controls=(node,pattern)=>{
    const found=items(node,ACTIONS).filter(el=>pattern.test(text(el)));
    return found.filter(outer=>!found.some(inner=>inner!==outer && outer.contains(inner)));
  };
  const findControl=(node,pattern)=>only(controls(node,pattern));
  const nowKey=()=>R.listKey(location.href);

  async function rpc(op,data={}) {
    let reply;
    try {
      reply=await chrome.runtime.sendMessage({scope:"boss-batch-contact",op,...data});
    } catch {
      throw Error("扩展连接已断开，请先检查记录。更新扩展后需重新载入职位页。");
    }
    if (!reply?.ok) throw Error(reply?.error || "本地记录暂不可用。");
    return reply.data;
  }
  function hasRiskPrompt(contact=false) {
    if(items(document,".verify-wrap,.captcha-wrap,.geetest_panel,iframe[src*='captcha'],.security-check").length) return "BOSS 要求安全验证。";
    if(items(document,".login-dialog,.login-register,.login-box,.sign-form,.sign-wrap,iframe[src*='/login']").length) return "BOSS 要求登录。";
    for (const n of items(document,NOTICES+",.verify-box,.error-page,.error-content,.risk-tip")) {
      const t=text(n);
      if(LOGIN.test(t)) return "BOSS 要求登录。";
      if(BLOCK.test(t)) return "页面提示验证、访问限制或沟通上限。";
      if(MANUAL.test(t)) return "需要手动处理简历选择、付费或联系方式。";
    }
    if(contact && items(document,".nav-login,.btn-login,.login-btn,header a,#header a,.user-nav a").some(e=>/^(登录|登录\/注册|登录注册|登录或注册)$/.test(text(e)))) return "请先在 BOSS 登录。";
    return "";
  }
  function check(run) {
    run.activity.check();
    if (run.aborted || state.task!==run) throw Error("已手动停止。");
    if (!run.key || nowKey()!==run.key) throw Error("搜索结果已改变，请在新列表重新开始。");
    if (document.querySelectorAll("#boss-batch-contact-plus").length!==1) throw Error("存在重复的助手面板，请仅保留一个版本。");
    if (document.getElementById("boss-batch-contact-panel")) throw Error("检测到原版助手，请先停用原版，避免两份同时运行。");
    const why=hasRiskPrompt(run.mode!=="scan");
    if (why) throw Error(why);
  }
  async function waitFor(run,fn,ms=3200,interval=100) {
    // Only give page responses more time. Leave pacing and the
    // service worker's single-use click grants unchanged.
    const timer=run.activity.timer(ms,ms>=1000 ? ms+4000 : ms);
    while(true) {
      check(run);
      const value=fn();
      if (value || timer.left()<=0) return value || null;
      await run.activity.sleep(Math.min(interval,Math.max(0,timer.left())));
    }
  }

  const reliableLabel=el=>{
    const value=label(el), title=R.clean(el?.getAttribute("title"));
    if (title && (!value || (/(?:…|\.\.\.)$/.test(value) && title.startsWith(value.replace(/(?:…|\.\.\.)$/,""))))) return title;
    return value;
  };
  function valueIn(scope,selectors) {
    if(!scope) return "";
    for(const sel of selectors.split(",")) {
      for(const node of items(scope,sel)) {
        const v=reliableLabel(node);
        if (v && v.length<=160 && !/https?:\/\/|[\ue000-\uf8ff]/i.test(v)) return v;
      }
    }
    return "";
  }
  const employerName=v=>v && !/(?:女士|先生|老师|同学|顾问|招聘者|经理|hr|人事)(?:[·•\s]|$)/i.test(v) ? v : "";
  const locationLike=v=>v.length<=80 && !/[|\/]|公司|基金|集团|招聘|研究员|分行|证券|银行/.test(v) &&
    (R.cityMatches(state.settings.city,v) || /^[\u3400-\u9fff]{2,9}市?[·•][^\s]+$/.test(v));
  function cardFields(node) {
    const footer=items(node,FOOT)[0];
    let area=valueIn(footer,FOOT_PLACE) || valueIn(node,".company-location,"+AREA);
    let company=employerName(valueIn(footer,FOOT_BRAND)) ||
      employerName(valueIn(node,".boss-info .boss-name,.job-card-footer .boss-name,"+COMPANY));
    if(footer && (!company || !area)) {
      // In the compact layout the last footer cell can be plain text.
      // Take the two local cells only, never the page title or city filter.
      const cells=Array.from(footer.children).filter(isVisible).filter(n=>label(n) || n.title);
      const right=cells.at(-1), left=cells[0];
      const place=reliableLabel(right);
      if(!area && right && !right.matches('a[href*="/gongsi/"],.boss-name,.company-name,.boss-info') &&
          (right!==left || company) && locationLike(place)) area=place;
      if(!company && left && right!==left && area && equal(area,place)) {
        const v=reliableLabel(left);
        if(v && v.length<=80 && !equal(v,area) && !/\d+年|薪|学历|经验|\/天|[·•]|职位|^\d+K$/.test(v)) {
          company=employerName(v);
        }
      }
    }
    if(!company && footer) {
      const logo=items(footer,'a[href*="/gongsi/"] img[alt],.company-logo img[alt]')[0];
      const alt=R.clean(logo?.getAttribute("alt")).replace(/\s*logo$/i,"");
      if(alt && !/^(公司|头像|logo|图标)$/i.test(alt)) company=employerName(alt);
    }
    return {area,company};
  }

  // Keep the original li.job-card-box a.job-name path. Never infer the city
  // from a company name, the page query or a neighboring card.
  function findJobCard(job) {
    const knownCard=job.closest("li.job-card-box,li.job-card-wrapper");
    if (knownCard) return knownCard;
    let current=job.closest(ROW);
    for(let depth=0;current && depth<5;depth++) {
      if(roleIds(current).size!==1) return null;
      const meta=cardFields(current);
      if(meta.company && meta.area) return current;
      current=current.parentElement?.closest(ROW);
    }
    return null;
  }
  function getJobs(role="") {
    const nodes=new Set(),out=[];
    const links=document.querySelectorAll('li.job-card-box a.job-name[href*="/job_detail/"],a.job-name[href*="/job_detail/"],.job-name a[href*="/job_detail/"],a.job-title[href*="/job_detail/"]');
    for(const link of links) {
      const id=R.jobId(link);
      if (!id || (role && id!==role) || link.closest(DETAIL+","+MODAL) || !isVisible(link)) continue;
      const node=findJobCard(link);
      if (!node || nodes.has(node) || only([...roleIds(node)])!==id) continue;
      nodes.add(node);
      const salary=first(node,WAGE);
      const {company,area}=cardFields(node);
      const j={id,title:reliableLabel(link),company,area,
        salary:/[\ue000-\uf8ff]/.test(salary)?"":salary,
        tags:items(node,".job-type,.tag-list li,.job-labels span,.job-tag li").map(label).join(" ").slice(0,250)};
      if (Object.values(j).some(x=>x.length>300 || /https?:\/\/|[\ue000-\uf8ff]/i.test(x))) continue;
      out.push({node,link,job:j});
    }
    return out;
  }
  function target(job) {
    const row=only(getJobs(job.id));
    return row && R.same(row.job,job) ? row : null;
  }
  function unavailable(node,detail=false) {
    for (const b of items(node,ACTIONS+",span,div")) {
      if(detail && !localOnly(node,b)) continue;
      const t=text(b);
      if (existingControl(b)) return "already";
      if (/^(职位已下线|职位已关闭|停止招聘|已停止招聘|职位已失效|招聘已结束)$/.test(t)) return "closed";
    }
    return "";
  }
  function scrollBox() {
    const firstCard=document.querySelector("li.job-card-box") || document.querySelector(ROW);
    let scrollContainer=firstCard?.parentElement;
    while(scrollContainer && scrollContainer!==document.body) {
      const style=getComputedStyle(scrollContainer);
      if(scrollContainer.scrollHeight>scrollContainer.clientHeight+10 && ["auto","scroll"].includes(style.overflowY)) {
        return scrollContainer;
      }
      scrollContainer=scrollContainer.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }
  function move(box,to) {
    if(box===document.scrollingElement || box===document.documentElement) {
      window.scrollTo({top:to,behavior:"instant"});
    } else {
      box.scrollTop=to;
      box.dispatchEvent(new Event("scroll",{bubbles:true}));
    }
  }
  async function keepBatch(run) {
    if(run.token && Date.now()-run.touched>15000) {
      await rpc("touch",{token:run.token});
      run.touched=Date.now();
    }
  }
  async function loadMoreJobs(run) {
    check(run);
    await keepBatch(run);
    check(run);
    const box=scrollBox();
    const end=Math.max(0,box.scrollHeight-box.clientHeight);
    const bottom=box.scrollTop>=end-3;
    const to=Math.min(end,box.scrollTop+Math.max(250,box.clientHeight*0.9));
    if(!Number.isFinite(to)) return false;
    const prior=box.scrollHeight;
    move(box,to);
    const fresh=()=>Array.from(document.querySelectorAll("a.job-name[href*='/job_detail/'],.job-name a[href*='/job_detail/'],a.job-title[href*='/job_detail/']")).some(a=>{
      const id=R.jobId(a);
      return id && !run.processed.has(id) && !a.closest(DETAIL+","+MODAL) && isVisible(a);
    });
    const arrived=await waitFor(run,()=>fresh() || box.scrollHeight>prior+5,bottom || to===end ? 2550 : 260,130);
    return !!arrived || (!bottom && to<end && box.scrollTop>=to-3);
  }

  // Only pair controls with the local header. The operation bar can be a
  // sibling of .job-detail-info. Never fall back to a page-wide button.
  const OUTER=".job-detail-box,.job-detail-panel,.job-detail-container,.job-detail-wrap,.job-detail-card,.job-detail-main,.job-detail";
  const HEAD=".job-detail-header,.job-detail-info,.job-header-info,.info-primary";
  const OPS=".job-detail-op,.job-detail-actions,.job-op,.job-actions,.job-btn-box";
  const IGNORE=".job-description,.job-sec-text,.job-detail-body,.job-detail-desc,.job-detail-section,.job-boss-info,.boss-info,.boss-card,.job-boss,.boss-detail,.job-detail-boss,.recruiter-info,.recommend-job-list,.job-recommend,.recommend-list,.related-jobs,.job-similar,.similar-jobs";
  const CHAT=/^立即沟通$/;
  const JOB_ATTR=["data-job-id","data-jobid","data-encrypt-job-id","data-encryptjobid"];
  const JOB_MARK=JOB_ATTR.map(k=>"["+k+"]").join(",");
  const LINK_JOB='a.job-name[href*="/job_detail/"],.job-name a[href*="/job_detail/"],a.job-title[href*="/job_detail/"]';
  const cleanTitle=v=>R.norm(v).replace(/[\u200b-\u200d\ufeff]/g,"");
  const exactTitle=(a,b)=>cleanTitle(a)===cleanTitle(b) && !!cleanTitle(a) && !/(?:…|\.{3})$/.test(a);
  const payKey=node=>{
    const pay=R.norm(first(node,WAGE)).replace(/[～~至—–]/g,"-");
    return pay.match(/[\d\ue000-\uf8ff.]+-[\d\ue000-\uf8ff.]+(?:k|元\/天)/)?.[0] || "";
  };
  const payType=pay=>!pay ? 0 : /[\ue000-\uf8ff]/.test(pay) ? 2 : /\d/.test(pay) ? 1 : 0;
  const placeKey=place=>R.norm(R.clean(place).replace(/^(工作地点|工作城市|工作地|城市)\s*[:：]\s*/,"")).replace(/^上海市/,"上海").replace(/[·•・\-—,]/g,"");
  function localOnly(root,n) {
    if(n.closest(MODAL+","+IGNORE)) return false;
    const ancestor=n.closest(ROW);
    return !ancestor || ancestor===root || root.contains(ancestor) && !ancestor.querySelector(LINK_JOB);
  }
  function companyKey(scope,detail=false) {
    const keys=new Set();
    for(const a of items(scope,'a[href*="/gongsi/"]')) {
      if(detail && !localOnly(scope,a)) continue;
      try {
        const url=new URL(a.getAttribute("href"),"https://www.zhipin.com/");
        if(url.origin==="https://www.zhipin.com" && /^\/gongsi\/[\w~-]+\.html$/.test(url.pathname)) keys.add(url.pathname);
      } catch { /* Invalid company links do not identify a job. */ }
    }
    return only([...keys]) || "";
  }
  function remember(run,cards) {
    for(const {job,node} of cards) {
      const group=cleanTitle(job.title);
      const known=run.twins.get(group) || new Map();
      if(node || !known.has(job.id)) known.set(job.id,{
        id:job.id,company:job.company,area:job.area,
        brand:node?companyKey(node):"",pay:node?payKey(node):R.norm(job.salary)
      });
      run.twins.set(group,known);
    }
  }
  function selectedRow(row) {
    let selected=false;
    for(const el of items(document,ACTIVE)) {
      if(el.closest(DETAIL+","+MODAL) || !(el.matches(ROW) || el.matches(LINK_JOB) ||
        el.matches(".job-info,.job-card-inner,.job-card-body") && el.closest(ROW))) continue;
      const links=el.matches(LINK_JOB)?[el]:items(el,LINK_JOB);
      if(!links.length) continue;
      if(links.some(a=>R.jobId(a)!==row.job.id || !row.node.contains(a))) return "other";
      selected=true;
    }
    return selected?"here":"none";
  }
  const staleHeaders=new WeakMap();
  const confirmedSwitch=new WeakMap();
  function detailRoots() {
    const roots=new Set();
    for (const n of items(document,DETAIL+",.job-detail,"+OPS)) {
      if(n.closest(ROW+","+MODAL+","+IGNORE)) continue;
      let root=n.closest(OUTER) || n;
      // Recommendations inside the detail body must not invalidate the header.
      if(items(root,"li.job-card-box,.job-card-wrap,.job-card-wrapper").some(el=>!el.closest(IGNORE))) {
        if(!n.matches(HEAD+","+OPS) || n.querySelector(ROW)) continue;
        root=n;
      }
      if (root===n && n.matches(HEAD+","+OPS)) {
        const parent=n.parentElement;
        if(parent && !parent.matches("body,html") && !parent.querySelector(ROW) &&
           items(parent,HEAD).length && items(parent,OPS).length) root=parent;
      }
      roots.add(root);
    }
    const all=[...roots];
    return all.filter(root=>!all.some(p=>p!==root && p.contains(root)));
  }
  function field(root,selectors) {
    for(const sel of selectors.split(",")) {
      const values=items(root,sel).filter(el=>localOnly(root,el)).map(reliableLabel).filter(v=>
        v && v.length<=160 && !/https?:\/\/|[\ue000-\uf8ff]/i.test(v));
      if(values.length) return values[0];
    }
    return "";
  }
  function headerPlace(root,head,cfg) {
    const placeSelectors=AREA+",.company-location,.job-detail-location,.job-info-address,.workplace,.location";
    const explicit=field(head,placeSelectors) || (head!==root && field(root,placeSelectors));
    if(explicit) return explicit;
    // Some headers use unclassed li/div elements with a leading map icon.
    // Look only at local metadata, never at city filters, a company address,
    // the description or a recruiter's profile.
    const places=new Set();
    const meta=".job-require,.job-requirements,.job-conditions,.job-condition,.job-info,.job-labels,.job-tags,.job-base-info,.job-attributes,.job-detail-labels,.job-detail-tags,.info-labels,.job-meta,.job-info-box";
    const zones=new Set(items(root,meta));
    if(head!==root || head.matches(HEAD)) zones.add(head);
    const header=head.closest(".job-detail-header");
    if(header && root.contains(header)) zones.add(header);
    for(const zone of zones) for(const el of items(zone,"span,li,em,p,div,b")) {
      if(!localOnly(root,el) || el.closest("button,a,"+OPS+",.company-info,.company-name,.job-name,.job-title,.job-address-box") ||
         Array.from(el.children).some(c=>c.matches("span,li,p,div,b,em") && !!label(c))) continue;
      const v=reliableLabel(el);
      if(v.length<=48 && R.cityMatches(cfg.city,v)) places.add(v);
    }
    return only([...places]) || "";
  }
  function jobIds(root) {
    const ids=new Set();
    for(const n of [root,...items(root,JOB_MARK+","+LINK)]) {
      if(n!==root && !localOnly(root,n)) continue;
      if(n.matches(LINK)) ids.add(R.jobId(n));
      for(const name of JOB_ATTR) {
        const value=n.getAttribute(name)?.trim();
        if(value) ids.add(value);
      }
    }
    return ids;
  }
  function panelData(root,cfg) {
    const heads=items(root,HEAD).filter(n=>localOnly(root,n) && field(n,TITLE));
    const head=heads.find(n=>n.matches(".job-detail-info")) || heads[0] || root;
    const title=field(head,".job-name-text,.job-name .name,.job-name a,"+TITLE);
    const distinct=new Set(heads.map(n=>cleanTitle(field(n,".job-name-text,.job-name .name,.job-name a,"+TITLE))).filter(Boolean));
    const company=field(head,COMPANY) || (head===root?"":field(root,".company-name,.job-company,.brand-name"));
    const city=headerPlace(root,head,cfg);
    const ids=jobIds(root);
    const pay=payKey(head),brand=companyKey(root,true);
    const buttons=controls(root,CHAT).filter(b=>localOnly(root,b));
    const done=unavailable(root,true);
    return {root,head,title,company,city,pay,brand,ids,buttons,done,conflict:distinct.size>1,
      signature:JSON.stringify([cleanTitle(title),R.norm(company),R.norm(city),pay,brand,[...ids].sort()])};
  }
  function panels(cfg) {
    return detailRoots().map(p=>panelData(p,cfg));
  }
  // A highlighted list item can change before its old sidebar has gone.
  // Do not treat a replacement button or a CSS class change as new details.
  function sidebarMatch(d,row,cfg,active,prior) {
    const j=row.job;
    const bound=d.ids.size===1 && d.ids.has(j.id);
    if(d.conflict) return "详情包含多个职位名";
    if(d.ids.size && !bound) return "详情职位编号不符";
    if(active==="other") return "页面选中了其他职位";
    if(d.title && cleanTitle(d.title)!==cleanTitle(j.title)) return "详情职位名不符";
    if(d.company && !equal(d.company,j.company)) return "详情公司不符";
    if(d.city && !R.cityMatches(cfg.city,d.city)) return "详情城市不符";
    const brand=companyKey(row.node);
    if(brand && d.brand && d.brand!==brand) return "详情公司不符";
    if(bound) return "";
    if(!d.title) return "未读到详情职位名";
    if(!exactTitle(d.title,j.title)) return "职位名被截断";
    // Remember a stale header across a check followed by a batch. Repeating
    // the same action does not make an unchanged old panel safe.
    const stamp=j.id+"|"+d.signature;
    if(prior?.some(p=>p.signature===d.signature && (p.root===d.root || p.buttons.some(b=>d.buttons.includes(b)))))
      staleHeaders.set(d.root,stamp);
    else if(staleHeaders.get(d.root)!==stamp) staleHeaders.delete(d.root);
    const sameBrand=!!brand && d.brand===brand;
    const pay=payKey(row.node);
    const samePay=payType(pay)>0 && pay===d.pay;
    const cityOK=!!d.city && R.cityMatches(cfg.city,d.city);
    if(active!=="here") {
      // For a layout without selection markers require a visible transition
      // from a different job, plus independent corroborating fields.
      const switched=prior?.some(p=>p.title && !equal(p.title,d.title)) &&
        prior.every(p=>!equal(p.title,d.title));
      const last=confirmedSwitch.get(d.root);
      const sameReceipt=d.done==="already" && last?.button && d.root.contains(last.button) &&
        isVisible(last.button) && EXISTING.test(compact(text(last.button)));
      const proven=last?.stamp===stamp && last.row===row.node && (last.button===d.buttons[0] || sameReceipt);
      if(!(cityOK && (sameBrand || samePay) && (switched || proven))) return "未确认卡片已选中";
    }
    if(!d.company && !sameBrand && !cityOK) return "未读到详情工作地";
    if(!d.company && !sameBrand && payType(pay)===1 && payType(d.pay)===1 && !samePay)
      return "卡片与详情薪资不一致";
    const known=state.task?.twins.get(cleanTitle(j.title));
    const candidates=new Map(known || []);
    for(const a of items(document,LINK_JOB)) {
      if(a.closest(DETAIL+","+MODAL) || !equal(reliableLabel(a),j.title)) continue;
      const id=R.jobId(a);
      if(!id || id===j.id) continue;
      const node=findJobCard(a);
      if(!node) return "同名岗位无法区分";
      candidates.set(id,{...cardFields(node),id,brand:companyKey(node),pay:payKey(node)});
    }
    for(const other of candidates.values()) {
      if(other.id===j.id) continue;
      if(d.company && other.company && !equal(other.company,j.company)) continue;
      if(sameBrand && other.brand && other.brand!==brand) continue;
      if(cityOK && placeKey(d.city)===placeKey(j.area) && other.area &&
        !placeKey(other.area).startsWith(placeKey(d.city)) && !placeKey(d.city).startsWith(placeKey(other.area))) continue;
      // Compare displayed wage tokens locally, without decoding or persisting
      // the site's custom font. A missing/indistinguishable wage proves nothing.
      if(cityOK && samePay && payType(other.pay)===payType(pay) && other.pay!==pay) continue;
      return "同名岗位无法区分";
    }
    if(staleHeaders.get(d.root)===stamp) return "右侧仍为上一条详情";
    if(active!=="here" && d.buttons.length===1) confirmedSwitch.set(d.root,{stamp,row:row.node,button:d.buttons[0]});
    return "";
  }
  function describeEntry(job,cfg) {
    const row=target(job);
    if(!row) return "列表中未找到原职位。";
    const status=({here:"卡片已选中",other:"选中其他卡片",none:"未读到选中标记"})[selectedRow(row)];
    const details=panels(cfg);
    return status+" · 详情 "+details.length+" · 立即沟通 "+details.reduce((n,d)=>n+d.buttons.length,0);
  }
  function locate(job,cfg,prior=null) {
    const row=target(job);
    if(!row) return {skip:"missing"};
    if(R.evaluateJob(row.job,cfg)) return {skip:"岗位变化"};
    const inline=controls(row.node,CHAT).filter(b=>!b.closest(MODAL+","+DETAIL) && enabled(b));
    const done=unavailable(row.node);
    if(done) return {skip:done};
    if(inline.length>1) return {problem:"卡片有多个沟通入口"};
    if(inline.length===1) {
      // A stale card may still say "立即沟通" while its bound detail has
      // already switched to an existing conversation.
      for(const d of panels(cfg)) {
        if(d.done && !sidebarMatch(d,row,cfg,selectedRow(row),prior)) return {skip:d.done};
      }
      const ids=jobIds(inline[0]);
      if(ids.size && only([...ids])!==job.id) return {problem:"卡片按钮职位编号不符"};
      return {button:inline[0],row,via:"卡片内入口"};
    }
    const details=panels(cfg);
    if(!details.length) return {problem:"未找到右侧详情"};
    const active=selectedRow(row);
    const matches=[];
    let problem="详情没有沟通入口";
    for(const d of details) {
      const why=sidebarMatch(d,row,cfg,active,prior);
      if(why) {problem=why;continue;}
      if(d.done) return {skip:d.done};
      if(R.salaryRejection(first(d.head,WAGE),cfg)) return {skip:"薪资"};
      if(d.buttons.length>1) return {problem:"详情有多个沟通入口"};
      if(!d.buttons.length) continue;
      if(!enabled(d.buttons[0])) {problem="沟通按钮不可用";continue;}
      matches.push({button:d.buttons[0],row,signature:d.signature,prior,
        via:d.ids.has(job.id)?"职位编号":active==="here"?"选中卡片与详情":"详情切换与岗位信息"});
    }
    if(matches.length>1) return {problem:"多个详情同时可用"};
    return matches[0] || {problem};
  }
  // Use the site's in-page card behavior. Cancel the default link navigation,
  // never remove target attributes or open a detail URL ourselves.
  function press(el) {
    const prevent=e=>e.preventDefault();
    el.addEventListener("click",prevent,{once:true});
    try { el.click(); }
    finally { el.removeEventListener("click",prevent); }
  }
  // Also handle confirmations without a dialog role or stable CSS class.
  // Identify the smallest visible box containing the exact heading, Stay
  // and Continue. Never search the whole page for a button to click.
  const SENT_TITLE=/^(?:您)?已(?:成功)?向BOSS发送(?:了)?消息[!。]?$/i;
  const STAY=/^留在此页$/;
  const CONTINUE=/^继续沟通$/;
  const cleanText=el=>compact(R.clean(el?.textContent));
  const NON_RECEIPT="script,style,template,noscript,textarea,[contenteditable=true],.job-description,.job-sec-text,.job-detail-desc,.job-detail-body,.job-list-box,.job-card-box,#boss-batch-contact-plus";
  function labelNodes(root,seed,pattern) {
    const matched=new Set();
    if(!root) return [];
    const walker=document.createTreeWalker(root,4); // SHOW_TEXT
    for(let t=walker.nextNode();t;t=walker.nextNode()) {
      if(!seed.test(t.nodeValue)) continue;
      let n=t.parentElement;
      if(!n || n.closest(NON_RECEIPT)) continue;
      // Accept text split into nested styling spans or separated by spaces.
      for(let i=0;n && n!==root && i<5;i++,n=n.parentElement) {
        const raw=n.textContent;
        if(raw.length>160) break;
        const v=compact(R.clean(raw));
        if(v.length>24) break;
        if(pattern.test(v) && isVisible(n)) {matched.add(n);break;}
      }
    }
    return [...matched];
  }
  function receiptBoxes() {
    const boxes=new Set();
    for(const stay of labelNodes(document.body,/留/,STAY)) {
      let box=stay.parentElement;
      for(let i=0;box && i<10;i++,box=box.parentElement) {
        if(box===document.body || box.matches("main,html,form,[role=main]") ||
            box.querySelector("li.job-card-box,.job-list-box,.job-detail-box,.job-detail-info,.job-description")) break;
        if(!isVisible(box)) continue;
        const v=cleanText(box);
        if(v.length>1500) break;
        if(!v.includes("继续沟通") || !RECEIVED.test(v)) continue;
        if(labelNodes(box,/已/,SENT_TITLE).length!==1 || !labelNodes(box,/继/,CONTINUE).length) continue;
        boxes.add(box);
        break;
      }
    }
    return [...boxes];
  }
  function stayControl(scope) {
    const leaf=only(labelNodes(scope,/留/,STAY));
    if(!leaf) return null;
    if(leaf.closest("[disabled],[aria-disabled=true],.disabled,.is-disabled")) return null;
    let button=leaf.closest(ACTIONS);
    if(!button || button===scope || !scope.contains(button)) {
      // Plain non-interactive text may sit inside a clickable div.
      button=getComputedStyle(leaf).pointerEvents==="none" ? leaf.parentElement : leaf;
    }
    if(!button || button===scope || !STAY.test(cleanText(button)) || !enabled(button) ||
       existingControl(button) || button.closest("[target=_blank],[download]")) return null;
    const link=button.closest("a[href]");
    if(link && !/^(?:#|javascript:\s*(?:void\s*\(\s*0\s*\))?\s*;?)?$/i.test(link.getAttribute("href").trim())) return null;
    return button;
  }
  const noticeNodes=()=>[...new Set([...items(document,NOTICES),...receiptBoxes()])];
  const capture=()=>new Map(noticeNodes().map(n=>[n,cleanText(n)]));
  const changed=before=>noticeNodes().filter(n=>!before.has(n) || before.get(n)!==cleanText(n));
  const blockingDialog=()=>items(document,MODAL).length>0 || receiptBoxes().length>0;
  function requireClearPage() {
    if(receiptBoxes().length) throw Error("页面仍显示发送成功。请先点「留在此页」，不要重复发送。");
    if (items(document,MODAL).length) throw Error("页面有未处理的弹窗，请先查看。");
  }
  const matchesReceipt=(el,j,required)=>{
    const title=first(el,".job-name,.job-title,.job-detail-name,[data-role=job-title]");
    const company=first(el,COMPANY);
    const ids=roleIds(el);
    const marker=el.getAttribute("data-job-id");
    // A small success box can be inside a job-tagged outer dialog. A
    // conflicting marker disqualifies it, but an ancestor alone never
    // authorizes sending an attachment.
    const owners=[el,...items(el,JOB_MARK)];
    const owner=el.parentElement?.closest(JOB_MARK);
    if(owner) owners.push(owner);
    if(owners.some(n=>JOB_ATTR.some(k=>n.getAttribute(k) && n.getAttribute(k)!==j.id))) return false;
    if ((title && !equal(title,j.title)) || (company && !equal(company,j.company)) ||
        (marker && marker!==j.id) || (ids.size && only([...ids])!==j.id)) return false;
    return !required || marker===j.id || ids.has(j.id) ||
      (!!company && equal(company,j.company) && equal(title || first(el,"h1,h2"),j.title));
  };
  function greeting(run,job,before,entry,dialogOnly=false) {
    const notices=changed(before).filter(n=>RECEIVED.test(cleanText(n)));
    if(notices.length) {
      const dialog=only(notices.filter(n=>notices.every(other=>other===n || n.contains(other))));
      // A modal may make the underlying list inert. In that case require
      // the original, still-attached and unchanged job link, not a new row.
      const row=entry.row;
      const masked=row.node.isConnected && row.node.contains(row.link) && R.jobId(row.link)===job.id &&
        row.node.closest("[inert],[aria-hidden=true]") && receiptBoxes().some(el=>el===dialog || dialog?.contains(el));
      if(!dialog || notices.some(n=>!matchesReceipt(n,job,false)) || !(target(job) || masked))
        throw Error("无法确定沟通回执对应的岗位。");
      return {dialog};
    }
    if(!dialogOnly && (!isVisible(entry.button) || EXISTING.test(compact(text(entry.button)))) &&
       locate(job,run.cfg,entry.prior)?.skip==="already") return {dialog:null};
    return null;
  }
  async function stayAfterGreeting(run,job,dialog,before) {
    if(!dialog) return;
    const result=await waitFor(run,()=>{
      if(!isVisible(dialog)) return {gone:true};
      // A header may mount before its footer. The two buttons can be
      // siblings of the node originally detected by the dialog selector.
      const layers=receiptBoxes().filter(n=>n===dialog || n.contains(dialog) || dialog.contains(n));
      if(layers.length>1) return null;
      const scope=layers[0] || dialog;
      if(!isVisible(scope) || before.get(scope)===cleanText(scope) ||
         !RECEIVED.test(cleanText(scope)) || !matchesReceipt(scope,job,false) ||
         !matchesReceipt(dialog,job,false)) return null;
      const words=cleanText(scope);
      if(BLOCK.test(words) || MANUAL.test(words) || LOGIN.test(words) ||
         scope.querySelector("input,select,textarea,[contenteditable=true]"))
        throw Error("消息已发送，弹窗还有需要你确认的内容。");
      const button=stayControl(scope);
      return button ? {button,scope} : null;
    },2000,100);
    if(result?.button) {
      check(run);
      if(!isVisible(result.scope) || !matchesReceipt(result.scope,job,false) ||
         stayControl(result.scope)!==result.button) return;
      press(result.button);
    }
  }

  function resumeButton(el,job) {
    if(!isVisible(el) || !matchesReceipt(el,job,true) || !RECEIVED.test(text(el)) || MANUAL.test(text(el)) ||
        el.querySelector('input[type=file],select,input[type=radio],input[type=checkbox]')) return null;
    const button=findControl(el,/^(发送附件简历|请求发送附件简历|发送简历|请求发送简历|确认发送附件简历)$/);
    if(!button || !enabled(button)) return null;
    if(!/附件简历|当前附件|\.pdf/i.test(text(el)) && !el.querySelector(".resume-attachment,.attachment-resume")) return null;
    return button;
  }
  async function maybeSendResume(run,job,dialog,result) {
    if (!run.cfg.attachment || !dialog) return;
    const button=resumeButton(dialog,job);
    if (!button || !target(job)) return;
    check(run);
    const grant=await rpc("file",{id:job.id,token:run.token});
    check(run);
    const before=capture();
    if (grant.id!==job.id || !Number.isFinite(grant.until) || !target(job) || resumeButton(dialog,job)!==button || grant.until<=Date.now()) return;
    result.status="fileUncertain";
    press(button);
    result.status=await waitFor(run,()=>{
      for (const el of changed(before)) {
        const t=text(el);
        if(!matchesReceipt(el,job,false)) continue;
        if(/已发送简历请求|简历请求已发送|已请求发送(?:附件)?简历|请求已发送/.test(t)) return "requested";
        if(/已(?:成功)?发送附件简历|附件简历已发送|简历发送成功/.test(t)) return "sent";
      }
      return null;
    },5500) || "fileUncertain";
    if(result.status==="fileUncertain") throw Error("已沟通，未收到明确附件回执。");
  }
  async function prepareJob(run,job) {
    check(run);
    if((run.mode==="selected" || run.mode==="probe") && !run.selected.some(j=>R.same(j,job)))
      throw Error("目标不在本批名单中。");
    if(!target(job) && run.mode!=="auto" && Number.isFinite(job.position)) {
      move(scrollBox(),job.position);
      await waitFor(run,()=>target(job),1200);
    }
    const picked=target(job);
    if(!picked) return {skip:"missing"};
    requireClearPage();
    const current=locate(job,run.cfg);
    if(current.skip || current.button) return current;
    const element=picked.link;
    if(!enabled(element) || element.closest("button,.op-btn-chat,.btn-startchat,.btn-chat,[role=button]") || /沟通|招呼|发送|申请|投递|简历/.test(text(element))) return {problem:"卡片无法展开"};
    element.scrollIntoView({block:"nearest",behavior:"instant"});
    check(run);
    if(target(job)?.link!==element) return {skip:"missing"};
    // A selected card can have a completed header before its action bar
    // mounts. Re-selecting it would restart the wait or mark it as stale.
    const chosen=selectedRow(picked);
    const waiting=chosen==="here" &&
      ["详情没有沟通入口","沟通按钮不可用","同名岗位无法区分"].includes(current.problem);
    const prior=waiting ? null : panels(run.cfg);
    const previousCard=chosen==="other" && only(items(document,"li.job-card-box").filter(n=>n.matches(ACTIVE)));
    const start=Date.now();
    let cardFallback=previousCard && previousCard!==picked.node && prior?.length===1 &&
      prior[0].title && !equal(prior[0].title,job.title) && picked.node.matches("li.job-card-box");
    // The preview can only select a card. No claim, contact or attachment
    // operation is reachable here.
    if(!waiting) press(element);
    await waitFor(run,()=>false,260,90);
    let last=null;
    const stable=await waitFor(run,()=>{
      requireClearPage();
      const next=locate(job,run.cfg,prior);
      // Some listings reserve the title anchor for navigation and handle
      // selection on the row. Try that row once only if neither the old
      // selection nor its detail has moved. Never retry a contact click.
      if(cardFallback) {
        if(!next.problem || !previousCard.isConnected || !previousCard.matches(ACTIVE) ||
           picked.node.matches(ACTIVE) || target(job)?.node!==picked.node) cardFallback=false;
        else if(Date.now()-start>=1100) {
          cardFallback=false;
          const live=only(panels(run.cfg));
          if(live?.root===prior[0].root && live.signature===prior[0].signature &&
             enabled(picked.node) && !picked.node.closest("a,button,[role=button],[role=link]") &&
             !controls(picked.node,/沟通|招呼|投递|发送|申请/).length) {
            check(run);
            press(picked.node);
            last=null;
            return null;
          }
        }
      }
      const previous=last;
      last=next;
      if(next.skip && next.skip!=="missing" && previous?.skip===next.skip) return next;
      if(next.problem==="同名岗位无法区分" && previous?.problem===next.problem) return next;
      if(!next.button || previous?.button!==next.button || previous.signature!==next.signature ||
         previous.row.node!==next.row.node) return null;
      return next;
    },4800,150);
    if(stable) return stable;
    if(last?.skip) return last;
    return {problem:last?.problem || "沟通入口仍在变化"};
  }
  function noteProblem(run,job,why) {
    const label="无法确认 · "+why;
    if(run.mode==="selected") state.issues.set(job.id,label);
    if(why==="同名岗位无法区分" || why==="沟通按钮不可用" || why==="卡片无法展开") run.misses=0;
    else run.misses++;
    if(run.misses>=3) {
      skip(run,label);
      throw Error("连续 3 项未确认入口，已停止。可在名单中勾选岗位并检查首项。");
    }
    return label;
  }
  async function processJob(run,job) {
    await keepBatch(run);
    const entry=await prepareJob(run,job);
    check(run);
    if(entry.problem) return noteProblem(run,job,entry.problem);
    run.misses=0;
    if(entry.skip) return entry.skip;
    requireClearPage();
    check(run);

    const grant=await rpc("claim",{job,token:run.token});
    if(grant.duplicate) return "重复";
    let clicked=false;
    const result={status:"uncertain"};
    try {
      check(run);
      const ready=locate(job,run.cfg,entry.prior);
      // BOSS can switch to an existing chat while the worker reserves a
      // slot. Return it through cancelBeforeClick and move on without a send.
      if(ready?.skip==="already" && !blockingDialog()) return "already";
      if (!ready?.button || ready.button!==entry.button || ready.row.node!==entry.row.node || ready.signature!==entry.signature ||
          blockingDialog()) throw Error("岗位或沟通入口已改变，未点击。");
      const before=capture();
      if(grant.id!==job.id || !Number.isFinite(grant.until) || grant.until<=Date.now()) throw Error("本次确认已过期，未点击。");
      if(existingControl(ready.button)) return "already";
      if(!CHAT.test(text(ready.button))) throw Error("按钮已改变，未点击。");
      clicked=true;
      state.seen.add(job.id);
      run.attempted++;
      press(ready.button);
      let receipt=await waitFor(run,()=>greeting(run,job,before,entry),7500);
      if(!receipt) throw Error("已点击，未收到明确回执。请查看「记录」，不要重复发送。");
      result.status="greeted";
      ui.status("BOSS 已确认本次沟通。请留在职位列表。");
      if(!receipt.dialog) receipt=await waitFor(run,()=>greeting(run,job,before,entry,true),1700) || receipt;
      await maybeSendResume(run,job,receipt.dialog,result);
      check(run);
      await stayAfterGreeting(run,job,receipt.dialog,before);
    } finally {
      if (clicked) {
        if(result.status!=="uncertain") run.contacted++;
        if(result.status==="sent") run.sent++;
        if(result.status==="requested") run.requested++;
        if(result.status==="uncertain" || result.status==="fileUncertain") run.uncertain++;
      }
      const info=await rpc(clicked?"result":"cancelBeforeClick",{token:run.token,id:job.id,status:result.status});
      state.today=info.today;
      ui.counters(info.today,run.cfg.daily);
    }
    await waitFor(run,()=>!blockingDialog(),2000);
    if (blockingDialog()) throw Error("沟通已记录。请选「留在此页」或关闭弹窗，无需点「继续沟通」。");
    // Let the list and its receipt settle. Stopping interrupts this wait.
    await waitFor(run,()=>false,650,100);
    return "";
  }

  const ui=globalThis.BBCPanel({
    action: name=>void action(name),
    change: ()=>void saveChange(),
    tab: name=>{
      if (state.running || state.plan || state.pending) return;
      ui.tab(name);
      if(name==="history") void refresh();
    },
    select:(id,checked)=>{
      if(state.running || state.pending || state.plan) return;
      if(id===null) state.chosen=new Set(checked?state.list.filter(j=>!state.previous.has(j.id)).map(j=>j.id):[]);
      else if(checked && !state.previous.has(id)) state.chosen.add(id);
      else state.chosen.delete(id);
      ui.selection(state.chosen);
    }
  });
  // These are existing conversations reported by BOSS, not attempts by
  // this extension. Keep the distinction local to the current results.
  function markPrevious(id) {
    state.previous.add(id);
    state.chosen.delete(id);
    state.issues.delete(id);
  }
  function roster() {
    state.list=state.list.filter(j=>!state.seen.has(j.id));
    state.chosen=new Set(state.list.filter(j=>state.chosen.has(j.id) && !state.previous.has(j.id)).map(j=>j.id));
    ui.roster(state.list,state.chosen,state.issues,state.previous);
  }
  function clearList() {
    state.list=[];
    state.issues.clear();
    state.chosen.clear();
    roster();
  }
  function snapshot(info) {
    state.seen=new Set(info.seen);
    state.today=info.today;
    state.history=info.history;
    ui.history(info.history,info.lastRun);
    ui.counters(state.today,state.settings.daily);
    roster();
  }
  function setSettings(cfg) {
    if (["city","keywords","blockedJobKeywords","blockedCompanyKeywords","minDailySalary","minMonthlySalaryK"]
      .some(k=>cfg[k]!==state.settings[k])) clearList();
    state.settings=cfg;
    ui.counters(state.today,cfg.daily);
  }
  async function saveChange() {
    try {
      if (!state.ready || state.running || state.plan) return;
      const cfg=ui.read();
      setSettings(cfg);
      const info=await rpc("save",{settings:cfg});
      if(!state.running && !state.plan && state.settings===cfg) {
        snapshot(info);
        ui.status("偏好已存到本机。先看名单不会发消息。");
      }
    } catch (e) { ui.status(e.message,"warn"); }
  }
  async function refresh(initial=false) {
    try {
      const info=await rpc("read");
      if(state.running) return;
      if(initial) {
        setSettings(info.settings);
        ui.settings(info.settings);
        state.ready=true;
        ui.ready();
        ui.status("先看名单只读取岗位。自动模式确认后会向下加载并联系招聘方。");
      }
      snapshot(info);
    } catch(e){ui.status(e.message,"warn");}
  }
  const skipName=reason=>({already:"此前已沟通",closed:"已关闭",missing:"未在本页找到"})[reason] || reason;
  const skip=(run,reason)=>{
    const name=skipName(reason);
    run.skips.set(name,1+(run.skips.get(name)||0));
  };
  const skipText=run=>{
    const summary=[...run.skips].map(([k,v])=>k+" "+v);
    const missing=[...run.missing].map(([k,v])=>k+" "+v);
    return (summary.length?"\n略过 · "+summary.join(" / "):"")+
      (missing.length?"\n未读到 · "+missing.join(" / "):"");
  };
  function report(run) {
    if(run.mode==="scan") return "找到 "+state.list.length+" 个相关岗位，未发消息。"+skipText(run);
    return "本批新沟通 "+run.contacted+" · 已发附件 "+run.sent+" · 已发请求 "+run.requested+
      (run.uncertain?" · 待核实 "+run.uncertain:"")+skipText(run);
  }
  function progress(run,company="") {
    ui.status(run.mode==="scan" ? "查找中 · 已找到 "+state.list.length+" / "+run.limit+"，未发消息" :
      "本批已尝试 "+run.attempted+" / "+run.limit+" · 新沟通 "+run.contacted+
      (run.skips.has(skipName("already"))?" · 已跳过旧会话 "+run.skips.get(skipName("already")):"")+
      (company?"\n"+company:""));
  }
  async function handle(run,j) {
    check(run);
    if(state.seen.has(j.id)) return skip(run,"重复");
    if(state.previous.has(j.id)) return skip(run,"already");
    const rejectedReason=R.evaluateJob(j,run.cfg);
    if(rejectedReason) {
      if(rejectedReason==="字段不全") {
        for (const [key,name] of [["title","职位名"],["company","公司名"],["area","工作地"]]) {
          if(!R.clean(j[key])) run.missing.set(name,(run.missing.get(name)||0)+1);
        }
      }
      return skip(run,rejectedReason);
    }
    if(run.mode==="scan") {
      state.list.push(j);
      progress(run);
      return;
    }
    progress(run,j.company+" · "+j.title);
    state.issues.delete(j.id);
    const why=await processJob(run,j);
    if(why) {
      skip(run,why);
      if(why==="already") markPrevious(j.id);
      else if(run.mode==="selected") state.issues.set(j.id,skipName(why));
    }
    progress(run);
  }
  async function runBatch(run) {
    const room=()=>run.mode==="scan" ? state.list.length<run.limit : run.attempted<run.limit;
    if(run.mode==="selected") {
      remember(run,getJobs());
      remember(run,state.list.map(job=>({job})));
      for(const job of run.selected) {
        check(run);
        if (!room()) break;
        await handle(run,job);
      }
      return;
    }
    let moves=0;
    while(room()) {
      check(run);
      let cards=getJobs();
      if (cards.some(r=>!r.job.company || !r.job.area) && !cards.some(r=>r.job.company && r.job.area)) {
        // The title often appears before the footer during virtual scrolling.
        await waitFor(run,()=>false,300,100);
        cards=getJobs();
      }
      if (!cards.length && !run.processed.size) {
        const links=items(document,LINK).filter(a=>!a.closest(DETAIL+","+MODAL));
        const rows=items(document,ROW).filter(n=>n.querySelector(LINK));
        throw Error(links.length
          ? "看到 "+links.length+" 个职位链接、"+rows.length+" 个候选区块，未能识别唯一的职位卡片。未点击。"
          : "未看到职位链接。请确认 BOSS 搜索结果已加载且有可见的职位列表。");
      }
      remember(run,cards);
      const counts=new Map();
      for(const {job} of cards) counts.set(job.id,(counts.get(job.id)||0)+1);
      const position=scrollBox().scrollTop || 0;
      for(const {node,job} of cards) {
        if(!room()) return;
        if(run.processed.has(job.id)) continue;
        if (run.processed.size && run.processed.size%25===0) await run.activity.sleep(0);
        check(run);
        run.processed.add(job.id);
        if(counts.get(job.id)>1) {skip(run,"编号重复");continue;}
        if(!isVisible(node)) continue;
        const why=unavailable(node);
        if(why) {
          if(why==="already") markPrevious(job.id);
          skip(run,why);
          continue;
        }
        await handle(run,{...job,position});
      }
      if (!room()) break;
      if(run.processed.size>=10 && run.skips.get("字段不全")===run.processed.size) {
        run.reason="本页缺少必要信息，已停止向下加载。";
        break;
      }
      if(++moves>120) {run.reason="已达到本轮滚动上限。";break;}
      ui.status("正在往下找 · 已查看 "+run.processed.size+" 个职位");
      if(!await loadMoreJobs(run)) {run.reason="当前列表没有更多新卡片。";break;}
    }
  }
  async function start(plan) {
    const run={
      ...plan,token:"",limit:plan.cfg.count,processed:new Set(),aborted:false,touched:Date.now(),
      skips:new Map(),missing:new Map(),twins:new Map(),misses:0,attempted:0,contacted:0,sent:0,requested:0,uncertain:0,reason:""
    };
    run.activity=globalThis.BBCActivity.track(run,rpc);
    state.running=true;
    state.task=run;
    state.plan=null;
    ui.tab(run.mode==="selected" || run.mode==="probe"?"list":"prefs");
    ui.running(true,run.mode);
    let failure="";
    try {
      check(run);
      if(run.mode==="scan") clearList();
      if(run.mode==="probe") {
        const job=run.selected[0];
        remember(run,getJobs());
        remember(run,state.list.map(job=>({job})));
        state.issues.delete(job.id);
        ui.status("正在检查所选首项，不发消息。\n"+job.company+" · "+job.title);
        const result=await prepareJob(run,job);
        check(run);
        const previous=result.skip==="already";
        run.probeOK=!!result.button || previous;
        const why=result.button ? "首项可以发起新沟通 · "+result.via :
          previous ? "此前已沟通，已取消勾选。无需点「继续沟通」。" :
          result.skip ? skipName(result.skip) : "无法确认 · "+result.problem;
        if(previous) markPrevious(job.id);
        else if(!run.probeOK) state.issues.set(job.id,why);
        run.probeText=why+"\n"+job.company+" · "+job.title+(result.problem?"\n"+describeEntry(job,run.cfg):"");
        return;
      }
      if(run.mode!=="scan") {
        const info=await rpc("begin",{mode:run.mode,activity:run.activity.info(),settings:run.cfg,jobs:run.selected});
        run.token=info.token;
        run.limit=info.limit;
        state.seen=new Set(info.seen);
      }
      progress(run);
      await runBatch(run);
    } catch(e) {
      failure=e.message || "页面没有正常响应。";
    } finally {
      const activity=run.activity.finish(failure || (run.aborted?"已手动停止。":""));
      try {snapshot(run.token?await rpc("end",{token:run.token,activity}):await rpc("read"));}
      catch(e){failure=failure || e.message;}
      state.running=false;
      state.task=null;
      ui.running(false);
      if(nowKey()!==run.key || state.viewKey!==run.key) {
        clearList();
        ui.tab("prefs");
        failure="职位列表已切换，请在新列表重新开始。";
      } else if(run.mode==="scan" || run.mode==="probe") ui.tab("list");
      else if(run.mode==="selected" && state.list.length) ui.tab("list");
      else ui.tab("history");
      const prefix=failure ? (run.aborted?(run.manualStop || "已停止。"):"已停止 · "+failure) :
        (run.reason || "本批完成。");
      if(run.mode==="probe") {
        ui.status((failure ? prefix : run.probeText)+"\n仅检查首项，插件未发消息，不占额度。",
          failure || !run.probeOK ? "warn" : "ok");
      } else {
        const uncertain=run.mode!=="scan" && [...run.skips.keys()].some(k=>k.startsWith("无法确认"));
        ui.status(prefix+"\n"+report(run),failure || uncertain?"warn":"ok");
      }
    }
  }

  function resetIfChanged() {
    const key=nowKey();
    if(key===state.viewKey) return;
    state.viewKey=key;
    state.previous.clear();
    ui.visible(!!key);
    if(state.task) state.task.aborted=true;
    state.plan=null;
    clearList();
    ui.tab("prefs");
    ui.status("列表已变更，已清空旧名单。不会自动恢复任务。","warn");
  }
  async function action(name) {
    if(name==="stop") {
      if(state.task) {
        state.task.aborted=true;
        ui.status(["probe","scan"].includes(state.task.mode)?"正在停止，未发消息。":"正在停止，已发出的操作无法撤回。","warn");
      }
      return;
    }
    if(state.pending || state.running || !state.ready) return;
    resetIfChanged();
    if(!state.viewKey) return;
    if(name==="back") {
      ui.tab(state.plan?.mode==="selected"?"list":"prefs");
      state.plan=null;
      ui.status("已取消，未发消息。");
      return;
    }
    if(name==="confirm") {
      if(!state.plan || state.plan.key!==nowKey()) return;
      const plan=state.plan;
      state.plan=null;
      await start(plan);
      return;
    }
    if(state.plan || !["selected","scan","auto","probe"].includes(name)) return;
    state.pending=true;
    try {
      const key=nowKey();
      const cfg=ui.read();
      setSettings(cfg);
      snapshot(await rpc("save",{settings:cfg}));
      if(key!==nowKey()) throw Error("列表已变化，请重新开始。");
      const selected=(name==="selected" || name==="probe") ? state.list.filter(j=>state.chosen.has(j.id)) : [];
      const plan={mode:name,key,cfg,selected};
      if(name==="probe") {
        if(!selected.length) throw Error("请先勾选要检查的岗位。");
        await start({...plan,selected:selected.slice(0,1)});
        return;
      }
      if(name==="scan") {
        await start(plan);
        return;
      }
      const room=Math.min(cfg.count,cfg.daily-state.today);
      if(room<1) throw Error("今天已达到每日上限。可继续只看名单。");
      if(name==="selected" && !selected.length) throw Error("请先勾选本批岗位。");
      if(selected.length>room) throw Error("本批最多 "+room+" 个，请减少勾选或调整本批数量和每日上限。");
      const reason=hasRiskPrompt(true);
      if(reason) throw Error(reason);
      requireClearPage();
      const line=name==="selected"
        ? "仅沟通所选 "+selected.length+" 个岗位"
        : "自动查找并沟通，最多 "+room+" 个";
      const detail=name==="selected" ?
        selected.slice(0,5).map(j=>j.company+" · "+j.title).join("\n")+
        (selected.length>5?"\n另有 "+(selected.length-5)+" 个所选岗位":"")+"\n缺席的岗位跳过，不替补。" :
        "将从当前列表往下找，不限于已勾选的名单。\n"+cfg.city+" · "+cfg.keywords;
      ui.confirm(line,detail,cfg.attachment);
      ui.status("今日已尝试 "+state.today+" / "+cfg.daily+"。未点击确认前不会发送。");
      state.plan=plan;
    } catch(e) {
      ui.status(e.message,"warn");
    } finally {
      state.pending=false;
    }
  }

  // Native BOSS clicks belong to the user. Do not block the site's own
  // navigation or run the rest of a batch behind a manually opened chat.
  document.addEventListener("click",event=>{
    if(!event.isTrusted || (!state.task && !state.plan)) return;
    const button=event.target?.closest?.(ACTIONS) || event.target;
    if(!button?.closest || !(CHAT.test(text(button)) || existingControl(button))) return;
    if(!button.closest(ROW+","+DETAIL+","+OPS+","+MODAL) &&
       !receiptBoxes().some(box=>box.contains(button))) return;
    const line="你点了 BOSS 的沟通按钮，插件已停止。请先查看「记录」，避免重复沟通。";
    if(state.task) {
      state.task.manualStop=line;
      state.task.aborted=true;
    }
    if(state.plan) {
      ui.tab(state.plan.mode==="selected"?"list":"prefs");
      state.plan=null;
    }
    ui.status(line,"warn");
  },{capture:true,passive:true});
  window.addEventListener("pagehide",()=>{
    if(state.task) state.task.aborted=true;
    state.plan=null;
    if(ui.page()==="confirm") ui.tab("prefs");
  });
  window.addEventListener("popstate",resetIfChanged);
  window.addEventListener("focus",()=>{
    resetIfChanged();
    if(!state.running && !state.plan && state.ready && state.viewKey) void refresh();
  });
  // SPA navigation only. This is a local URL check, with no network work.
  setInterval(resetIfChanged,1100);
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(message?.scope!=="bbc-panel" || message.op!=="show" || sender.id!==chrome.runtime.id) return false;
    resetIfChanged();
    if(state.viewKey) {
      ui.visible(true);
      ui.unfold();
    }
    reply({shown:!!state.viewKey});
    return false;
  });
  void refresh(true);
})();
