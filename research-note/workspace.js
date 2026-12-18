// Shared workspace shell. No scientific content, credentials or external services.
const ROOT = "/research-note/";
const enc = new TextEncoder(), dec = new TextDecoder();
const MAX = 2_000_000;
const b64 = a => { let s=""; for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192)); return btoa(s); };
const bytes = s => Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const safePath = p => { const u=new URL(p,location.origin); if(u.pathname===ROOT.slice(0,-1))u.pathname=ROOT; if(u.origin!==location.origin || !u.pathname.startsWith(ROOT) || u.search || u.hash) throw Error("Use a note path under "+ROOT+" with no query or fragment."); return u.pathname.replace(/index\.html$/,"").replace(/\/$/,"")+"/"; };
const docId = safePath(location.pathname);
const clean = (s,n) => typeof s==="string" && s.length<=n && s.trim().length>0;
const valid = e => e && clean(e.id,100) && clean(e.at,50) && clean(e.doc,500) && (
  (e.type==="note" && clean(e.title,200) && clean(e.path,500) && safePath(e.path)===e.path) ||
  (e.type==="comment" && clean(e.anchor,300) && typeof e.quote==="string" && e.quote.length<=1000 && clean(e.author,120) && clean(e.body,10000) && typeof e.thread==="string" && e.thread.length<=100) ||
  (e.type==="status" && clean(e.thread,100) && typeof e.resolved==="boolean"));
const order=(a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id);
const merge=(a,b)=>[...new Map([...a,...b].map(e=>[e.id,e])).values()].sort(order);
async function seal(key,scope,events) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode("workspace-v1:"+scope)},key,enc.encode(JSON.stringify(events)));
  return JSON.stringify({version:1,scope,iv:b64(iv),data:b64(new Uint8Array(cipher))});
}
async function unseal(key,scope,raw) {
  if(typeof raw!=="string"||raw.length>MAX)throw Error("Invalid or oversized workspace file.");
  const p=JSON.parse(raw);
  if(p.version!==1||p.scope!==scope)throw Error("This file belongs to a different workspace.");
  const iv=bytes(p.iv); if(iv.length!==12)throw Error("Invalid nonce.");
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:enc.encode("workspace-v1:"+scope)},key,bytes(p.data));
  const events=JSON.parse(dec.decode(plain));
  if(!Array.isArray(events)||events.length>10000||!events.every(valid))throw Error("Invalid workspace records.");
  return events;
}
export async function workspaceCredentials(accessKey,password) {
  const material=await crypto.subtle.importKey("raw",enc.encode(accessKey+"\n"+password), "PBKDF2",false,["deriveKey"]);
  const key=await crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:enc.encode("research-workspace/v1/comments-and-directory"),iterations:600000},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  const hash=await crypto.subtle.digest("SHA-256",enc.encode("research-workspace/v1/scope:"+accessKey));
  return {key,scope:Array.from(new Uint8Array(hash).slice(0,16),x=>x.toString(16).padStart(2,"0")).join("")};
}
export async function mountWorkspace({key,scope}) {
  if(document.querySelector("research-workspace"))return;
  const host=document.createElement("research-workspace"); document.body.append(host);
  const sh=host.attachShadow({mode:"open"});
  const css=document.createElement("style");css.textContent=`
    :host{all:initial;position:fixed;inset:0;z-index:2147483000;pointer-events:none;font:14px/1.5 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--rw-fg);--rw-bg:#fff;--rw-side:#f7f7f5;--rw-fg:#262625;--rw-muted:#777774;--rw-line:#e6e5e2;--rw-accent:#285f51;--rw-soft:#efefec;--rw-hover:#e9e9e5;--rw-top:52px;--rw-left:250px;--rw-right:344px}
    :host([dark]){--rw-bg:#202124;--rw-side:#18191b;--rw-fg:#e9e9e7;--rw-muted:#a3a3a1;--rw-line:#343538;--rw-accent:#a3d4c2;--rw-soft:#2a2b2e;--rw-hover:#303235;color-scheme:dark}
    *{box-sizing:border-box} button,input,textarea,select{font:inherit;color:inherit} button{cursor:pointer;background:transparent;border:1px solid transparent;border-radius:6px;padding:6px 9px;min-height:32px;text-align:left}button:hover{background:var(--rw-hover)}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--rw-accent);outline-offset:2px}
    button.primary{background:var(--rw-accent);color:var(--rw-bg);border-color:transparent;font-weight:600;text-align:center}button.primary:hover{opacity:.9}button.outline{border-color:var(--rw-line)}
    .topbar,.sidebar,.panel,.backdrop{pointer-events:auto}.topbar{position:absolute;inset:0 0 auto;height:var(--rw-top);background:var(--rw-bg);border-bottom:1px solid var(--rw-line);display:flex;align-items:center;gap:8px;padding:0 12px;min-width:0}
    .brand{font-weight:650;letter-spacing:-.03em;white-space:nowrap}.crumb{color:var(--rw-muted);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.grow{flex:1}
    .sidebar{position:absolute;top:var(--rw-top);bottom:0;left:0;width:var(--rw-left);background:var(--rw-side);border-right:1px solid var(--rw-line);display:flex;flex-direction:column;overflow:hidden}
    .sidebar-scroll{padding:16px 10px 24px;overflow:auto;flex:1;overscroll-behavior:contain}.side-head{padding:15px 16px 8px;display:flex;gap:9px;align-items:center}.logo{background:var(--rw-soft);border:1px solid var(--rw-line);width:32px;height:32px;display:grid;place-items:center;border-radius:7px;font:600 19px Georgia,serif}.sub{color:var(--rw-muted);font-size:11px}.section-title{font-size:11px;font-weight:650;letter-spacing:.055em;text-transform:uppercase;color:var(--rw-muted);margin:18px 8px 6px}
    .side-search{margin:8px 0 12px}.side-search input{background:var(--rw-bg)}.nav{display:flex;width:100%;text-align:left;margin:2px 0;align-items:center;gap:7px;line-height:1.35;overflow-wrap:anywhere;min-height:30px;font-size:13px}.nav.active{background:var(--rw-hover);font-weight:600}.nav .icon{color:var(--rw-muted);flex:none}.nav .name{flex:1;min-width:0}.count{font-size:11px;color:var(--rw-muted);background:var(--rw-soft);border-radius:5px;padding:0 5px}
    .side-foot{border-top:1px solid var(--rw-line);padding:10px 12px;color:var(--rw-muted);font-size:11px;display:flex;align-items:center;gap:7px}.dot{width:7px;height:7px;border-radius:50%;background:#a4a4a0;flex:none}.dot.online{background:#43866a}
    .panel{position:absolute;top:var(--rw-top);bottom:0;right:0;width:var(--rw-right);overflow:auto;overscroll-behavior:contain;background:var(--rw-bg);border-left:1px solid var(--rw-line);padding:17px 15px 26px}.panel header{margin-bottom:14px}.panel .tabs{border-bottom:1px solid var(--rw-line);padding-bottom:8px;margin-bottom:12px}.tabs button.active{background:var(--rw-soft);font-weight:600}
    [hidden]{display:none!important}.row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.spread{justify-content:space-between}
    h2,h3,p{margin:0 0 8px}h2{font-size:18px;letter-spacing:-.025em}h3{font-size:14px}small,.muted{color:var(--rw-muted);font-size:12px}.section{border-top:1px solid var(--rw-line);margin-top:16px;padding-top:14px}label{display:block;margin:10px 0 4px;font-size:12px;font-weight:550}
    input,textarea,select{width:100%;background:var(--rw-bg);border:1px solid var(--rw-line);border-radius:6px;padding:8px;min-width:0}textarea{resize:vertical;min-height:88px}input::placeholder,textarea::placeholder{color:var(--rw-muted)}
    .thread{border-top:1px solid var(--rw-line);padding:12px 0;margin:12px 0;overflow-wrap:anywhere}.msg{white-space:pre-wrap;margin:5px 0 9px}.reply{border-left:2px solid var(--rw-line);padding-left:9px}.quote{border-left:2px solid var(--rw-accent);padding:3px 0 3px 9px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:var(--rw-muted)}.status{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:var(--rw-muted);margin:8px 0}.status:empty{display:none}
    .backdrop{position:absolute;inset:var(--rw-top) 0 0;background:#0005;display:none}
    @media(max-width:1199px){.panel{box-shadow:-12px 0 32px #0002}.backdrop[data-panel]{display:block}}
    @media(max-width:799px){:host{--rw-top:48px;--rw-left:min(310px,88vw);--rw-right:min(390px,100vw)}.sidebar{box-shadow:12px 0 32px #0002}.backdrop[data-nav]{display:block}.topbar{padding:0 8px;gap:4px}.brand{font-size:13px}.crumb,.desktop-label{display:none}.topbar button{padding:5px 7px;font-size:12px}.panel{padding:14px}.side-head{padding-top:12px}}
  `;sh.append(css);
  const pageStyle=document.createElement("style");
  pageStyle.textContent=`
    html[data-rw-layout]{box-sizing:border-box;padding-top:52px;scroll-padding-top:68px}
    html[data-rw-layout][data-rw-nav]{padding-left:250px}
    @media(min-width:1200px){html[data-rw-layout][data-rw-comments]{padding-right:344px}}
    @media(max-width:799px){html[data-rw-layout]{padding-top:48px;scroll-padding-top:60px}html[data-rw-layout][data-rw-nav]{padding-left:0}}
    html[data-rw-layout] body{min-width:0}
    html[data-rw-layout] :is(h1,h2,h3,h4)[id]{scroll-margin-top:68px}
    html[data-rw-layout] [data-rw-sticky]{top:52px!important}
    @media(max-width:799px){html[data-rw-layout] [data-rw-sticky]{top:48px!important}}
    html[data-rw-layout] .rw-anchor-flash{outline:2px solid #659d90;outline-offset:5px;border-radius:3px}
  `;
  document.head.append(pageStyle);
  const root=document.documentElement;root.setAttribute("data-rw-layout","");
  // Keep the original scientific DOM in place; only reserve viewport space for workspace chrome.
  for(const node of document.querySelectorAll("header,nav,[role='tablist']")){
    const cs=getComputedStyle(node);if(cs.position==="sticky"&&parseFloat(cs.top||"0")<=1)node.dataset.rwSticky="";
  }
  const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
  const button=(txt,fn,cls)=>{const b=el("button",txt,cls);b.type="button";b.addEventListener("click",fn);return b;};
  const label=(txt,control)=>{const l=el("label",txt);l.append(control);return l;};
  const wide=matchMedia("(min-width:800px)");
  let navOpen=wide.matches,panelOpen=false;
  const topbar=el("div",undefined,"topbar");
  const sidebar=el("aside",undefined,"sidebar");sidebar.setAttribute("aria-label","Workspace navigation");
  const sideHead=el("div",undefined,"side-head"),logo=el("div","Σ","logo"),sideTitle=el("div");
  sideTitle.append(el("div","LSS Research","brand"),el("div","Research workspace","sub"));sideHead.append(logo,sideTitle);
  const sideScroll=el("div",undefined,"sidebar-scroll"),sideFoot=el("div",undefined,"side-foot"),dot=el("span",undefined,"dot"),syncLabel=el("span","Connecting…");sideFoot.append(dot,syncLabel);
  sidebar.append(sideHead,sideScroll,sideFoot);
  const panel=el("section",undefined,"panel");panel.setAttribute("aria-label","Research discussion");
  const header=el("header",undefined,"row spread"),panelTitle=el("h2","Discussion");header.append(panelTitle);
  const backdrop=el("div",undefined,"backdrop");
  const layout=()=>{
    sidebar.hidden=!navOpen;panel.hidden=!panelOpen;
    root.toggleAttribute("data-rw-nav",navOpen);root.toggleAttribute("data-rw-comments",panelOpen);
    backdrop.toggleAttribute("data-nav",navOpen&&!wide.matches);backdrop.toggleAttribute("data-panel",panelOpen);
    launch.setAttribute("aria-expanded",String(navOpen));discussion.setAttribute("aria-expanded",String(panelOpen&&mode==="comments"));
    requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")));
  };
  const showPanel=name=>{mode=name;panelOpen=true;if(!wide.matches)navOpen=false;layout();render();};
  const launch=button("☰",()=>{navOpen=!navOpen;if(navOpen&&!wide.matches)panelOpen=false;layout();});
  launch.setAttribute("aria-label","Toggle navigation");
  const discussion=button("Discussion",()=>{if(panelOpen&&mode==="comments"){panelOpen=false;layout();}else showPanel("comments");},"outline");
  const tools=button("···",()=>{if(panelOpen&&mode==="transfer"){panelOpen=false;layout();}else showPanel("transfer");});tools.setAttribute("aria-label","Workspace tools");
  const themeButton=button("◐",()=>{
    const original=document.querySelector("[data-theme-toggle]");
    if(original){original.click();return;}
    root.dataset.theme=root.dataset.theme==="dark"?"light":"dark";
    try{localStorage.setItem("ldp-lss-research-note-theme",root.dataset.theme);}catch{}
    document.dispatchEvent(new Event("note-theme-change"));
  });themeButton.setAttribute("aria-label","Toggle light or dark mode");
  const crumb=el("span","Research / Spherical collapse","crumb");
  const close=button("×",()=>{panelOpen=false;layout();});close.setAttribute("aria-label","Close discussion panel");header.append(close);panel.append(header);
  const tabs=el("div",undefined,"row tabs"),content=el("div"),status=el("div",undefined,"status");status.setAttribute("role","status");
  panel.append(tabs,status,content);
  topbar.append(launch,el("span","LSS Notes","brand"),crumb,el("span",undefined,"grow"),discussion,themeButton,tools);
  sh.append(backdrop,sidebar,panel,topbar);
  backdrop.addEventListener("click",()=>{panelOpen=false;if(!wide.matches)navOpen=false;layout();});
  wide.addEventListener("change",()=>{navOpen=wide.matches;panelOpen=false;layout();});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&(panelOpen||(!wide.matches&&navOpen))){panelOpen=false;if(!wide.matches)navOpen=false;layout();}});
  const theme=()=>host.toggleAttribute("dark",document.documentElement.dataset.theme==="dark"||(!document.documentElement.dataset.theme&&matchMedia("(prefers-color-scheme: dark)").matches));
  theme();new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme","class"]});document.addEventListener("note-theme-change",theme);
  let mode="comments",events=[],blocked=false,busy=false,selected=null,replyTo="";
  const syncEnabled=location.hostname.endsWith(".vercel.app");
  let synced=new Set(),syncBusy=false,syncText="Not connected",lastPull=0;
  const seenBundles=new Set();
  let author="",draft="";
  const storage="research-workspace-v1:"+scope;
  const say=s=>{status.textContent=s;};
  const headings=()=> {
    const seen=new Set(),out=[];
    for(const h of document.querySelectorAll("h1,h2,h3,h4")){
      const title=h.textContent.trim().replace(/\s+/g," ").slice(0,200);if(!title)continue;
      let id=h.id;
      if(!id||seen.has(id)){
        const base="rw-"+title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,100);
        id=base;let n=2;while(seen.has(id)||document.getElementById(id))id=base+"-"+n++;
        h.id=id;
      }
      seen.add(id);out.push({id,title,node:h});
    }return out;
  };
  const jump=id=>{
    const h=document.getElementById(id);if(!h){say("This section is no longer available.");return;}
    if(!h.getClientRects().length){
      for(let p=h.parentElement;p&&p!==document.body;p=p.parentElement){
        if(p.id){const trigger=[...document.querySelectorAll("[aria-controls]")].find(x=>x.getAttribute("aria-controls")===p.id);if(trigger){trigger.click();break;}}
      }
    }
    requestAnimationFrame(()=>{
      if(!h.getClientRects().length){say("Open the corresponding scientific tab to view this section.");if(!panelOpen)showPanel("documents");return;}
      if(!wide.matches){navOpen=false;layout();}
      h.scrollIntoView({block:"start",behavior:"smooth"});h.classList.add("rw-anchor-flash");setTimeout(()=>h.classList.remove("rw-anchor-flash"),1100);
    });
  };
  document.addEventListener("selectionchange",()=>{
    const s=getSelection();if(!s||s.isCollapsed||!s.rangeCount)return;
    const r=s.getRangeAt(0);if(!document.body.contains(r.commonAncestorContainer)||host.contains(r.commonAncestorContainer))return;
    const quote=s.toString().trim().slice(0,1000);if(!quote)return;
    const hs=headings();let a=hs[0]?.id||"document";
    for(const h of hs){if(h.node.contains(r.startContainer)||(h.node.compareDocumentPosition(r.startContainer)&Node.DOCUMENT_POSITION_FOLLOWING))a=h.id;else break;}
    selected={anchor:a,quote};if(mode==="comments"&&!panel.hidden){const note=sh.querySelector("[data-selection]");if(note)note.textContent="Selected: "+quote;const target=sh.querySelector("[data-target]");if(target&&[...target.options].some(o=>o.value===a))target.value=a;}
  });
  async function load(){const raw=localStorage.getItem(storage);if(raw)events=await unseal(key,scope,raw);}
  try{await load();}catch(e){blocked=true;say("Local data could not be opened. Editing disabled to avoid overwriting it.");}
  async function save(next) {
    if(blocked)throw Error("Storage is locked. Export existing data before resetting.");
    const write=async()=>{const latest=localStorage.getItem(storage);const merged=merge(latest?await unseal(key,scope,latest):[],next);
      const raw=await seal(key,scope,merged);if(raw.length>MAX)throw Error("Workspace storage limit reached.");
      localStorage.setItem(storage,raw);events=merged;};
    if(navigator.locks)await navigator.locks.request(storage,write);else await write();
  }
  async function sync(){
    if(!syncEnabled||syncBusy||blocked||document.visibilityState==="hidden")return;
    syncBusy=true;try{
      const opts={credentials:"same-origin",cache:"no-store",headers:{"x-workspace-scope":scope}};
      const request=async(url,extra={})=>{const r=await fetch(url,{...opts,...extra,headers:{...opts.headers,...extra.headers}});if(!r.ok||!r.headers.get("content-type")?.includes("application/json"))throw Error("Cloud unavailable or login required");return r;};
      let cursor=null;const remote=[],pulled=[];
      do{const page=await (await request("/api/sync"+(cursor?"?cursor="+encodeURIComponent(cursor):""))).json();if(!Array.isArray(page.ids))throw Error("Invalid cloud index");for(const id of page.ids){if(seenBundles.has(id))continue;const raw=await (await request("/api/sync?id="+encodeURIComponent(id))).text();const batch=await unseal(key,scope,raw);remote.push(...batch);pulled.push(id);}cursor=page.cursor;}while(cursor);
      if(remote.length)await save(merge(events,remote));pulled.forEach(id=>seenBundles.add(id));remote.forEach(e=>synced.add(e.id));
      const pending=events.filter(e=>!synced.has(e.id));
      if(pending.length){const raw=await seal(key,scope,pending);const result=await (await request("/api/sync",{method:"POST",headers:{"content-type":"application/json"},body:raw})).json();if(!result.id)throw Error("Upload not confirmed");pending.forEach(e=>synced.add(e.id));seenBundles.add(result.id);}
      lastPull=Date.now();syncText="Cloud synced "+new Date(lastPull).toLocaleTimeString();if(remote.length&&!busy){renderSidebar();if(!panel.hidden&&!sh.activeElement?.matches("input,textarea,select"))render();}
    }catch(e){syncText="Cloud not synced — local copy retained";}finally{syncBusy=false;const indicator=sh.querySelector("[data-sync]");if(indicator)indicator.textContent=syncText;updateSync();}
  }
  async function perform(fn){if(busy)return;busy=true;try{await fn();render();void sync();}catch(e){say("Not saved: "+e.message);}finally{busy=false;}}
  const record=(type,props)=>({id:crypto.randomUUID(),at:new Date().toISOString(),doc:docId,type,...props});
  const tab=(name,title)=>button(title,()=>{mode=name;render();},mode===name?"active":"");
  const navTo=path=>{const u=new URL(path,location.origin);location.assign(u.href);};
  function renderDocuments(){
    content.append(el("h3","Documents"));
    const notes=new Map([[ROOT,{path:ROOT,title:"Spherical collapse"}]]);
    for(const e of events.filter(e=>e.type==="note"))notes.set(e.path,e);
    for(const note of notes.values())content.append(button(note.title+(note.path===docId?" · current":""),()=>note.path===docId?say("Already open."):navTo(note.path),"nav"));
    const box=el("div",undefined,"section");box.append(el("h3","Register another encrypted note"),el("p","Add a published note using the same workspace credentials. The directory is stored encrypted in this browser.","muted"));
    const title=el("input"),path=el("input");title.placeholder="Document title";path.placeholder="/research-note/documents/example/";
    box.append(label("Title",title),label("Published note path",path),button("Register document",()=>perform(async()=>{
      if(!clean(title.value,200))throw Error("Enter a title (max 200 characters).");
      const p=safePath(path.value);if(!p.startsWith(ROOT+"documents/"))throw Error("Additional notes belong under "+ROOT+"documents/.");if(!clean(p,500))throw Error("Path too long.");
      await save([...events,record("note",{title:title.value.trim(),path:p})]);say("Document registered. It must already be published and encrypted.");
    })));content.append(box);
    const outline=el("div",undefined,"section");outline.append(el("h3","Current document outline"));
    const search=el("input");search.placeholder="Filter headings";outline.append(label("Find a section",search));const list=el("div");outline.append(list);
    const refresh=()=>{list.replaceChildren();for(const h of headings().filter(h=>h.title.toLowerCase().includes(search.value.toLowerCase())))list.append(button(h.title,()=>jump(h.id),"nav"));};
    search.addEventListener("input",refresh);refresh();content.append(outline);
  }
  function renderComments(){
    const hs=headings();const roots=events.filter(e=>e.doc===docId&&e.type==="comment"&&!e.thread);
    content.append(el("h3","Comments on this document"),el("p","Select text in the note, or choose a section. Author names are self-declared until account login is added.","muted"));
    const target=el("select");target.dataset.target="true";for(const h of [{id:"document",title:"Whole document"},...hs]){const opt=el("option",h.title);opt.value=h.id;target.append(opt);}
    if(selected&&[...target.options].some(o=>o.value===selected.anchor))target.value=selected.anchor;
    const quote=el("p",selected?"Selected: "+selected.quote:"No text selected","quote");quote.dataset.selection="true";
    const name=el("input");name.maxLength=120;name.value=author;name.addEventListener("input",()=>author=name.value);
    const body=el("textarea");body.maxLength=10000;body.value=draft;body.addEventListener("input",()=>draft=body.value);
    content.append(label("Section",target),quote,button("Clear selection",()=>{selected=null;quote.textContent="No text selected";}),label("Your name",name),label(replyTo?"Reply":"Comment",body));
    if(replyTo)content.append(button("Cancel reply",()=>{replyTo="";render();}));
    content.append(button(replyTo?"Save reply":"Save comment",()=>perform(async()=>{
      if(!clean(name.value,120)||!clean(body.value,10000))throw Error("Enter your name and comment.");
      const parent=roots.find(e=>e.id===replyTo);const anchor=parent?.anchor||target.value;
      await save([...events,record("comment",{author:name.value.trim(),body:body.value.trim(),anchor,quote:parent?"":(selected?.quote||""),thread:parent?.id||""})]);
      selected=null;draft="";replyTo="";say("Saved locally; cloud sync when available.");
    }),"primary"));
    for(const root of roots){
      const thread=el("article",undefined,"thread");
      const history=events.filter(e=>e.doc===docId&&e.type==="status"&&e.thread===root.id);
      const resolved=history.at(-1)?.resolved||false;
      const title=hs.find(h=>h.id===root.anchor)?.title||root.anchor;
      thread.append(el("small",(resolved?"Resolved · ":"Open · ")+title));
      if(root.anchor!=="document")thread.append(button("Go to section",()=>jump(root.anchor)));
      if(root.quote)thread.append(el("p",root.quote,"quote"));
      const msg=(e,cls)=>{const d=el("div",undefined,cls);d.append(el("small",e.author+" · "+e.at.slice(0,10)),el("p",e.body,"msg"));return d;};
      thread.append(msg(root));for(const e of events.filter(e=>e.doc===docId&&e.type==="comment"&&e.thread===root.id))thread.append(msg(e,"reply"));
      const actions=el("div",undefined,"row");actions.append(button("Reply",()=>{replyTo=root.id;render();sh.querySelector("textarea")?.focus();}),button(resolved?"Reopen":"Resolve",()=>perform(async()=>{await save([...events,record("status",{thread:root.id,resolved:!resolved})]);say("Thread updated locally.");})));thread.append(actions);content.append(thread);
    }
    if(!roots.length)content.append(el("p","No comments yet.","muted"));
  }
  function renderTransfer(){
    content.append(el("h3","Encrypted exchange"),el("p","Export a bundle and send it directly to your collaborator. Import merges records by ID; it does not overwrite your notes. Both people need the same workspace credentials. Manual exchange works even without cloud sync.","muted"));
    content.append(button("Export encrypted bundle",()=>perform(async()=>{
      if(blocked)throw Error("Local storage cannot be decrypted.");
      const raw=await seal(key,scope,events);const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
      const a=el("a");a.href=url;a.download="research-workspace-encrypted.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say("Encrypted bundle prepared for download.");
    })));
    const input=el("input");input.type="file";input.accept=".json,application/json";content.append(label("Import encrypted bundle",input));
    input.addEventListener("change",()=>perform(async()=>{
      const f=input.files[0];if(!f||f.size>MAX)throw Error("Choose a bundle below 2 MB.");
      const imported=await unseal(key,scope,await f.text());await save(merge(events,imported));say("Bundle merged into encrypted local storage.");
    }));
    content.append(el("p","Cloud sync is available only on the protected Vercel deployment. Local copies and encrypted export remain available. Author labels are not verified identities.","muted"));
  }
  let filter="";
  function updateSync(){
    syncLabel.textContent=syncEnabled?(syncText.startsWith("Cloud synced")?"Synced to cloud":syncText):"Local storage";
    dot.classList.toggle("online",syncText.startsWith("Cloud synced"));
  }
  function renderSidebar(){
    const focused=sh.activeElement?.dataset?.navSearch==="true";
    const cursor=focused?sh.activeElement.selectionStart:null;
    sideScroll.replaceChildren();
    const searchWrap=el("div",undefined,"side-search"),search=el("input");
    search.type="search";search.placeholder="Search notes & sections";search.setAttribute("aria-label","Search notes and sections");search.dataset.navSearch="true";search.value=filter;searchWrap.append(search);sideScroll.append(searchWrap);
    const results=el("div");sideScroll.append(results);
    const build=()=>{
      results.replaceChildren();
      const query=filter.trim().toLowerCase(),match=t=>!query||t.toLowerCase().includes(query);
      const notes=new Map([[ROOT,{path:ROOT,title:"Spherical collapse"}]]);
      for(const e of events.filter(e=>e.type==="note"))notes.set(e.path,e);
      results.append(el("div","Documents","section-title"));
      const item=(title,symbol,action,active=false,count=0,level=0)=>{
        const btn=button("",action,"nav"+(active?" active":""));btn.style.paddingLeft=(8+level*11)+"px";btn.append(el("span",symbol,"icon"),el("span",title,"name"));if(count)btn.append(el("span",String(count),"count"));return btn;
      };
      for(const note of notes.values())if(match(note.title))results.append(item(note.title,"▤",()=>note.path===docId?window.scrollTo({top:0,behavior:"smooth"}):navTo(note.path),note.path===docId));
      if(!query)results.append(item("Register document","+ ",()=>showPanel("documents")));
      const hs=headings();
      results.append(el("div","On this page","section-title"));
      const base=Math.min(2,...hs.map(h=>Number(h.node.tagName.slice(1))));
      for(const h of hs.filter(h=>match(h.title))){
        const count=events.filter(e=>e.type==="comment"&&!e.thread&&e.doc===docId&&e.anchor===h.id).length;
        results.append(item(h.title,"·",()=>jump(h.id),false,count,Math.min(3,Math.max(0,Number(h.node.tagName.slice(1))-base))));
      }
      if(query&&!hs.some(h=>match(h.title))&&![...notes.values()].some(n=>match(n.title)))results.append(el("p","No matching titles or sections.","muted"));
      if(!query){results.append(el("div","Workspace","section-title"),item("Discussion","▢",()=>showPanel("comments")),item("Backup & exchange","⇅",()=>showPanel("transfer")));}
    };
    search.addEventListener("input",()=>{filter=search.value;build();});build();
    if(focused){search.focus();if(cursor!==null)try{search.setSelectionRange(cursor,cursor);}catch{}}
    updateSync();
  }
  function render(){
    layout();renderSidebar();
    panelTitle.textContent=mode==="comments"?"Discussion":mode==="documents"?"Documents":"Workspace tools";
    tabs.replaceChildren(tab("comments","Comments"),tab("documents","Documents"),tab("transfer","Backup"));
    content.replaceChildren();const indicator=el("p",syncEnabled?syncText:"Local only on this host","muted");indicator.dataset.sync="true";content.append(indicator);
    if(syncEnabled)content.append(button("Sync now",()=>void sync(),"outline"));
    if(mode==="documents")renderDocuments();else if(mode==="comments")renderComments();else renderTransfer();
    const count=events.filter(e=>e.type==="comment"&&!e.thread&&e.doc===docId).length;
    discussion.textContent=count?"Discussion ("+count+")":"Discussion";
  }
  window.addEventListener("storage",e=>{if(e.key===storage&&!busy&&!blocked)perform(async()=>{await load();say("Local workspace refreshed.");});});
  render();if(syncEnabled){void sync();setInterval(()=>void sync(),30000);document.addEventListener("visibilitychange",()=>void sync());}
}
