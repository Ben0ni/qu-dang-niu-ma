import {role} from "./harness.mjs";
export function popup(opts={}) {
  return ({btn,document,detail,log,n,location,list,create})=>{
    if(opts.transition)btn.textContent="继续沟通";
    function show() {
      const el=create("div");
      el.className=opts.name || "local-greeting-example";
      if(opts.id)el.setAttribute("data-job-id",opts.id);
      if(opts.hide)el.setAttribute("hidden","");
      if(opts.mask)list.setAttribute("aria-hidden","true");
      el.innerHTML='<div class="panel-example"><i class="close-example"></i><div class="prompt-example"><h3>'+(opts.heading||"已向BOSS发送消息")+'</h3></div>'+
       '<div class="greeting-example"><p>模拟的打招呼内容。</p><em>如需修改打招呼内容，请在【消息通知-设置招呼语】页面修改</em></div><div class="bar-example"></div></div>';
      const bar=el.querySelector(".bar-example");
      const close=()=>{log.stays++;if(!opts.stuck)el.remove();if(opts.mask)list.removeAttribute("aria-hidden");};
      const next=()=>{log.continued.push(n);log.nav++;location.href="https://www.zhipin.com/web/geek/chat";};
      function buttons(){
        bar.innerHTML=opts.buttons || '<div class="stay-action"><span>留在此页</span></div><div class="chat-action"><span>继续沟通</span></div>';
        for(const target of bar.querySelectorAll(".stay-action"))target.onclick=close;
        for(const target of bar.querySelectorAll(".chat-action"))target.onclick=next;
      }
      if(opts.delayButtons)setTimeout(buttons,opts.delayButtons);else buttons();
      if(opts.place==="description")detail.querySelector(".job-detail-body").append(el);
      else document.body.append(el);
      if(opts.onShow)opts.onShow({document,btn,el,bar,n,log,detail});
    }
    if(opts.delay)setTimeout(show,opts.delay);else show();
  };
}
