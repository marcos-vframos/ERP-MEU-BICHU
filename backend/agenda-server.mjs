import http from 'node:http';
import { pathToFileURL } from 'node:url';

import { AGENDA_CONFLICT_MESSAGE, publicKey, forbidden, listParams, createParams, statusParams, availabilityParams, conflictParams, validEnvelope, unavailable } from '../supabase/functions/_shared/agenda-core.mjs';
export { AGENDA_CONFLICT_MESSAGE };
function configFromEnv(env){const u=new URL(env.SUPABASE_URL??'');if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||!publicKey(env.SUPABASE_PUBLISHABLE_KEY))throw Error('Configure URL HTTPS e chave pública/anon do Supabase; nunca service_role.');const allowedOrigins=(env.ALLOWED_ORIGINS??'').split(',').map(x=>x.trim()).filter(Boolean);for(const x of allowedOrigins){const o=new URL(x);if(o.origin!==x||o.protocol!=='https:')throw Error('ALLOWED_ORIGINS exige origens HTTPS exatas.');}return {supabaseUrl:u.origin,publishableKey:env.SUPABASE_PUBLISHABLE_KEY,allowedOrigins};}
async function readJson(req){if((req.headers['content-type']??'').split(';')[0].trim().toLowerCase()!=='application/json')throw Object.assign(Error('Use application/json.'),{status:415});let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>16384)throw Object.assign(Error('Corpo muito grande.'),{status:413});chunks.push(c);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw forbidden();}}
function send(res,status,json){const b=Buffer.from(JSON.stringify(json));res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':b.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(b);}
const fail=(res,status,message)=>send(res,status,{success:false,message});
export function createAgendaServer({supabaseUrl,publishableKey,allowedOrigins=[],fetchImpl=fetch}){
 if(!publicKey(publishableKey))throw Error('Apenas chave pública/anon é permitida.');
 return http.createServer({headersTimeout:10000,requestTimeout:15000,maxHeaderSize:16384},async(req,res)=>{try{
  const origin=req.headers.origin;if(origin){if(!allowedOrigins.includes(origin))return fail(res,403,'Origem não autorizada.');res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
  const url=new URL(req.url,'http://internal');if(req.method==='OPTIONS'&&origin){res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');res.writeHead(204);return res.end();}
  if(req.method==='GET'&&url.pathname==='/health')return send(res,200,{status:'ok',scope:'process',databaseVerified:false});
  let rpc,parse;if(req.method==='GET'&&url.pathname==='/v1/agenda/appointments'){rpc='erp_agenda_list_v1';parse=()=>listParams(url.searchParams);}
  else if(req.method==='POST'&&url.pathname==='/v1/agenda/appointments'){rpc='erp_agenda_create_v1';parse=createParams;}
  else if(req.method==='POST'&&url.pathname==='/v1/agenda/appointments/status'){rpc='erp_agenda_update_status_v1';parse=statusParams;}
  else if(req.method==='POST'&&url.pathname==='/v1/agenda/availability'){rpc='erp_agenda_availability_v1';parse=availabilityParams;}
  else if(req.method==='POST'&&url.pathname==='/v1/agenda/conflicts'){rpc='erp_agenda_conflicts_v1';parse=conflictParams;}
  else return fail(res,404,'Rota não encontrada.');
  const auth=req.headers.authorization;if(typeof auth!=='string'||auth.length>8192||!/^Bearer [^\s]+$/i.test(auth))return fail(res,401,'Autenticação necessária.');
  if(req.method==='POST'&&url.search)throw forbidden();const params=parse(req.method==='POST'?await readJson(req):undefined);
  const upstream=await fetchImpl(`${supabaseUrl}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:publishableKey,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(8000),redirect:'error'});
  const data=await upstream.json().catch(()=>null);
  if(!upstream.ok){const code=data?.code;if(code==='23P01')return fail(res,409,AGENDA_CONFLICT_MESSAGE);if(code==='23505')return fail(res,409,'Chave de idempotência já utilizada com outra operação.');if(upstream.status===401)return fail(res,401,'Sessão inválida.');if(code==='42501'||upstream.status===403)return fail(res,403,'Acesso negado.');if(['22023','22007','22008','22P02'].includes(code))return fail(res,400,'Parâmetros, horário ou status inválidos.');return fail(res,503,unavailable);}
  let payload;try{payload=validEnvelope(data,rpc,params);}catch{return fail(res,503,unavailable);}
  if(!payload.success)return send(res,payload.message===AGENDA_CONFLICT_MESSAGE?409:400,payload);return send(res,200,payload);
 }catch(e){return fail(res,e.status??503,e.status?e.message:unavailable);}});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const config=configFromEnv(process.env),port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT inválida');createAgendaServer(config).listen(port,'0.0.0.0',()=>console.log('Meu Bichu Work Agenda API v1 iniciada.'));}
