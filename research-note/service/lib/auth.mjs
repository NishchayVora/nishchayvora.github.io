import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
const name='__Host-lss-session';
const life=8*60*60;
const hash=s=>createHash('sha256').update(s).digest();
export const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(hash(a),hash(b));
export const configured=()=>Boolean(process.env.LSS_NOTE_PASSWORD&&/^[A-Za-z0-9_-]{43}$/.test(process.env.LSS_LEGACY_KEY||''));
const sign=expiry=>createHmac('sha256',process.env.LSS_LEGACY_KEY).update('lss-session-v1:'+expiry+':'+process.env.LSS_NOTE_PASSWORD).digest('base64url');
export function issueSession(){const exp=Math.floor(Date.now()/1000)+life;return name+'='+exp+'.'+sign(exp)+'; Path=/; Max-Age='+life+'; Secure; HttpOnly; SameSite=Strict';}
export function authorized(req){
  if(!configured())return false;
  const raw=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';
  const [exp,sig,extra]=raw.split('.');
  const now=Math.floor(Date.now()/1000);
  return !extra&&/^\d{10}$/.test(exp||'')&&Number(exp)>now&&Number(exp)<=now+life&&equal(sig,sign(exp));
}
export const sameOrigin=req=>req.headers.get('origin')===new URL(req.url).origin;
export const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
