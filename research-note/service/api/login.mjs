import {configured,equal,issueSession,sameOrigin,headers} from '../lib/auth.mjs';
// Vercel deployment authentication is intentionally retained as an additional
// layer because the existing note password is very short.
export async function POST(req){
  const out=(body,status=200,extra={})=>Response.json(body,{status,headers:{...headers,...extra}});
  if(!configured())return out({error:'Login not configured'},503);
  if(!sameOrigin(req))return out({error:'Origin rejected'},403);
  if(!(req.headers.get('content-type')||'').startsWith('application/json'))return out({error:'JSON required'},415);
  if(Number(req.headers.get('content-length'))>2048)return out({error:'Request too large'},413);
  let body;try{const raw=await req.text();if(raw.length>2048)return out({error:'Request too large'},413);body=JSON.parse(raw);}catch{return out({error:'Invalid request'},400);}
  if(!equal(body?.password,process.env.LSS_NOTE_PASSWORD))return out({error:'Incorrect password'},401);
  return out({key:process.env.LSS_LEGACY_KEY},200,{'Set-Cookie':issueSession()});
}
