// CRM expiry lead query / Cycle 023 integration tests.
// Runs against isolated database; no live services or credentials used.
import assert from 'node:assert/strict';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const native = process.argv.includes('--native');
let cluster, db, dir;
if (native) {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const listener = createServer();
  await new Promise((resolve, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', resolve); });
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-stock-pg-'));
  cluster = new EmbeddedPostgres({ databaseDir: join(dir, 'data'), user: 'postgres', password: randomBytes(24).toString('hex'), port, persistent: false, autoRehydrateSymlinks: true, postgresFlags: ['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories='], onLog: m => { if (process.env.ERP_DEBUG_NATIVE) console.error(m); }, onError: e => console.error(e) });
  try {
    await cluster.initialise(); await cluster.start();
    const c = cluster.getPgClient(); await c.connect();
    db = { query: (...args) => c.query(...args), exec: s => c.query(s), close: async () => { await c.end(); await cluster.stop(); await rm(dir,{recursive:true,force:true}); } };
  } catch (error) { try { await cluster.stop(); } catch {} await rm(dir,{recursive:true,force:true}); throw error; }
} else db = new PGlite({ extensions: { btree_gist } });
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const q = (s,p=[]) => db.query(s,p);
const claims = (n,aal='aal2') => JSON.stringify({sub:id(n),session_id:id(n+100),aal});
const login = async (n,aal) => {
  await db.exec('reset role; set role authenticated');
  await q("select set_config('request.jwt.claims',$1,false)",[claims(n,aal)]);
};
let passed=0;
const check = async (label, fn) => { await fn(); console.log('PASS '+label); passed++; };
const purchaseCommand = async(action,payload,unit=11,key=randomUUID()) => (await q('select public.erp_purchase_command_v1($1,$2,$3::jsonb,$4) r',[id(unit),action,JSON.stringify(payload),key])).rows[0].r;
const dateAfter = async days => (await q("select ((now() at time zone 'America/Sao_Paulo')::date + $1::int)::text d",[days])).rows[0].d;
const migrationDir = new URL('../../supabase/migrations/',import.meta.url);
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  for(const file of (await readdir(migrationDir)).filter(n=>n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(file,migrationDir),'utf8'));
  for(let n=1;n<=4;n++){await q('insert into auth.users values($1)',[id(n)]);await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]);}
  for(const c of [10,20])await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','petshop')",[id(c)]);
  for(const [u,c] of [[11,10],[12,10],[21,20]])await q("insert into public.erp_units(id,company_id,name,timezone_name) values($1,$2,'Local QA','America/Sao_Paulo')",[id(u),id(c)]);
  for(const [n,c,u,role] of [[1,10,null,'owner'],[2,10,11,'reception'],[3,20,null,'owner'],[4,10,12,'manager']])await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  for(const [t,c,u] of [[31,10,11],[32,10,11],[33,10,11],[34,10,12]])await q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,'Tutor QA','11900000000')",[id(t),id(c),id(u)]);
  await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,'Pet QA','canino')",[id(41),id(10),id(11),id(31)]);
  await login(1);
  const lead=async(unit=11)=>(await q('select public.erp_crm_expiry_leads_v1($1) r',[id(unit)])).rows[0].r;
  const cmd=async(action,payload,unit=11)=>(await q('select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r',[id(unit),action,JSON.stringify(payload),randomUUID()])).rows[0].r;
  const stock=async(action,payload)=>(await q('select public.erp_stock_command_v1($1,$2,$3::jsonb,$4) r',[id(11),action,JSON.stringify(payload),randomUUID()])).rows[0].r;
  const stockWs=async()=>(await q("select public.erp_stock_query_v1($1,'workspace','{}') r",[id(11)])).rows[0].r;
  const consume=async(t, name, unit=11)=>{
    const payload={tutorId:id(t),items:[{name,amountCents:10000}]};
    const terms=(await q("select public.erp_crm_query_v1($1,'purchase.preview',$2::jsonb) r",[id(unit),JSON.stringify(payload)])).rows[0].r;
    await cmd('purchase.record',{...payload,externalRef:randomUUID(),paidCents:terms.paidCents,previewToken:terms.previewToken},unit);
  };
  const product=(await purchaseCommand('product.create',{name:'Ração QA',sku:'QA-001',unit:'un',minQuantity:1,referenceCost:10})).id;
  await check('Nada é sugerido sem lote e histórico',async()=>{assert.deepEqual((await lead()).leads,[]);});
  await consume(31,'RAÇÃO QA'); await consume(32,'Ração QA'); await consume(33,'Outro item'); await consume(34,'Ração QA',12);
  for(const [t,u] of [[31,11],[33,11],[34,12]])await cmd('consent.set',{tutorId:id(t),granted:true},u);
  for(const d of [91,90,60,30,1,0,-1])await stock('stock.in',{productId:product,quantity:1,reason:'QA lead',lotCode:'QA-'+d,expiresOn:await dateAfter(d)});
  await stock('stock.in',{productId:product,quantity:1,reason:'QA sem validade'});
  await check('Somente lotes elegíveis, histórico exato, consentimento e unidade; faixas 10/20/30',async()=>{
    const w=await lead();assert.equal(w.asOf,await dateAfter(0));assert.equal(w.truncated,false);assert.equal(w.leads.length,4);
    assert.deepEqual(w.leads.map(l=>l.discountPercent),[30,30,20,10]);assert.ok(w.leads.every(l=>l.tutorId===id(31)&&l.productId===product&&l.petNames.includes('Pet QA')));
    assert.deepEqual((await lead(12)).leads,[]);
  });
  await check('Zerar saldo e revogar consentimento removem sugestões',async()=>{
    const lot=(await stockWs()).lots.find(l=>l.lotCode==='QA-30');
    await stock('stock.out',{lotId:lot.id,quantity:1,reason:'QA baixa',purpose:'sale'});
    assert.equal((await lead()).leads.length,3);
    await cmd('consent.set',{tutorId:id(31),granted:false});
    assert.deepEqual((await lead()).leads,[]);
    await cmd('consent.set',{tutorId:id(31),granted:true});
    assert.equal((await lead()).leads.length,3);
  });
  await check('Nomes de catálogo ambíguos não podem gerar sugestões',async()=>{
    await purchaseCommand('product.create',{name:'RAÇÃO QA',sku:'QA-002',unit:'un',minQuantity:1,referenceCost:10});
    assert.deepEqual((await lead()).leads,[]);
  });
  await check('AAL2, acesso por papel e segregação tenant',async()=>{
    await login(1,'aal1');await assert.rejects(lead(),{code:'42501'});
    await login(1);await assert.rejects(lead(21),{code:'42501'});
    await login(2);await assert.rejects(lead(),{code:'42501'});
    await login(3);await assert.rejects(lead(),{code:'42501'});
    await login(4);await assert.rejects(lead(),{code:'42501'});
    await db.exec('reset role;set role anon');await assert.rejects(lead(),{code:'42501'});
  });
  console.log(`CRM expiry leads ${native?'native PostgreSQL':'PGlite'}: ${passed}/${passed} passed`);
} finally {await db.close();}
