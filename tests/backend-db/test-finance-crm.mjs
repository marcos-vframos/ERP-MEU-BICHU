// Financeiro e CRM — custos auditáveis e isolamento.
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
  const report=async(u=11,from=null,to=null,offset=0)=>(await q('select public.erp_finance_discounts_v1($1,$2,$3,$4) r',[id(u),from,to,offset])).rows[0].r;
  const save=async(payload,key=randomUUID(),u=11)=>(await q('select public.erp_finance_cost_v1($1,$2::jsonb,$3) r',[id(u),JSON.stringify(payload),key])).rows[0].r;
  const crm=async(action,payload)=>(await q('select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r',[id(11),action,JSON.stringify(payload),randomUUID()])).rows[0].r;
  const ws=async()=>(await q("select public.erp_finance_query_v1($1,'workspace','{}') r",[id(11)])).rows[0].r;
  const consume=async(reference,amount,voucherId)=>{
    const payload={tutorId:id(31),items:[{name:'Alimento QA',amountCents:amount}],...(voucherId?{voucherId}:{})};
    const terms=(await q("select public.erp_crm_query_v1($1,'purchase.preview',$2::jsonb) r",[id(11),JSON.stringify(payload)])).rows[0].r;
    return (await crm('purchase.record',{...payload,externalRef:reference,paidCents:terms.paidCents,previewToken:terms.previewToken})).id;
  };
  let a,b;
  await check('Comprovantes externos não geram entrada em caixa',async()=>{
    const before=await ws();assert.equal((await report()).total,0);
    a=await consume('CRM-100',10000);
    await crm('consent.set',{tutorId:id(31),granted:true});
    const voucher=await crm('voucher.create',{tutorId:id(31)});
    b=await consume('CRM-101',10000,voucher.id);
    assert.deepEqual(await ws(),before);
    const r=await report();assert.equal(r.total,2);assert.equal(r.grossCents,20000);assert.equal(r.voucherCents,300);assert.equal(r.redeemedCents,300);assert.equal(r.earnedCents,582);assert.equal(r.paidCents,19400);
  });
  const op={purchaseId:a,expectedRevision:0,directCents:5000,otherCents:500,reason:'Nota fiscal'},key=randomUUID()
  await check('Margem incompleta e reenvio da revisão',async()=>{
    const res=await save(op,key);assert.deepEqual(await save(op,key),res);assert.equal((await report()).contributionCents,null)
    await assert.rejects(save(op),{code:'40001'});await assert.rejects(save({...op,reason:'Outro'},key),{code:'23505'})
    await save({...op,purchaseId:b});assert.equal((await report()).contributionCents,8400)
  })
  await check('Custo negativo rejeitado e prejuízo preservado',async()=>{
    await assert.rejects(save({...op,expectedRevision:1,directCents:-1}))
    await save({...op,expectedRevision:1,directCents:20000});assert.equal((await report()).contributionCents,-6600)
  })
  await check('Período, paginação e saldo zero',async()=>{
    const today=await dateAfter(0),tomorrow=await dateAfter(1)
    assert.equal((await report(11,today,today)).total,2);assert.equal((await report(11,tomorrow,tomorrow)).total,0)
    assert.equal((await report(11,null,null,1)).entries.length,1);await assert.rejects(report(11,today,null),{code:'22023'})
    await consume('CRM-102',100);assert.equal((await report()).entries.find(e=>e.reference==='CRM-102').paidCents,0)
  })
  await check('Isolamento, MFA e acesso direto',async()=>{
    await login(1,'aal1');await assert.rejects(report(),{code:'42501'});await assert.rejects(save(op),{code:'42501'})
    await login(1);assert.equal((await report(12)).total,0);await assert.rejects(save(op,randomUUID(),12),{code:'42501'})
    for(const n of [2,3,4]){await login(n);await assert.rejects(report(),{code:'42501'});await assert.rejects(save(op),{code:'42501'})}
    await assert.rejects(q('select * from erp_private.finance_cost_revisions'),{code:'42501'})
    await db.exec('reset role;set role anon');await assert.rejects(report(),{code:'42501'})
  })
  if(native)await check('Revisões simultâneas',async()=>{
    const clients=[cluster.getPgClient(),cluster.getPgClient()]
    try{
      for(const c of clients){await c.connect();await c.query("set statement_timeout='10s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[claims(1)])}
      const res=await Promise.allSettled(clients.map((c,i)=>c.query('select public.erp_finance_cost_v1($1,$2::jsonb,$3)',[id(11),JSON.stringify({...op,expectedRevision:2,directCents:7500+i}),randomUUID()])))
      assert.equal(res.filter(x=>x.status==='fulfilled').length,1);assert.equal(res.find(x=>x.status==='rejected').reason.code,'40001')
    }finally{await Promise.all(clients.map(c=>c.end()))}
  })
  console.log('Finance CRM '+passed+'/'+passed)
}finally{await db.close()}
