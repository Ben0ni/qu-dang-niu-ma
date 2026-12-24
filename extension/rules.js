// Local criteria shared by the existing list reader and the quota guard.
(() => {
  "use strict";

  const defaults = Object.freeze({
    city: "上海",
    keywords: "量化研究，量化投研，量化投资研究，量化策略研究，股票量化，多因子，指数增强，指增，因子研究，Quantitative Researcher，Quant Researcher",
    count: 10,
    daily: 100,
    attachment: true,
    blockedJobKeywords: "",
    blockedCompanyKeywords: "",
    minDailySalary: 0,
    minMonthlySalaryK: 0,
  });
  const parseKeywords = value => String(value || "").split(/[,，、;；\n]/)
    .map(s => s.trim()).filter(Boolean);
  const clean = s => String(s || "").normalize("NFKC").replace(/\s+/g," ").trim();
  const norm = s => clean(s).toLowerCase().replace(/\s+/g,"");
  const JOB = /^[A-Za-z0-9_~-]{8,100}$/;
  function jobId(a) {
    if (!a || a.hasAttribute("download")) return "";
    try {
      const u = new URL(a.getAttribute("href"), "https://www.zhipin.com/");
      const id = /^\/job_detail\/([^/]+)\.html$/.exec(u.pathname)?.[1];
      return u.origin === "https://www.zhipin.com" && !u.username && !u.password &&
        id && JOB.test(id) ? id : "";
    } catch { return ""; }
  }
  // Liepin distinguishes headhunter and employer listings even when the
  // numeric portion is the same. Never persist a link or tracking string.
  const LP=/^lp:([1-8]):([1-9][0-9]{5,15})$/;
  const lpOrigin="https://www.liepin.com";
  function lpURL(href) {
    try {
      const u=new URL(href,lpOrigin);
      return u.origin===lpOrigin && !u.username && !u.password ? u : null;
    } catch {return null;}
  }
  // /job/19XXXXXXXX.shtml and the corresponding employer card expose
  // the same numeric ID in different formats. Never strip a headhunter ID.
  function lpNumber(kind,value) {
    const num=String(value || "");
    return kind==="2" && /^19[1-9]\d{7}$/.test(num)?num.slice(2):num;
  }
  function lpId(href) {
    const u=lpURL(href);
    const m=u && /^\/(a|job)\/([1-9][0-9]{5,15})\.shtml$/.exec(u.pathname);
    if(!m) return "";
    const kind=m[1]==="a"?"1":"2";
    const id="lp:"+kind+":"+lpNumber(kind,m[2]);
    return lpHref(id)===u.origin+u.pathname ? id : "";
  }
  function lpHref(id) {
    const m=LP.exec(id);
    if(!m) return "";
    if(m[1]==="1") return lpOrigin+"/a/"+m[2]+".shtml";
    if(m[1]==="2" && m[2].length===8) return lpOrigin+"/job/19"+m[2]+".shtml";
    return "";
  }
  function lpList(href) {
    if(!/^https:\/\//i.test(href)) return "";
    const u=lpURL(href);
    if(!u || !/^\/(?:city-[a-z0-9-]+\/)?(?:zhaopin|zp[a-z0-9]{3,64})\/?$/.test(u.pathname)) return "";
    // A split-view selection changes the detail, not the query.
    const fields=["key","keyword","dq","city","dqs","industry","salary","salaryCode",
      "workYearCode","pubTime","jobKind","compScale","compKind","compStage",
      "eduLevel","jobType","sortFlag","currentPage","page","district","comp"];
    return JSON.stringify(["liepin",u.pathname,...fields.map(k=>u.searchParams.getAll(k))]);
  }
  const validId=(id,site)=>typeof id==="string" && (site==="liepin"?LP:JOB).test(id);
  function listKey(href) {
    try {
      const u = new URL(href);
      if (u.origin !== "https://www.zhipin.com" || u.username || u.password ||
          !/^\/web\/geek\/(jobs?|search|recommend)\/?$/.test(u.pathname)) return "";
      const keys = ["query","city","keyword","position","areaBusiness","industry","experience","degree","salary","scale","stage","jobType","district"];
      return JSON.stringify([u.pathname,...keys.map(k=>u.searchParams.get(k))]);
    } catch { return ""; }
  }
  function config(raw) {
    const out = {...defaults};
    for (const k of ["city","keywords","blockedJobKeywords","blockedCompanyKeywords"]) {
      out[k] = String(raw[k] ?? defaults[k]).trim();
      if (out[k].length > (k === "city" ? 24 : 500)) throw Error("城市或关键词太长，请缩短。");
    }
    if (!out.city || parseKeywords(out.city).length !== 1 || /[，,、;；/|]/.test(out.city) || /^(全国|不限|所有城市|市)$/.test(out.city)) throw Error("请填写一个工作城市。");
    if (!parseKeywords(out.keywords).length) throw Error("请至少填写一个职位关键词。");
    out.count=Number(raw.count ?? defaults.count);
    if (!Number.isInteger(out.count) || out.count<1 || out.count>100)
      throw Error("本批数量应为 1 到 100 的整数。");
    // A day's allowance can span several separately confirmed batches.
    const daily=raw.daily ?? defaults.daily;
    out.daily=Number(daily);
    if (!["string","number"].includes(typeof daily) || !Number.isSafeInteger(out.daily) || out.daily<1)
      throw Error("每日上限请填写正整数，例如 300。");
    for (const k of ["minDailySalary","minMonthlySalaryK"]) {
      const n=Number(raw[k] || 0);
      if (!Number.isFinite(n) || n<0 || n>100000) throw Error("最低薪资填写非负数字，0 表示不限。");
      out[k]=n;
    }
    out.attachment = (raw.attachment ?? defaults.attachment) === true;
    return out;
  }

  // Older Liepin settings did not have this preference. Only a new, explicit
  // per-batch confirmation can authorize the additional chat action.
  function lpConfig(raw={}) {
    return {...config({...raw,attachment:false}),chatFallback:raw.chatFallback===undefined || raw.chatFallback===true};
  }
  // Only a job's own stated place counts. A search keyword or company address
  // is not evidence of a work location.
  function cityMatches(city, area) {
    const c=norm(city).replace(/市$/,"");
    let a=clean(area).toLowerCase().replace(/^(工作地点|工作城市|工作地|城市)\s*[:：]\s*/,"");
    if (!a || !c || /[\/、|;]|全国|多地|不限城市/.test(a)) return false;
    if (c==="上海" && /^shanghai(?:,\s*(?:china|cn))?$/i.test(a)) return true;
    const parts=a.split(/[·•・\-—,\s]+/).filter(Boolean);
    if (!parts.length || parts.slice(1).some(x => /^(北京|天津|重庆|广州|深圳|南京|杭州|成都|苏州|上海)市?$/.test(x) && norm(x).replace(/市$/,"")!==c)) return false;
    if (parts[0] === c || parts[0] === c+"市") return true;
    if (c === "上海" && /^上海市?(浦东新区|黄浦区|徐汇区|长宁区|静安区|普陀区|虹口区|杨浦区|闵行区|宝山区|嘉定区|金山区|松江区|青浦区|奉贤区|崇明区)/.test(parts[0])) return true;
    return false;
  }
  function parseSalary(s) {
    const v = clean(s).replace(/[～~至—]/g,"-");
    const d = v.match(/(\d{2,5})\s*-\s*\d+\s*元\s*\/\s*天/);
    if (d) return {type:"daily",min:Number(d[1])};
    const m = v.match(/(\d+(?:\.\d+)?)\s*-\s*\d+(?:\.\d+)?\s*K/i);
    return m ? {type:"monthly",min:Number(m[1])} : null;
  }
  function salaryRejection(pay, cfg) {
    const wage=parseSalary(pay);
    return !!wage && wage.min < (wage.type==="daily" ? cfg.minDailySalary : cfg.minMonthlySalaryK);
  }
  function evaluateJob(j, cfg) {
    if (!j || !(validId(j.id,"boss") || validId(j.id,"liepin")) || !clean(j.title) || !clean(j.company) || !clean(j.area)) return "字段不全";
    if (!cityMatches(cfg.city,j.area)) return "城市";
    const has = (v,words) => parseKeywords(words).some(k=>norm(v).includes(norm(k)));
    if (!has(j.title,cfg.keywords) && !has(j.tags,cfg.keywords)) return "关键词";
    if (has(j.title,cfg.blockedJobKeywords) || has(j.company,cfg.blockedCompanyKeywords)) return "排除词";
    if (salaryRejection(j.salary,cfg)) return "薪资";
    return "";
  }
  function same(a,b) {
    return !!a && !!b && ["id","title","company","area"].every(k =>
      k === "id" ? a.id===b.id : norm(a[k])===norm(b[k]));
  }
  function dateKey(date = new Date()) {
    return [date.getFullYear(),date.getMonth()+1,date.getDate()].join("-");
  }
  const labels=Object.freeze({
    uncertain:"沟通待核实",greeted:"已打招呼",sent:"附件已发",requested:"已请求发简历",fileUncertain:"已沟通 · 附件待核实",
    applied:"已投递",applyUncertain:"投递待核实",lpChatStarted:"已发起沟通 · 消息未确认",lpGreeted:"已打招呼",lpChatUncertain:"沟通待核实",
    already:"已沟通过",closed:"职位已关闭",
  });
  globalThis.BBCRules=Object.freeze({defaults,parseKeywords,clean,norm,jobId,listKey,lpList,lpId,lpNumber,lpHref,validId,config,lpConfig,cityMatches,
    salaryRejection,evaluateJob,same,dateKey,labels,jobPattern:JOB});
})();
