import { chromium } from "playwright";
const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
const pages=[]; for(const c of b.contexts()) for(const p of c.pages()) pages.push(p);
const page = pages.find(p=>p.url().includes("fiverr.com"));
await page.waitForTimeout(1500);
const f = await page.evaluate(()=>{
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  const out=[];
  document.querySelectorAll("input,textarea,select").forEach(e=>{
    if(!vis(e))return;
    let label="";
    const id=e.id; if(id){const l=document.querySelector(`label[for="${CSS.escape(id)}"]`); if(l)label=l.innerText.trim();}
    if(!label){const l=e.closest("label"); if(l)label=l.innerText.trim().slice(0,60);}
    out.push({tag:e.tagName.toLowerCase(),type:e.type||"",name:e.name||"",id:id||"",
      ph:e.placeholder||"",aria:e.getAttribute("aria-label")||"",label:label.slice(0,60),
      opts: e.tagName==="SELECT"?Array.from(e.options).slice(0,8).map(o=>o.text.trim()):undefined});
  });
  const btns=Array.from(document.querySelectorAll("button")).filter(vis).map(x=>x.innerText.trim().slice(0,28)).filter(Boolean);
  return {out,btns};
});
console.log(JSON.stringify(f,null,1).slice(0,3000));
await b.close();
