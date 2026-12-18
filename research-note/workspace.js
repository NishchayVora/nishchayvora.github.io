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
    :host{all:initial;position:fixed;right:14px;bottom:14px;z-index:2147483000;font:14px/1.45 system-ui,sans-serif;color:var(--rw-fg);--rw-bg:#fff;--rw-fg:#172f30;--rw-line:#c2d0cb;--rw-accent:#1d5e51;--rw-soft:#edf4f1}
    :host([dark]){--rw-bg:#172531;--rw-fg:#edf4fa;--rw-line:#456173;--rw-accent:#8ad1bb;--rw-soft:#263847;color-scheme:dark}
    *{box-sizing:border-box} button,input,textarea,select{font:inherit;color:inherit} button{cursor:pointer;background:var(--rw-soft);border:1px solid var(--rw-line);border-radius:6px;padding:7px 10px}
    button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--rw-accent);outline-offset:2px}
    button.primary{background:var(--rw-accent);color:var(--rw-bg);border-color:transparent;font-weight:600}
    .panel{width:min(390px,calc(100vw - 28px));max-height:calc(100dvh - 28px);overflow:auto;background:var(--rw-bg);border:1px solid var(--rw-line);border-radius:12px;padding:14px;box-shadow:0 12px 40px #0004}
    [hidden]{display:none!important}.row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.spread{justify-content:space-between}
    h2,h3,p{margin:0 0 8px}h2{font-size:17px}h3{font-size:14px}small,.muted{opacity:.82;font-size:12px}
    .section{border-top:1px solid var(--rw-line);margin-top:12px;padding-top:12px}label{display:block;margin:7px 0 4px}
    input,textarea,select{width:100%;background:var(--rw-bg);border:1px solid var(--rw-line);border-radius:6px;padding:7px;min-width:0}textarea{resize:vertical;min-height:72px}
    .thread{border:1px solid var(--rw-line);border-radius:8px;padding:9px;margin:9px 0;overflow-wrap:anywhere}
    .msg{white-space:pre-wrap;margin:5px 0 9px}.reply{border-left:2px solid var(--rw-line);padding-left:8px}.quote{border-left:2px solid var(--rw-accent);padding-left:8px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}
    .nav{display:block;width:100%;text-align:left;margin:4px 0}.status{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;margin:8px 0}
  `;sh.append(css);
  const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
  const button=(txt,fn,cls)=>{const b=el("button",txt,cls);b.type="button";b.addEventListener("click",fn);return b;};
  const label=(txt,control)=>{const l=el("label",txt);l.append(control);return l;};
  const launch=button("Research workspace",()=>{panel.hidden=false;launch.hidden=true;render();close.focus();},"primary");
  launch.setAttribute("aria-expanded","false");
  const panel=el("section",undefined,"panel");panel.hidden=true;panel.setAttribute("aria-label","Research workspace");
  const header=el("div",undefined,"row spread");header.append(el("h2","Research workspace"));
  const close=button("Close",()=>{panel.hidden=true;launch.hidden=false;launch.focus();launch.setAttribute("aria-expanded","false");});header.append(close);panel.append(header);
  const tabs=el("div",undefined,"row");const content=el("div");const status=el("div",undefined,"status");status.setAttribute("role","status");
  panel.append(el("p","Encrypted workspace · local and optional cloud storage","muted"),tabs,status,content);sh.append(launch,panel);
  const theme=()=>host.toggleAttribute("dark",document.documentElement.dataset.theme==="dark"||(!document.documentElement.dataset.theme&&matchMedia("(prefers-color-scheme: dark)").matches));
  theme();new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme","class"]});document.addEventListener("note-theme-change",theme);
  let mode="documents",events=[],blocked=false,busy=false,selected=null,replyTo="";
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
        if(!h.id)h.id=id;else {const a=document.createElement("span");a.id=id;h.before(a);}
      }
      seen.add(id);out.push({id,title,node:h});
    }return out;
  };
  const jump=id=>{const h=document.getElementById(id);if(!h||!h.getClientRects().length){say("Anchor is not currently visible. Open its document section or tab first.");return;}h.scrollIntoView({block:"start",behavior:"smooth"});};
  document.addEventListener("selectionchange",()=>{
    const s=getSelection();if(!s||s.isCollapsed||!s.rangeCount)return;
    const r=s.getRangeAt(0);if(!document.body.contains(r.commonAncestorContainer)||host.contains(r.commonAncestorContainer))return;
    const quote=s.toString().trim().slice(0,1000);if(!quote)return;
    const hs=headings();let a=hs[0]?.id||"document";
    for(const h of hs){if(h.node.contains(r.startContainer)||(h.node.compareDocumentPosition(r.startContainer)&Node.DOCUMENT_POSITION_FOLLOWING))a=h.id;else break;}
    selected={anchor:a,quote};if(mode==="comments"&&!panel.hidden){const note=sh.querySelector("[data-selection]");if(note)note.textContent="Selected: "+quote;}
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
      lastPull=Date.now();syncText="Cloud synced "+new Date(lastPull).toLocaleTimeString();if(remote.length&&!panel.hidden&&!busy)render();
    }catch(e){syncText="Cloud not synced — local copy retained";}finally{syncBusy=false;const indicator=sh.querySelector("[data-sync]");if(indicator)indicator.textContent=syncText;}
  }
  async function perform(fn){if(busy)return;busy=true;try{await fn();render();void sync();}catch(e){say("Not saved: "+e.message);}finally{busy=false;}}
  const record=(type,props)=>({id:crypto.randomUUID(),at:new Date().toISOString(),doc:docId,type,...props});
  const tab=(name,title)=>button(title,()=>{mode=name;render();});
  const navTo=path=>{const u=new URL(path,location.origin);const k=new URLSearchParams(location.hash.slice(1)).get("key");if(k)u.hash=new URLSearchParams({key:k}).toString();location.assign(u.href);};
  function renderDocuments(){
    content.append(el("h3","Documents"));
    const notes=new Map([[ROOT,{path:ROOT,title:"Research note"}]]);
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
    const target=el("select");for(const h of [{id:"document",title:"Whole document"},...hs]){const opt=el("option",h.title);opt.value=h.id;target.append(opt);}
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
  function render(){launch.setAttribute("aria-expanded",String(!panel.hidden));tabs.replaceChildren(tab("documents","Documents"),tab("comments","Comments"),tab("transfer","Exchange"));content.replaceChildren();const indicator=el("p",syncEnabled?syncText:"Local only on this host","muted");indicator.dataset.sync="true";content.append(indicator);if(syncEnabled)content.append(button("Sync now",()=>void sync()));if(mode==="documents")renderDocuments();else if(mode==="comments")renderComments();else renderTransfer();}
  window.addEventListener("storage",e=>{if(e.key===storage&&!busy&&!blocked)perform(async()=>{await load();say("Local workspace refreshed.");});});
  render();if(syncEnabled){void sync();setInterval(()=>void sync(),30000);document.addEventListener("visibilitychange",()=>void sync());}
}
