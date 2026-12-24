// All Liepin reads are scoped to a visible search card, the currently bound
// job header or a new application receipt. Never inspect chat or résumé text.
(() => {
  "use strict";
  const R=globalThis.BBCRules;
  const LIST="#lp-search-job-list,.job-list-box,#lp-search-job-box .left-list-box,.content-left-section .left-list-box";
  const CARD=".jobCardPcContainer,.job-card-pc-container,.search-job-card";
  const DIALOG='[role=dialog],[role=alertdialog],.ant-modal,.ant-modal-content,.ant-modal-wrap,.ant-im-modal,.ant-im-modal-wrap,.ant-im-drawer-content,.batch-apply-pop-wrap,[data-testid="application-success-dialog"]';
  const EXCLUDE=".love-job-container,.hot-job-container,.recommend-job-list,.batch-apply-pop-job-list,.batch-apply-pop-job-card,aside,"+DIALOG;
  const DETAIL="#search-job-detail,.search-job-detail-card";
  const CHAT=/^(?:聊一聊|继续聊|立即沟通|继续沟通|在线沟通|立即聊)$/;
  const OLD_CHAT=/^(?:继续聊|继续沟通|已沟通|已打招呼|已发起沟通)$/;
  const CHAT_ACK=/^(?:已成功打招呼|打招呼成功|已打招呼|招呼已发送|打招呼消息已发送|已向对方发送消息|消息发送成功)[!。]?$/;
  // Liepin renders its conversation and contact list as separate portals.
  const IM_MODAL=".im-ui-basic-chat-modal";
  const IM_CONTACT="#im-basic-contact,.im-ui-contact-list-wrapper";
  const IM_PARTS=IM_MODAL+","+IM_CONTACT+",.im-ui-basic-chat-wrapper,.im-ui-chat-container,.im-ui-chat-list,.im-ui-chat-input";
  const CHAT_UI=IM_PARTS+",.chat-container,.im-container,.im-chat,.chat-window,.chat-record,[data-testid=chat-window]";
  const NOTICE=".ant-message-notice,.ant-notification-notice,.ant-message-success,.ant-im-message-notice,.ant-im-notification-notice,[role=alert]";
  const PRIVATE=CHAT_UI+",.resume-content,.resume-preview,[contenteditable=true],textarea";
  const APPLY=/^(?:投简历|投递简历|立即投递)$/;
  const DONE=/^(?:已投递|简历已投递|已申请|已投简历)$/;
  const PAID=/优先投递|置顶投递|金卡投递|付费投递|开通会员|开通金卡|购买权益/;
  const ATS=/网申|跳转申请|官网申请|外部申请/;
  const CLOSED=/^(?:停止招聘|招聘已结束|已下线|已关闭|该?职位已(?:暂停招聘|下线|关闭|失效))$/;
  const LOGIN=/请先登录|登录后(?:投递|查看|继续)|扫码登录|验证码登录|登录\/注册/;
  const BLOCK=/验证码|安全验证|访问异常|请完成验证|访问受限|操作(?:过于)?频繁|访问(?:过于)?频繁|滑动验证|滑块验证|(?:今日|投递|申请|简历|沟通|开聊|聊天|打招呼).{0,24}(?:上限|限制|次数已用完)|账号(?:存在风险|已被限制)/;
  const MANUAL=/选择.{0,8}简历|更换简历|完善简历|补充信息|确认投递|提交申请|开通金卡|付费|购买权益|交换联系方式|上传简历|填写问卷/;
  const text=n=>R.clean(n?.innerText || n?.textContent);
  const compact=n=>R.norm(text(n)).replace(/[\u200b-\u200d\ufeff]/g,"");
  const eq=(a,b)=>!!a && R.norm(a)===R.norm(b);
  const visible=n=>{
    if(!n?.isConnected || n.closest("[hidden],[inert],[aria-hidden=true],.ant-im-drawer-content-wrapper-hidden")) return false;
    // The IM portal may retain an empty, full-size wrap after destroyOnClose.
    if(n.matches(".im-ui-basic-chat-wrapper") && !n.hasChildNodes()) return false;
    const rect=n.getBoundingClientRect();
    if(!rect.width || !rect.height) return false;
    for(let el=n;el;el=el.parentElement){
      const css=getComputedStyle(el);
      if(css.display==="none" || css.visibility==="hidden" || css.visibility==="collapse" || css.opacity==="0") return false;
    }
    return true;
  };
  const all=(scope,sel)=>scope ? [...scope.querySelectorAll(sel)].filter(visible) : [];
  const one=nodes=>nodes.length===1 ? nodes[0] : null;
  const first=(scope,sel)=>all(scope,sel)[0];
  const label=(scope,sel)=>text(first(scope,sel));
  const inactive=n=>!visible(n) || !!n.closest('form,[disabled],[aria-disabled="true"],.disabled,.is-disabled,.ant-btn-disabled,.ant-btn-loading,.ant-im-btn-disabled,.ant-im-btn-loading,[aria-busy=true],[download],[target="_blank"]') ||
    getComputedStyle(n).pointerEvents==="none" || n.hasAttribute("formaction");
  const disabled=n=>inactive(n) || !!n.querySelector('input,select,textarea,[role=checkbox],a,button');
  const nav=n=>{
    const href=(n.getAttribute("href") || "").trim();
    return !!href && !/^(?:#|javascript:\s*void\s*\(\s*0\s*\)\s*;?)$/i.test(href);
  };
  const safeButton=n=>!!n && !disabled(n) && !nav(n) && !n.closest(EXCLUDE) &&
    !/chat|favor|share|gold|vip|priority|batch|ats|link/i.test(n.getAttribute("data-selector")||"") &&
    ["title","aria-label"].every(attr=>!n.getAttribute(attr)||R.norm(n.getAttribute(attr))===compact(n));

  // A single new-chat button is permitted only in the job header. No
  // recruiter avatars, old conversations or page-wide send controls.
  const newChat=n=>!!n && !disabled(n) && !nav(n) && !n.closest(EXCLUDE) &&
    compact(n)==="聊一聊" && ["title","aria-label"].every(k=>!n.getAttribute(k) || R.norm(n.getAttribute(k))==="聊一聊") &&
    (n.getAttribute("data-selector")==="chat-chat" || (n.matches("button") && !n.hasAttribute("data-selector")));
  const inChat=n=>n.closest(CHAT_UI) || n.querySelector(CHAT_UI);
  function risk(sending=false,afterChat=false) {
    if(first(document,'.geetest_panel,.captcha-wrap,.verify-box,.security-check,iframe[src*="captcha"],iframe[src*="verify"]')) return "猎聘要求安全验证。";
    if(first(document,'.login-modal,.login-dialog,.login-content,iframe[src*="/login"]')) return "请先在猎聘登录。";
    if(!afterChat && first(document,IM_PARTS)) return "请先收起已打开的猎聘聊天窗和「我的沟通」。";
    if(afterChat && first(document,'.im-ui-basic-chat-modal input[type=file],.im-ui-basic-chat-modal [data-selector="resume-select"],.im-ui-basic-chat-modal .resume-preview,.im-ui-basic-chat-modal .resume-content'))
      return "猎聘聊天窗内出现简历选择或预览，请自行确认。";
    if(sending && all(document,"#header-quick-menu-login,.header-quick-menu-not-login a,header .login-btn")
      .some(n=>/^(?:登录|登录\/注册|登录注册|注册\/登录)$/.test(compact(n)))) return "请先在猎聘登录。";
    for(const n of all(document,DIALOG+","+NOTICE+",.error-page,.risk-tip")){
      // Treat an open chat or résumé picker as a blocker without reading
      // conversation text, filenames, document contents or form values.
      if(afterChat && inChat(n)) {
        // Ignore messages inside the conversation, never a second decision
        // dialog (including one nested in the chat or the contact list).
        if(n.matches(DIALOG) && (n.matches('[role=alertdialog]') ||
           n.parentElement?.closest(".im-ui-chat-container,.im-ui-contact-list-wrapper,.chat-window")))
          return "猎聘聊天窗内另有弹窗，请自行处理。";
        continue;
      }
      if(n.closest(PRIVATE) || n.querySelector(PRIVATE)) return "请先关闭猎聘聊天或简历面板。";
      if(n.querySelector('input[type="file"],[data-selector="resume-select"]')) return "猎聘要求选择简历，请自行确认。";
      const t=compact(n);
      if(/开聊提醒|已屏蔽|解除屏蔽|发送失败|沟通失败|网络错误|操作失败|请求失败|暂时不能沟通|暂无法沟通|聊天功能正在初始化/.test(t)) return "猎聘提示沟通或操作受限，请查看站内提示。";
      if(LOGIN.test(t)) return "请先在猎聘登录。";
      if(BLOCK.test(t)) return "猎聘提示验证、访问限制或投递和沟通上限。";
      if(MANUAL.test(t) && !n.querySelector("#application-success-title")) return "猎聘要求选择简历、付费或补充信息，请自行确认。";
      if(n.matches(DIALOG) && (afterChat || !n.querySelector("#application-success-title"))) return "请先处理猎聘弹窗。";
    }
    return "";
  }
  function clear(sending=false) {
    const why=risk(sending);
    if(why) throw Error(why);
    // A transient success toast does not obstruct the next job. Snapshot
    // notices before each click so a stale success can never be re-used.
    if(first(document,DIALOG+",#application-success-title")) throw Error("请先处理上一次猎聘弹窗或等待提示消失。");
  }
  function identity(node,link) {
    const ids=new Set(), numbers=new Set(), kinds=new Set();
    for(const n of [node,link].filter(Boolean)){
      // The split layout has no anchor. Read only its public kind and job ID.
      const m=/(?:^|&)cid=([1-8])_([1-9]\d{5,15})(?:&|$)/.exec(n.getAttribute("data-tlg-scm") || "");
      if(m) ids.add("lp:"+m[1]+":"+m[2]);
      for(const k of ["data-job-id","data-jobid","data-jobId"]) if(n.getAttribute(k)) numbers.add(n.getAttribute(k));
      for(const k of ["data-job-kind","data-jobkind","data-jobKind"]) if(n.getAttribute(k)) kinds.add(n.getAttribute(k));
    }
    if(link){
      if(link.hasAttribute("download")) return "";
      const id=R.lpId(link.getAttribute("href"));
      if(!id) return "";
      ids.add(id);
    }
    for(const id of ids){
      const [,kind,num]=id.split(":");
      numbers.add(num);kinds.add(kind);
    }
    if(kinds.size!==1) return "";
    const kind=[...kinds][0];
    const values=new Set([...numbers].map(v=>R.lpNumber(kind,v)));
    if(values.size!==1) return "";
    const id="lp:"+kind+":"+[...values][0];
    return R.validId(id,"liepin") ? id : "";
  }
  const companySel='[data-nick="job-detail-company-info"]';
  const price=/^(?:薪资)?(?:面议|[\d.,]+(?:[-~至—][\d.,]+)?\s*(?:k|万|元)(?:·\d+薪|\/[天日月年])?)$/i;
  function readCard(node) {
    const split=node.matches(".search-job-card") || !!node.closest("#lp-search-job-list");
    const links=all(node,'a[data-nick="job-detail-job-info"],.jobDetailBox a[href*=".shtml"],.job-detail-box a[href*=".shtml"],a[href*="/job/"],a[href*="/a/"]');
    if(links.length>1 || node.querySelector(CARD)) return {node,reason:"卡片不唯一"};
    const link=links[0],id=identity(node,link);
    if(!id) return {node,reason:"缺职位编号"};
    if(id.startsWith("lp:7:") || all(node,"span").some(n=>/^(校招网申|马上网申|立即网申)$/.test(compact(n)))) return {node,reason:"网申"};
    const info=first(node,companySel), head=first(node,".jobTitleBox,.job-title-box");
    const header=split?node.firstElementChild:head?.parentElement;
    let title=label(head,".ellipsis-1,[title]") || label(header,"[title],.job-title,.job-name");
    const companyText=info?.lastElementChild;
    const fallback=companyText && info.children.length>1 && visible(companyText) && !companyText.children.length ?
      text(companyText) : "";
    const company=label(node,".companyName,.company-name") || label(info,"[title]") || R.clean(info?.getAttribute("title")) ||
      (fallback.length>=2 && !/^(?:招聘者|企业|公司|HR|顾问|猎头)$/i.test(fallback)?fallback:"");
    let area=label(node,".job-dq-box .ellipsis-1,.job-dq-box,.job-area,.job-location");
    if(!area && head) area=text(all(head,".ellipsis-1")[1]);
    if(!area && info && visible(info.nextElementSibling)) area=text(info.nextElementSibling);
    area=area.replace(/^[【\[]\s*|\s*[】\]]$/g,"");
    const salary=label(node,".job-salary,.salary") || text(all(header,"span").find(n=>price.test(text(n))));
    const labels=split ? [...node.children].filter(n=>n!==header && !n.querySelector(companySel) && !n.contains(info || header) && visible(n))
      : all(node,".job-labels-box,.job-tags,.job-labels");
    if(!split && !labels.length && link && link.children.length>1) labels.push(link.children[1]);
    const tags=labels.flatMap(n=>all(n,"span")).filter(n=>!n.closest("button,a[role=button]")).map(text).join(" ").slice(0,250);
    if(!title || !company || !area) return {node,reason:!title?"缺职位名":!company?"缺公司名":"缺工作地"};
    if([title,company,area,salary,tags].some(x=>x.length>300 || /https?:\/\/|[\ue000-\uf8ff]/i.test(x)) ||
       [title,company].some(x=>/(?:…|\.{3})$/.test(x))) return {node,reason:"字段不完整"};
    return {node,job:{id,title,company,area,salary,tags},split,link};
  }
  function cards(target="") {
    const roots=all(document,LIST).filter(n=>!n.closest(EXCLUDE+","+DETAIL) && n.querySelector(CARD));
    const lists=roots.filter(n=>!roots.some(m=>m!==n&&n.contains(m)));
    if(lists.length>1) throw Error("有多个猎聘职位列表，请保留一组搜索结果。");
    if(!lists.length) return [];
    // Revalidate only the targeted card on each step. The initial pass still
    // reads the whole list. Never trust a cached element or list position.
    let nodes;
    if(target && R.validId(target,"liepin")){
      const [,kind,num]=target.split(":");
      const keys=[num];
      if(kind==="2") keys.push("19"+num);
      const attrs=keys.flatMap(k=>['[data-tlg-scm*="cid='+kind+'_'+k+'"]','[data-job-id="'+k+'"]',
        '[data-jobid="'+k+'"]','a[href*="/job/'+k+'.shtml"]','a[href*="/a/'+k+'.shtml"]']);
      nodes=[...new Set([...lists[0].querySelectorAll(attrs.join(","))].map(n=>n.closest(CARD)).filter(Boolean))].filter(visible);
    } else nodes=all(lists[0],CARD);
    return nodes.filter(n=>!n.closest(EXCLUDE+","+DETAIL) && !n.parentElement?.closest(CARD)).map(readCard);
  }
  function sameCard(a,b) {
    return R.same(a,b) && R.norm(a.salary)===R.norm(b.salary) && R.norm(a.tags)===R.norm(b.tags);
  }
  const statuses={chat:"仅聊天",chatted:"已沟通过",changed:"入口已变化",ats:"网申",paid:"付费或优先投递",already:"已投递",closed:"职位已关闭",
    missing:"无直接投递入口",different:"岗位已变化",disabled:"入口不可用",ambiguous:"入口不唯一",loading:"详情未就绪"};
  const fail=outcome=>({outcome});
  function ownId(n,job) {
    const [,kind,id]=job.id.split(":");
    const track=/(?:^|&)cid=([1-8])_([1-9]\d{5,15})(?:&|$)/.exec(n.getAttribute("data-tlg-scm") || "");
    if(track && (track[1]!==kind || R.lpNumber(kind,track[2])!==id)) return false;
    return ["data-job-id","data-jobid","data-jobId"].every(k=>!n.getAttribute(k) || R.lpNumber(kind,n.getAttribute(k))===id) &&
      ["data-job-kind","data-jobkind","data-jobKind"].every(k=>!n.getAttribute(k) || n.getAttribute(k)===kind);
  }
  function inspect(area,job) {
    if(!area || !visible(area) || !ownId(area,job)) return fail("different");
    const buttons=all(area,"button,a").filter(n=>!n.closest(EXCLUDE+",.job-intro-container,.job-description,.recruiter-container,form"));
    const has=re=>buttons.some(n=>re.test(compact(n)));
    if(buttons.some(n=>!ownId(n,job))) return fail("different");
    const done=buttons.filter(n=>DONE.test(compact(n)));
    if(done.length) return {outcome:"already",area,done:one(done)};
    if(has(CLOSED)) return fail("closed");
    if(has(ATS)) return fail("ats");
    if(has(PAID)) return fail("paid");
    const active=buttons.filter(n=>APPLY.test(compact(n)));
    if(!active.length){
      const existing=buttons.filter(n=>OLD_CHAT.test(compact(n)));
      if(existing.length) return {outcome:"chatted",area,done:one(existing)};
      const choices=buttons.filter(n=>compact(n)==="聊一聊");
      if(choices.length>1) return fail("ambiguous");
      if(choices.length===1) {
        const button=choices[0];
        if(!newChat(button)) return fail("disabled");
        return {outcome:"chat",area,button,action:"chat"};
      }
      return fail("missing");
    }
    if(active.length!==1) return fail("ambiguous");
    if(!safeButton(active[0]) || (active[0].hasAttribute("data-selector") &&
        active[0].getAttribute("data-selector")!=="apply-job")) return fail("disabled");
    return {outcome:"ready",area,button:active[0],action:"apply"};
  }
  function inspectSplit(job,cfg) {
    const scope=one(all(document,DETAIL).filter(n=>!n.closest(EXCLUDE)));
    if(!scope || !scope.getAttribute("data-job-id") || !scope.getAttribute("data-job-kind") || !ownId(scope,job)) return fail("different");
    if(scope.getAttribute("data-status")!=="ready" || first(scope,'[aria-busy=true],[data-testid^="detail-loading"]')) return fail("loading");
    if(first(scope,'[data-testid="detail-expired"]')) return fail("closed");
    const ready=one(all(scope,'[data-testid="detail-ready"]'));
    const heading=first(ready,"h2");
    if(!heading || !eq(text(heading),job.title)) return fail("different");
    const top=ready.firstElementChild;
    if(!top?.contains(heading)) return fail("different");
    const meta=top.children[1]?.firstElementChild;
    const place=label(ready,".job-area,.job-location,.job-properties span") || label(meta,"span");
    if(place && !R.cityMatches(cfg.city,place)) return fail("different");
    let area=heading.parentElement;
    while(area && area!==ready && !area.querySelector("button,a")) area=area.parentElement;
    if(!area || area===ready || !top.contains(area)) return fail("missing");
    return inspect(area,job);
  }
  function inspectDetail(job) {
    if(R.lpId(location.href)!==job.id) return fail("different");
    if(first(document,".stop-apply-header,.job-expired-container")) return fail("closed");
    const box=one(all(document,".job-apply-container").filter(n=>!n.closest(EXCLUDE)));
    if(!box) return fail("loading");
    const title=label(box,".name-box .name,.job-apply-content h1");
    const area=label(box,".job-properties span,.job-area");
    const company=label(document,".company-info-container .company-card .name");
    if(!ownId(box,job) || !eq(title,job.title) || !eq(area,job.area) || (company && !eq(company,job.company))) return fail("different");
    const choices=all(box,".job-apply-operate .apply-box");
    if(!choices.length) {
      const chat=all(document,'.recruiter-container [data-selector="chat-chat"],.recruiter-container .btn-chat')
        .some(n=>CHAT.test(compact(n)));
      return fail(chat?"chat":"missing");
    }
    return choices.length===1?inspect(choices[0],job):fail("ambiguous");
  }
  function click(bound) {
    clear(true);
    const chat=bound?.action==="chat";
    if(!bound?.button || !bound.area?.contains(bound.button) ||
        (chat ? bound.outcome!=="chat" || !newChat(bound.button) :
          bound.outcome!=="ready" || !safeButton(bound.button) || !APPLY.test(compact(bound.button)))) throw Error("猎聘入口已变化。");
    // clear(true) rules out any pre-existing visible IM panel. The receipt
    // watcher owns at most the one new pair observed after this exact click.
    const watch={dismissed:false,receipt:false,chat,background:document.visibilityState==="hidden",startedAt:Date.now(),oldNotices:new Set(all(document,NOTICE))};
    bound.button.click();
    return watch;
  }
  function closeIcon(n) {
    return n?.children.length===1 &&
      n.firstElementChild.matches('span[role=img][aria-label="close"]') &&
      !!n.firstElementChild.querySelector('svg[data-icon="close"]');
  }
  // Liepin's drawer can render its default close icon as a second button
  // *inside* the actual close button. Approve only this exact icon, and
  // click the outer header control. Job/submit controls still reject nesting.
  function drawerClose(drawer,list) {
    if(!drawer || !list || !drawer.contains(list)) return null;
    const close=one(all(drawer,".ant-im-drawer-header button.ant-im-drawer-close"));
    if(!close || list.contains(close) || inactive(close) || nav(close) ||
        close.closest("a,form,[contenteditable=true]") || close.hasAttribute("form") ||
        (close.hasAttribute("type") && close.getAttribute("type")!=="button")) return null;
    const label=close.getAttribute("aria-label");
    if(label && !/^(?:close|关闭|收起)$/i.test(label)) return null;
    if(close.querySelector('[role=button],[contenteditable=true],[data-selector],iframe') ||
       close.hasAttribute("data-selector")) return null;
    if(!disabled(close)) return (label || closeIcon(close)) ? close : null;
    const icon=close.firstElementChild;
    if(!label || !close.parentElement?.matches(".ant-im-drawer-header-title") ||
        close.children.length!==1 || !icon?.matches('button[type=button].ant-im-btn.ant-im-btn-icon-only.ant-im-teno-btn') ||
        disabled(icon) || nav(icon) || !closeIcon(icon) || icon.hasAttribute("form") ||
        icon.hasAttribute("data-selector") || icon.hasAttribute("contenteditable") ||
        ["title","aria-label"].some(k=>icon.hasAttribute(k) && !/^(?:close|关闭|收起)$/i.test(icon.getAttribute(k))))
      return null;
    return close;
  }
  // Read only metadata from the two fixed header rows. The first row is
  // the recruiter, the second is the vacancy. Never search the message list.
  function nativeChat(job) {
    const modals=all(document,IM_MODAL);
    const lists=all(document,".im-ui-contact-list-wrapper");
    const owners=all(document,"#im-basic-contact");
    const bad=reason=>({reason});
    if(modals.length>1 || lists.length>1 || owners.length>1)
      return bad("检测到多个猎聘会话，请自行核对。");
    const modal=modals[0],list=lists[0],owner=owners[0];
    const drawer=list?.closest(".ant-im-drawer-content,[role=dialog]") ||
      owner?.closest(".ant-im-drawer-content,[role=dialog]") || owner;
    if(drawer && owner && !drawer.contains(owner) && !owner.contains(drawer))
      return bad("猎聘沟通列表已切换，未自动收起。");
    if(drawer && !ownId(drawer,job)) return bad("猎聘沟通列表中的职位已变化，未自动收起。");
    const state={modal,drawer,listX:drawerClose(drawer,list)};
    if(!modal) return state;
    const box=one(all(modal,".im-ui-chat-container"));
    if(!box || !modal.closest(".im-ui-basic-chat-wrapper,.im-ui-chat-modal-container") ||
       !first(box,".im-ui-chat-list,.im-ui-chat-input")) return state;
    const head=box.firstElementChild;
    if(!head || head.matches(".im-ui-chat-list,.im-ui-chat-input")) return state;
    const user=head.firstElementChild,bar=head.children[1];
    if(!bar || !visible(bar)) return state;
    const name=bar.firstElementChild?.firstElementChild?.getAttribute("title");
    const company=bar.children[1]?.firstElementChild?.firstElementChild?.getAttribute("title");
    if(!name) return state;
    if(!eq(name,job.title) || (company && !eq(company,job.company)) ||
        [modal,box,head,bar].some(n=>!ownId(n,job)))
      return bad("聊天窗中的职位与本次岗位不一致，请自行核对。");
    state.matches=true;
    state.company=!!company;
    // Without the drawer, Liepin uses a DIV wrapping its close icon in
    // the top bar. Its CSS module class changes from build to build.
    const x=user?.lastElementChild;
    if(user?.children.length===2 && x?.matches("div") && closeIcon(x) &&
       !x.closest("a,button,form,[contenteditable=true]") && !disabled(x) && !nav(x))
      state.chatX=x;
    return state;
  }
  const chatStatus=(watch,reason="")=>({outcome:watch.greeted?"lpGreeted":"lpChatStarted",reason});
  function needClose(watch,im,extra=false) {
    let why;
    if(watch.goneAt) why="聊天窗口收起后又出现。";
    else if(extra) why="另有聊天弹窗仍在，未自动关闭。";
    else if(watch.closedAt) why=im.drawer && !im.modal ? "聊天窗已收起，「我的沟通」列表仍在。" :
      im.drawer ? "已点「我的沟通」的关闭按钮，窗口仍在。" : "已点关闭，聊天窗仍在。";
    else if(!im.modal && im.drawer) why="只检测到「我的沟通」，未确认对应会话。";
    else if(!im.matches || !watch.matched) why="未核对到聊天窗顶部的职位信息。";
    else if(im.drawer && !im.listX) why="未识别到「我的沟通」标题栏的关闭按钮。";
    else if(!im.drawer && !im.chatX) why="未识别到聊天窗顶部的关闭按钮。";
    else why="等待聊天窗加载超时。";
    return chatStatus(watch,why+"请收起后核对剩余名单。");
  }
  const blocked=reason=>({outcome:"blocked",reason});

  // Active only inside the receipt poll for a single confirmed chat click.
  // Wait through lazy loading and closing transitions. Each identified
  // control can be clicked at most once, never on a replacement window.
  function settleChat(watch,boundNow,job) {
    const now=Date.now(),elapsed=now-watch.startedAt;
    const im=nativeChat(job);
    if(im.reason) return blocked(im.reason);
    if((watch.modal && im.modal && watch.modal!==im.modal) ||
       (watch.drawer && im.drawer && watch.drawer!==im.drawer))
      return blocked("猎聘会话发生切换，已保留当前窗口。");
    const live=!!first(document,IM_PARTS);
    const extra=all(document,DIALOG).some(n=>inChat(n) &&
      ![im.modal,im.drawer].some(p=>p && (n===p || n.contains(p))));
    if(im.modal) watch.modal=im.modal;
    if(im.drawer) watch.drawer=im.drawer;
    if(im.matches && (im.company || boundNow || watch.greeted)) {
      watch.matched=true;
      if(im.drawer) watch.pairedDrawer=im.drawer;
    }
    if(!watch.matched && !boundNow && !watch.greeted) {
      watch.changedAt=0;
      return fail("waiting");
    }
    watch.changedAt ||= now;
    if(now-watch.changedAt<650) return fail("waiting");
    if(extra && (!live || elapsed>=(watch.background?6000:4000))) return needClose(watch,im,true);
    if(!live && !extra){
      if(watch.closedAt){
        watch.goneAt ||= now;
        if(now-watch.goneAt<320) return fail("waiting");
      } else {
        // On a cold start the button can change before the IM bundle
        // mounts its portals. Do not move to another job in that gap.
        const lazy=document.querySelector(".im-ui-chat-modal-container,.im-ui-basic-entry");
        if(elapsed<(watch.background ? (lazy?6000:2400) : (lazy?4000:1350))) return fail("waiting");
      }
      return chatStatus(watch);
    }
    // Background polling can take a second per observation, including
    // separate observations for the job, header, close button and removal.
    const openLimit=watch.background?12000:5500,closeLimit=watch.background?6000:2600;
    if(watch.goneAt || (watch.closedAt ? now-watch.closedAt>closeLimit : elapsed>=openLimit))
      return needClose(watch,im,extra);
    // A transition can remove the conversation before the paired drawer.
    // Never dismiss a list that appeared on its own or replaced the original.
    const pairedOnly=!im.modal && im.drawer && im.drawer===watch.pairedDrawer;
    if(!extra && watch.matched && (im.matches || pairedOnly)) {
      watch.readyAt ||= now;
      if(now-watch.readyAt<350) return fail("waiting");
      if(!watch.closedAt && im.drawer && im.listX) {
        watch.closedAt=now;
        im.listX.click();
      } else if(!im.drawer && im.chatX && !watch.chatClosed &&
          (!watch.closedAt || now-watch.closedAt>=600)){
        watch.closedAt ||= now;
        watch.chatClosed=true;
        im.chatX.click();
      }
    }
    return fail("waiting");
  }
  // "继续聊" or a matching new window proves a conversation opened, not
  // that a greeting was delivered. A message bubble is not a receipt.
  function chatReceipt(watch,bound,job) {
    const why=risk(true,true);
    if(why) return blocked(why);
    const boundNow=bound.outcome==="chatted" && bound.done && OLD_CHAT.test(compact(bound.done));
    const sameHeader=boundNow || (bound.outcome==="chat" && bound.button);
    if(!sameHeader) {
      if(watch.closedAt || watch.matched) return blocked("职位页已经切换，请自行核对猎聘消息。");
      watch.changedAt=0;
      return fail("waiting");
    }
    const notice=all(document,NOTICE).some(n=>!watch.oldNotices.has(n) && !inChat(n) &&
      !n.closest(PRIVATE) && !n.querySelector(PRIVATE) && ownId(n,job) &&
      (boundNow || n.hasAttribute("data-job-id") || n.hasAttribute("data-jobid")) && CHAT_ACK.test(compact(n)));
    if(notice || (boundNow && compact(bound.done)==="已打招呼")) watch.greeted=true;
    return settleChat(watch,boundNow,job);
  }
  // Never treat "聊天成功", a generic toast, or a page navigation as delivery.
  function receipt(watch,bound,job) {
    if(watch.chat) return chatReceipt(watch,bound,job);
    const why=risk(true);
    if(why) return {outcome:"blocked",reason:why};
    const popups=all(document,'[data-testid="application-success-dialog"],.batch-apply-pop-wrap');
    if(popups.length) {
      const popup=one(popups),dialog=one(all(popup,'[role=dialog]'));
      const heading=one(all(dialog,"#application-success-title"));
      if(!dialog || !heading || compact(heading)!=="投递成功" || !ownId(popup,job) || !ownId(dialog,job) ||
         !["ready","already"].includes(bound.outcome)) return fail("unknown");
      watch.receipt=true;
      const stay=one(all(dialog,'button[data-testid="continue-browse-btn"]'));
      if(!watch.dismissed && stay && !disabled(stay) && compact(stay)==="继续浏览" &&
         !stay.closest(".batch-apply-pop-job-list,.batch-apply-pop-job-card") && !nav(stay)) {
        watch.dismissed=true;
        stay.click();
      }
      return {outcome:"waiting",received:true};
    }
    if(first(document,DIALOG+",#application-success-title")) return fail("unknown");
    if(watch.receipt) return fail("applied");
    if(bound.outcome==="already" && bound.done && /^(?:已投递|已投简历|简历已投递)$/.test(compact(bound.done))) {
      watch.changedAt ||= Date.now();
      if(Date.now()-watch.changedAt>=650) return fail("applied");
    } else watch.changedAt=0;
    return fail("waiting");
  }
  globalThis.LPDOM=Object.freeze({visible,all,one,first,text,compact,risk,clear,cards,sameCard,inspect,
    inspectSplit,inspectDetail,click,receipt,statuses,readCard,LIST,CARD,DETAIL,EXCLUDE,IM_PARTS});
})();
