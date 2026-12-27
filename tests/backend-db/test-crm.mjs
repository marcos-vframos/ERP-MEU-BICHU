import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-crm-pg-'));
  cluster = new EmbeddedPostgres({ databaseDir: join(dir,'data'), user: 'postgres', password: randomBytes(24).toString('hex'), port, persistent: false, autoRehydrateSymlinks: true, postgresFlags: ['-c', 'listen_addresses=127.0.0.1','-c','unix_socket_directories='], onLog: m => { if(process.env.ERP_DEBUG_NATIVE) console.error(m); }, onError: e => console.error(e) });
  try {
    await cluster.initialise(); await cluster.start();
    const c = cluster.getPgClient(); await c.connect();
    db = { query: (...args) => c.query(...args), exec: s => c.query(s), close: async () => { await c.end(); await cluster.stop(); await rm(dir,{recursive:true,force:true}); } };
  } catch(e) { try { await cluster.stop(); } catch {} await rm(dir,{recursive:true,force:true}); throw e; }
} else db = new PGlite({ extensions: { btree_gist } });
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const q = (s, p = []) => db.query(s, p);
const login = async (n, aal = 'aal1') => {
  await db.exec('reset role; set role authenticated');
  await q("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub:id(n),session_id:id(n+100),aal})]);
};
let passed=0;
const check = async (label, fn) => { await fn(); console.log('PASS '+label); passed++; };
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  for (const file of ['20261221131332_erp_foundation.sql','20261221131340_erp_authorization.sql','20261221131346_erp_agenda_kernel.sql','20261221131354_erp_agenda_api_v1.sql','20261222134001_erp_agenda_registration.sql','20261222135254_ciclo_018_agenda_edits.sql','20261222182835_ciclo_019_registry.sql','20261222210906_ciclo_020_clinical.sql','20261226084000_ciclo_021_purchases.sql','20261226095000_ciclo_022_crm.sql']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
  }
  for(let n=1;n<=6;n++){await q('insert into auth.users values($1)',[id(n)]);await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]);}
  for(const c of [10,20])await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','petshop')",[id(c)]);
  for(const [u,c] of [[11,10],[12,10],[21,20]])await q("insert into public.erp_units(id,company_id,name) values($1,$2,'Local QA')",[id(u),id(c)]);
  for(const [n,c,u,role] of [[1,10,null,'owner'],[2,10,11,'manager'],[3,10,11,'reception'],[4,20,21,'manager'],[5,10,12,'manager'],[6,10,11,'manager']]) await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  for(const [t,c,u] of [[31,10,11],[32,10,11],[33,20,21],[34,10,12],[35,10,11],[36,10,11]])await q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,'Tutor QA','11900000000')",[id(t),id(c),id(u)]);
  await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,'Pet QA','canino')",[id(41),id(10),id(11),id(31)]);
  await q("insert into erp_private.revoked_sessions(session_id,reason) values($1,'QA')",[id(106)]);
  const query=async(action,payload={},unit=11)=>(await q('select public.erp_crm_query_v1($1,$2,$3) r',[id(unit),action,payload])).rows[0].r;
  const cmd=async(action,payload,key,unit=11)=>(await q('select public.erp_crm_command_v1($1,$2,$3,$4) r',[id(unit),action,payload,key])).rows[0].r;
  const ws=()=>query('workspace');const t31=id(31),t32=id(32);
  const purchase=async(tutorId,externalRef,items,key,voucherId)=>{const payload={tutorId,items,...(voucherId?{voucherId}:{})};const terms=await query('purchase.preview',payload);
    const record={...payload,externalRef,paidCents:terms.paidCents,previewToken:terms.previewToken};return {terms,record,result:await cmd('purchase.record',record,key)};};
  const item=(name,amountCents)=>({name,amountCents});
  let first,voucher,campaign;
  await check('MFA administrativo, escopo tenant/unidade, CRM vazio e crédito desligado por padrão',async()=>{
    await login(1);await assert.rejects(ws(),{code:'42501'});
    await login(1,'aal2');let w=await ws();assert.equal(w.creditEnabled,false);assert.equal(w.expiryCampaignsAvailable,false);assert.equal(w.tutors.length,4);assert.deepEqual(w.purchases,[]);
    await assert.rejects(query('workspace',{},21),{code:'42501'});assert.equal((await query('workspace',{},12)).tutors.length,1);
    await login(2,'aal2');await assert.rejects(query('workspace',{},12),{code:'42501'});await assert.rejects(query('purchase.preview',{tutorId:id(33),items:[item('X',100)]}),{code:'42501'});
    await login(3,'aal2');await assert.rejects(ws(),{code:'42501'});
  });
  await check('Prévia e consumo confirmado por pagamento externo conferido; cashback 3% e replay idempotente',async()=>{
    await login(2,'aal2');first=await purchase(t31,'Cupom-001',[item('Ração QA',10000)],'purchase-1');
    assert.equal(first.terms.cashbackPercent,3);assert.equal(first.terms.paidCents,10000);assert.equal(first.terms.cashbackEarnedCents,300);
    assert.deepEqual(await cmd('purchase.record',first.record,'purchase-1'),first.result);
    assert.equal((await query('command.status',{key:'purchase-1'})).id,first.result.id);
    assert.equal((await ws()).tutors.find(x=>x.id===t31).cashbackBalanceCents,300);
    assert.equal((await ws()).tutors.find(x=>x.id===t31).avgTicketCents,10000);
    await assert.rejects(cmd('purchase.record',{...first.record,externalRef:' CUPOM-001 '},'duplicate'),{code:'23505'});
  });
  await check('Desconto cashback integral obrigatório, resgate parcial quando saldo excede subtotal',async()=>{
    const p=await purchase(t31,'Cupom-002',[item('Areia',100)],'purchase-2');
    assert.equal(p.terms.cashbackAppliedCents,100);assert.equal(p.terms.paidCents,0);assert.equal(p.terms.cashbackEarnedCents,0);
    const p2=await purchase(t31,'Cupom-003',[item('Ração QA',10000)],'purchase-3');
    assert.equal(p2.terms.cashbackAppliedCents,200);assert.equal(p2.terms.paidCents,9800);assert.equal(p2.terms.cashbackEarnedCents,294);
    const w=await ws(),t=w.tutors.find(x=>x.id===t31);
    assert.equal(t.purchaseCount,3);assert.equal(t.avgTicketCents,6600);assert.equal(t.cashbackBalanceCents,294);assert.equal(t.favoriteItems[0].name,'Ração QA');assert.equal(t.favoriteItems[0].count,2);
  });
  await check('Rejeita voucher/campanha sem consentimento, registra consentimento e gera mensagem personalizada',async()=>{
    await assert.rejects(cmd('voucher.create',{tutorId:t31},'voucher-1'),{code:'42501'});
    await assert.rejects(cmd('campaign.create',{tutorId:t31},'campaign-1'),{code:'42501'});
    await cmd('consent.set',{tutorId:t31,granted:true},'consent-1');
    voucher=(await cmd('voucher.create',{tutorId:t31},'voucher-1')).id;
    await assert.rejects(cmd('voucher.create',{tutorId:t31},'voucher-duplicate'),{code:'23505'});
    campaign=(await cmd('campaign.create',{tutorId:t31,voucherId:voucher},'campaign-1')).id;
    const w=await ws(),draft=w.campaigns.find(x=>x.id===campaign),v=w.vouchers.find(x=>x.id===voucher);
    assert.equal(v.targetItem,'Ração QA');assert.equal(v.discountPercent,3);assert.equal(v.status,'active');
    assert.equal(draft.status,'draft');assert.match(draft.message,/Tutor QA/);assert.match(draft.message,/Pet QA/);
    assert.equal(draft.voucherId,voucher);
  });
  await check('Voucher de uso único, restrito ao alvo; desconto voucher antes do saldo de cashback',async()=>{
    await assert.rejects(query('purchase.preview',{tutorId:t32,voucherId:voucher,items:[item('Ração QA',10000)]}),{code:'42501'});
    await assert.rejects(query('purchase.preview',{tutorId:t31,voucherId:voucher,items:[item('Outro',10000)]}),{code:'22023'});
    const p=await purchase(t31,'Cupom-004',[item('RAÇÃO QA ',10000),item('Outro',10000)],'purchase-4',voucher);
    assert.equal(p.terms.grossCents,20000);assert.equal(p.terms.voucherDiscountCents,300);assert.equal(p.terms.cashbackAppliedCents,294);assert.equal(p.terms.paidCents,19406);assert.equal(p.terms.cashbackEarnedCents,582);
    assert.equal((await ws()).vouchers.find(x=>x.id===voucher).status,'used');
    await assert.rejects(query('purchase.preview',{tutorId:t31,voucherId:voucher,items:[item('Ração QA',10000)]}),{code:'22023'});
  });
  await check('Revogação de consentimento cancela voucher ativo sem apagar saldo; crédito opcional',async()=>{
    const v=(await cmd('voucher.create',{tutorId:t31},'voucher-2')).id;
    await cmd('consent.set',{tutorId:t31,granted:false},'consent-2');
    const w=await ws();assert.equal(w.vouchers.find(x=>x.id===v).status,'cancelled');assert.equal(w.tutors.find(x=>x.id===t31).cashbackBalanceCents,582);
    await assert.rejects(query('purchase.preview',{tutorId:t31,voucherId:v,items:[item('Ração QA',10000)]}),{code:'22023'});
    await cmd('credit.set',{enabled:true},'credit-1');assert.equal((await ws()).creditEnabled,true);
    await cmd('credit.set',{enabled:false},'credit-2');assert.equal((await ws()).creditEnabled,false);
  });
  await check('Previa vincula valores, itens, ator e estado; não registra valor comprovado divergente',async()=>{
    const payload={tutorId:t32,items:[item('Produto',10000)]},terms=await query('purchase.preview',payload);
    const p={...payload,externalRef:'Cupom-005',paidCents:terms.paidCents,previewToken:terms.previewToken};
    await assert.rejects(cmd('purchase.record',{...p,paidCents:9999},'stale'),{code:'22023'});
    await assert.rejects(cmd('purchase.record',{...p,items:[item('Outro',10000)]},'stale'),{code:'22023'});
    await login(1,'aal2');await assert.rejects(cmd('purchase.record',p,'stale'),{code:'22023'});
    await login(2,'aal2');await purchase(t32,'Cupom-006',[item('Produto',10000)],'purchase-6');
    await assert.rejects(cmd('purchase.record',p,'stale'),{code:'22023'});assert.deepEqual(await query('command.status',{key:'stale'}),{found:false});
  });
  await check('Limites de consumo, campos fechados, sessão revogada, auditoria e negação direta',async()=>{
    for(const items of [[],[item('X',0)],[item('X',1.1)],[item('X',1000000001)],[item('X',1000000000),item('Y',1)]])
      await assert.rejects(query('purchase.preview',{tutorId:t31,items}),{code:'22023'});
    await login(1,'aal2');assert.deepEqual(await query('command.status',{key:'purchase-1'}),{found:false});
    for(const table of ['crm_consents','crm_credit_settings','crm_vouchers','crm_purchases','crm_purchase_items','crm_campaigns','crm_commands'])
      await assert.rejects(q('select * from erp_private.'+table),{code:'42501'});
    await assert.rejects(q("select erp_private.crm_expiry_discount(current_date+30,current_date)"),{code:'42501'});
    await login(6,'aal2');await assert.rejects(ws(),{code:'42501'});
    await db.exec('reset role; set role anon');await assert.rejects(ws(),{code:'42501'});
  });
  await check('Regra futura de validade: 90/60/30 dias em 10/20/30%, sem desconto vencido/hoje',async()=>{
    await db.exec('reset role');
    for(const [days,rate] of [[-1,0],[0,0],[1,30],[30,30],[31,20],[60,20],[61,10],[90,10],[91,0]])
      assert.equal((await q("select erp_private.crm_expiry_discount(date '2027-01-01'+$1::int,date '2027-01-01') r",[days])).rows[0].r,rate);
  });
  await check('Faixas e inatividade: 1000ª compra eleva %, retorno após 31d reseta contagem e preserva registros',async()=>{
    await db.exec('reset role');
    await q("insert into erp_private.crm_purchases(company_id,unit_id,tutor_id,external_ref,purchase_date,gross_cents,voucher_discount_cents,cashback_applied_cents,paid_cents,cashback_earned_cents,cashback_percent,streak_start_date,streak_purchase_count,actor_id) values($1,$2,$3,'SeedQA','2025-01-01',10000,0,0,10000,300,3,'2025-01-01',999,$4)",[id(10),id(11),id(35),id(2)]);
    const rate=async(day)=>(await q("select erp_private.crm_rate($1,$2,$3,$4::date) r",[id(10),id(11),id(35),day])).rows[0].r;
    assert.equal((await rate('2025-01-31')).percent,4);
    const reset=await rate('2025-02-01');assert.equal(reset.percent,3);assert.equal(String(reset.streakPurchaseCount),'1');assert.equal(reset.streakStartDate,'2025-02-01');
  });
  if(native){
    await check('Concorrência real: mesmo preview não permite duas referências com mesmo saldo',async()=>{
      await login(2,'aal2');const input={tutorId:id(36),items:[item('Produto',10000)]},terms=await query('purchase.preview',input);
      const c1=cluster.getPgClient(),c2=cluster.getPgClient();await c1.connect();await c2.connect();
      try{
        for(const c of [c1,c2]){await c.query("set statement_timeout='10s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(2),session_id:id(102),aal:'aal2'})]);}
        const call=(c,key)=>c.query('select public.erp_crm_command_v1($1,$2,$3,$4) r',[id(11),'purchase.record',{...input,externalRef:key,paidCents:terms.paidCents,previewToken:terms.previewToken},key]);
        const results=await Promise.allSettled([call(c1,'race-1'),call(c2,'race-2')]);
        assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.code,'22023');
        assert.equal((await ws()).tutors.find(x=>x.id===id(36)).purchaseCount,1);
      }finally{await c1.end();await c2.end();}
    });
  }
  console.log(`PASS ${passed}/${passed} CRM (${native?'PostgreSQL nativo':'PGlite'})`);
} finally { await db.close(); }
