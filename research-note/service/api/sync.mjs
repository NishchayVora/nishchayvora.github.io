import { authorized } from '../lib/auth.mjs';
import { get, put, list } from '@vercel/blob';
import { createHash } from 'node:crypto';
const MAX=2_000_000;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>Response.json(body,{status,headers});
async function handler(req){
  if(!authorized(req))return reply({error:'Authentication required'},401);
  if(!process.env.BLOB_READ_WRITE_TOKEN)return reply({error:'Storage not configured'},503);
  // Same-origin only. Vercel deployment authentication must remain enabled.
  const u=new URL(req.url);
  if(req.method!=='GET'&&req.headers.get('origin')!==u.origin)return reply({error:'Origin rejected'},403);
  const scope=req.headers.get('x-workspace-scope')||'';
  if(!/^[a-f0-9]{32}$/.test(scope))return reply({error:'Workspace required'},400);
  const prefix='workspace-v1/'+scope+'/';
  try{
    if(req.method==='GET'){
      const id=u.searchParams.get('id');
      if(id){
        if(!/^[a-f0-9]{64}$/.test(id))return reply({error:'Invalid id'},400);
        const item=await get(prefix+id+'.json',{access:'private',useCache:false});
        if(!item||item.statusCode!==200)return reply({error:'Not found'},404);
        return new Response(item.stream,{headers:{...headers,'Content-Type':'application/json'}});
      }
      const cursor=u.searchParams.get('cursor')||undefined;
      const result=await list({prefix,limit:100,cursor});
      return reply({ids:result.blobs.map(b=>b.pathname.slice(prefix.length,-5)).filter(x=>/^[a-f0-9]{64}$/.test(x)),cursor:result.hasMore?result.cursor:null});
    }
    if(req.method!=='POST')return reply({error:'Method not allowed'},405);
    if(!(req.headers.get('content-type')||'').startsWith('application/json'))return reply({error:'JSON required'},415);
    if(Number(req.headers.get('content-length'))>MAX)return reply({error:'Bundle too large'},413);
    const raw=await req.text();if(Buffer.byteLength(raw)>MAX)return reply({error:'Bundle too large'},413);
    let p;try{p=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
    if(p.version!==1||p.scope!==scope||typeof p.iv!=='string'||typeof p.data!=='string'||Buffer.from(p.iv,'base64').length!==12||Buffer.from(p.data,'base64').length<16)return reply({error:'Invalid encrypted envelope'},400);
    const id=createHash('sha256').update(raw).digest('hex');
    const pathname=prefix+id+'.json';
    try{await put(pathname,raw,{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/json'});}
    catch(e){const existing=await get(pathname,{access:'private',useCache:false});if(!existing||existing.statusCode!==200)throw e;await existing.stream.cancel();}
    return reply({id},201);
  }catch{return reply({error:'Storage request failed'},503);}
}

export const GET=handler;
export const POST=handler;
