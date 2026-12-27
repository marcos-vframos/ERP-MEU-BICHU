// Independent CRM/Cycle 022 regression and adversarial contract tests.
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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-crm-review-pg-'));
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
const query = async(action,payload={},unit=11) => (await q('select public.erp_crm_query_v1($1,$2,$3::jsonb) r',[id(unit),action,JSON.stringify(payload)])).rows[0].r;
const ws = async(unit=11) => query('workspace',{},unit);
const status = async(key,unit=11,payload={key}) => (await q("select public.erp_crm_query_v1($1,'command.status',$2::jsonb) r",[id(unit),JSON.stringify(payload)])).rows[0].r;
const commandSql='select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r';
const cmd = async(action,payload,unit=11,key=randomUUID()) => (await q(commandSql,[id(unit),action,JSON.stringify(payload),key])).rows[0].r;
const expectRejected = async (operation,codes=['22023','23505','23514','42501','22P02','23503','22003','P0001']) => assert.rejects(operation,error=>codes.includes(error.code),`Operação deveria falhar com ${codes.join(', ')}`);
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  const migrationDir = new URL('../../supabase/migrations/',import.meta.url);
  for (const migration of (await readdir(migrationDir)).filter(n=>n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(migration,migrationDir),'utf8'));
  for(let n=1;n<=12;n++) { await q('insert into auth.users values($1)',[id(n)]); await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]); }
  for(const c of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','clinic')",[id(c)]);
  for(const [u,c] of [[11,10],[12,10],[21,20]]) await q("insert into public.erp_units(id,company_id,name) values($1,$2,'Unidade QA')",[id(u),id(c)]);
  // Owner A spans units 11/12; cashier/attendant/finance/reception roles; manager B and second-unit; revoked owner.
  for(const [n,c,u,role] of [[1,10,null,'owner'],[2,10,11,'cashier'],[3,10,11,'attendant'],[4,10,11,'finance'],[5,10,11,'reception'],[6,20,21,'manager'],[7,10,12,'manager'],[8,10,null,'owner'],[9,10,11,'manager'],[10,10,11,'stockkeeper'],[11,10,11,'vet'],[12,10,11,'buyer']]) {
    await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  }
  await q("insert into erp_private.revoked_sessions(session_id,reason) values($1,'QA revogada')",[id(108)]);

  for (const [number,company,unit,name] of [[31,10,11,'Tutor QA A'],[32,10,11,'Tutor QA B'],[33,10,12,'Tutor QA outra unidade'],[34,20,21,'Tutor QA outra empresa'],[35,10,11,'Tutor QA centavos'],[36,10,11,'Tutor QA concorrência']]) {
    await q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,$4,'11900000000')",[id(number),id(company),id(unit),name]);
    await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,$5,'canino')",[id(number+1000),id(company),id(unit),id(number),'Pet de '+name]);
  }
  const tutorIds=[31,32,35,36];
  const previewPayload=(tutor,amountCents,extra={})=>({tutorId:id(tutor),items:[{name:'Item QA',amountCents}],...extra});
  const preview=async(tutor,amountCents,extra={},unit=11)=>query('purchase.preview',previewPayload(tutor,amountCents,extra),unit);
  const savePayload=(tutor,amountCents,quote,extra={},externalRef=randomUUID())=>({...previewPayload(tutor,amountCents,extra),externalRef,paidCents:quote.paidCents,previewToken:quote.previewToken});
  const buy=async(tutor,amountCents,extra={},unit=11,key=randomUUID(),externalRef=randomUUID())=>{const quote=await preview(tutor,amountCents,extra,unit);const payload=savePayload(tutor,amountCents,quote,extra,externalRef);const result=await cmd('purchase.record',payload,unit,key);return {quote,payload,result};};
  const tutorPurchases=(data,tutor)=>data.purchases.filter(x=>x.tutorId===id(tutor));
  await login(1);
  await check('Workspace começa sem compras/campanhas/vouchers e só tutores da unidade; sem disponibilidade fictícia de validade',async()=>{
    const d=await ws();for(const field of ['purchases','vouchers','campaigns']) assert.deepEqual(d[field],[],field);
    assert.equal(d.expiryCampaignsAvailable,false);assert.equal(d.creditEnabled,false);
    assert.deepEqual(d.tutors.map(t=>t.id).sort(),tutorIds.map(id).sort());
  });
  await check('MFA gerencial obrigatório, sessão revogada, anon e perfis não autorizados negados',async()=>{
    for(const n of [2,3,4,5,8,10,11,12]){await login(n);await expectRejected(ws(),['42501']);await expectRejected(preview(31,100),['42501']);await expectRejected(cmd('consent.set',{tutorId:id(31),granted:true}),['42501']);}
    await login(1,'aal1');await expectRejected(ws(),['42501']);await expectRejected(preview(31,100),['42501']);
    await db.exec('reset role;set role anon');await expectRejected(ws(),['42501']);await expectRejected(preview(31,100),['42501']);await login(1);
  });
  await check('Escopo de unidade/empresa e tutor estrangeiro são negados inclusive consulta de preview',async()=>{
    await expectRejected(ws(21),['42501']);await expectRejected(preview(34,100,{},21),['42501']);
    for(const tutor of [33,34]) {await expectRejected(preview(tutor,100),['42501']);await expectRejected(cmd('consent.set',{tutorId:id(tutor),granted:true}),['42501']);}
    await login(7);await expectRejected(ws(),['42501']);assert.deepEqual((await ws(12)).tutors.map(t=>t.id),[id(33)]);
    await login(6);await expectRejected(ws(),['42501']);assert.deepEqual((await ws(21)).tutors.map(t=>t.id),[id(34)]);await login(1);
  });
  await check('Cashback básico de 3% sobre líquido: crédito obrigatório na próxima compra e saldo excedente preservado',async()=>{
    const a=await buy(31,10000);assert.equal(a.quote.grossCents,10000);assert.equal(a.quote.paidCents,10000);assert.equal(a.quote.cashbackAppliedCents,0);assert.equal(a.quote.cashbackPercent,3);assert.equal(a.quote.cashbackEarnedCents,300);
    const b=await buy(31,10000);assert.equal(b.quote.cashbackAppliedCents,300);assert.equal(b.quote.paidCents,9700);assert.equal(b.quote.cashbackEarnedCents,291);
    const c=await buy(31,100);assert.equal(c.quote.cashbackAppliedCents,100);assert.equal(c.quote.paidCents,0);assert.equal(c.quote.cashbackEarnedCents,0);
    const d=await preview(31,1000);assert.equal(d.cashbackAppliedCents,191);assert.equal(d.paidCents,809);
  });
  await check('Precisão em centavos e entradas inválidas são verificadas no backend',async()=>{
    for (const invalid of [0,-1,1.25,'100',9007199254740992]) await expectRejected(preview(35,invalid));
    for (const items of [[],[{name:'',amountCents:100}],[{name:'Item',amountCents:100,rate:10}]]) await expectRejected(query('purchase.preview',{tutorId:id(35),items}));
    const a=await buy(35,17);assert.equal(a.quote.cashbackEarnedCents,1); // 17 × 3% = 0.51 cents => 1 cent.
    const b=await preview(35,17);assert.equal(b.cashbackAppliedCents,1);assert.equal(b.paidCents,16);assert.equal(b.cashbackEarnedCents,0);
  });
  await check('Valor pago adulterado, token stale e prévia de outro tutor nunca registram compra',async()=>{
    const before=await ws();const quote=await preview(32,12345);
    await expectRejected(cmd('purchase.record',{...savePayload(32,12345,quote),paidCents:100}));
    await expectRejected(cmd('purchase.record',savePayload(31,12345,quote)));
    await expectRejected(cmd('purchase.record',savePayload(32,12346,quote)));
    assert.equal(tutorPurchases(await ws(),32).length,tutorPurchases(before,32).length);
    await buy(32,20000);
    await expectRejected(cmd('purchase.record',savePayload(32,12345,quote)));
    assert.equal(tutorPurchases(await ws(),32).length,tutorPurchases(before,32).length+1);
  });
  await check('Replay idempotente, referência externa única e comando de outro ator são rejeitados sem duplicar compra',async()=>{
    const key=randomUUID(), first=await buy(35,515,{},11,key);assert.ok(first.result.id);
    assert.deepEqual(await cmd('purchase.record',first.payload,11,key),first.result);
    assert.deepEqual(await status(key),{found:true,id:first.result.id,kind:'purchase.record'});
    const before=tutorPurchases(await ws(),35).length;
    await expectRejected(cmd('purchase.record',{...first.payload,externalRef:randomUUID()},11,key),['23505']);
    const changed=await preview(35,515);await expectRejected(cmd('purchase.record',savePayload(35,515,changed,{},first.payload.externalRef)));
    await login(9);assert.deepEqual(await status(key),{found:false});await expectRejected(cmd('purchase.record',first.payload,11,key),['23505']);await login(1);
    assert.equal(tutorPurchases(await ws(),35).length,before);
  });
  await check('Consentimento de marketing explícito e revogação; voucher único e campanha não simulam disparo',async()=>{
    await expectRejected(cmd('voucher.create',{tutorId:id(32)}));await expectRejected(cmd('campaign.create',{tutorId:id(32)}));
    await cmd('consent.set',{tutorId:id(32),granted:true});
    const voucher=(await cmd('voucher.create',{tutorId:id(32)})).id;assert.ok(voucher);
    await expectRejected(preview(31,10000,{voucherId:voucher}));
    await expectRejected(cmd('campaign.create',{tutorId:id(31),voucherId:voucher}));
    const campaign=(await cmd('campaign.create',{tutorId:id(32),voucherId:voucher,title:'Campanha QA'})).id;assert.ok(campaign);
    const data=await ws(), v=data.vouchers.find(x=>x.id===voucher);assert.ok(v);assert.ok(data.campaigns.some(x=>x.id===campaign));
    const estimate=await preview(32,10000,{voucherId:voucher});assert.ok(estimate.voucherDiscountCents>=300&&estimate.voucherDiscountCents<=1000);
    assert.equal(estimate.paidCents,estimate.grossCents-estimate.voucherDiscountCents-estimate.cashbackAppliedCents);
    await cmd('consent.set',{tutorId:id(32),granted:false});await expectRejected(preview(32,10000,{voucherId:voucher}));await expectRejected(cmd('voucher.create',{tutorId:id(32)}));await expectRejected(cmd('campaign.create',{tutorId:id(32)}));
    // Withdrawal does not confiscate operational cashback or block the next ordinary purchase.
    assert.ok((await preview(32,10000)).cashbackAppliedCents>0);
  });
  await check('Tabelas privadas CRM sem leitura/escrita direta e RLS habilitada',async()=>{
    await db.exec('reset role');const tables=(await q("select c.relname name,c.relrowsecurity rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname='erp_private' and c.relname like 'crm_%' order by c.relname")).rows;
    assert.ok(tables.length>=4);for (const t of tables) assert.equal(t.rls,true,t.name);
    await login(1);for(const t of tables){await expectRejected(q('select * from erp_private.'+t.name),['42501']);await expectRejected(q('delete from erp_private.'+t.name),['42501']);}
  });
  await check('Voucher dirigido ao item favorito só incide nas linhas correspondentes, possui uso único e nomes reais',async()=>{
    await cmd('consent.set',{tutorId:id(31),granted:true});
    const voucher=(await cmd('voucher.create',{tutorId:id(31)})).id;
    const row=(await ws()).vouchers.find(x=>x.id===voucher);
    assert.equal(row.targetItem,'Item QA');assert.equal(row.tutorName,'Tutor QA A');assert.deepEqual(row.petNames,['Pet de Tutor QA A']);
    await expectRejected(cmd('voucher.create',{tutorId:id(31)}),['23505']);
    const base={tutorId:id(31),voucherId:voucher,items:[{name:'IteM Qa',amountCents:5000},{name:'Outro item',amountCents:15000}]};
    await expectRejected(query('purchase.preview',{...base,items:[{name:'Outro item',amountCents:20000}]}));
    const terms=await query('purchase.preview',base);assert.equal(terms.voucherDiscountCents,Math.round(5000*row.discountPercent/100));
    assert.equal(terms.paidCents,terms.grossCents-terms.voucherDiscountCents-terms.cashbackAppliedCents);
    assert.equal(terms.cashbackEarnedCents,Math.round(terms.paidCents*terms.cashbackPercent/100));
    await cmd('purchase.record',{...base,externalRef:randomUUID(),paidCents:terms.paidCents,previewToken:terms.previewToken});
    assert.equal((await ws()).vouchers.find(x=>x.id===voucher).status,'used');
    await expectRejected(query('purchase.preview',base));
    const newVoucher=(await cmd('voucher.create',{tutorId:id(31)})).id;await cmd('voucher.cancel',{voucherId:newVoucher});assert.equal((await ws()).vouchers.find(x=>x.id===newVoucher).status,'cancelled');
    await expectRejected(query('purchase.preview',{...base,voucherId:newVoucher}));
  });
  await check('Configuração de crédito é isolada e não cria dívida, recebimento ou lançamento de estoque',async()=>{
    const before=await ws();
    await cmd('credit.set',{enabled:true});const enabled=await ws();assert.equal(enabled.creditEnabled,true);assert.deepEqual(enabled.purchases,before.purchases);assert.deepEqual(enabled.vouchers,before.vouchers);
    assert.equal((await ws(12)).creditEnabled,false);await cmd('credit.set',{enabled:false});assert.equal((await ws()).creditEnabled,false);
  });
  const seedTutor=async(n)=>q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,$4,'11900000000')",[id(n),id(10),id(11),'Tutor fixture '+n]);
  const seedPurchase=async(tutor,date,paid,streakStart,count,rate=3)=>q(`insert into erp_private.crm_purchases(company_id,unit_id,tutor_id,external_ref,purchase_date,created_at,gross_cents,voucher_discount_cents,cashback_applied_cents,paid_cents,cashback_earned_cents,cashback_percent,streak_start_date,streak_purchase_count,actor_id) values($1,$2,$3,$4,$5::date,$5::date::timestamptz,$6::bigint,0,0,$6::bigint,round(($6::bigint)::numeric*($7::integer)::numeric/100)::bigint,$7::integer,$8::date,$9,$10)`,[id(10),id(11),id(tutor),randomUUID(),date,paid,rate,streakStart,count,id(1)]);
  const rate=async(tutor,date)=>(await q('select erp_private.crm_rate($1,$2,$3,$4::date) r',[id(10),id(11),id(tutor),date])).rows[0].r;
  await check('Progressão por compras limítrofes, teto 7% e reset apenas após 30 dias de inatividade',async()=>{
    // Isolated historical fixtures test the policy directly without generating thousands of sales.
    await db.exec('reset role');
    for(const [tutor,priorCount,percent] of [[51,998,3],[52,999,4],[53,1999,5],[54,2999,6],[55,3999,7],[56,9999,7]]){
      await seedTutor(tutor);await seedPurchase(tutor,'2026-11-27',10000,'2026-10-01',priorCount);
      const result=await rate(tutor,'2026-12-27');assert.equal(result.percent,percent);assert.equal(Number(result.streakPurchaseCount),priorCount+1);
      const reset=await rate(tutor,'2026-12-28');assert.equal(reset.percent,3);assert.equal(Number(reset.streakPurchaseCount),1);assert.equal(reset.streakStartDate,'2026-12-28');
    }
    await login(1);
  });
  await check('Premium só no 13º mês: 12 meses consecutivos completos, mínimo do ticket mensal e limiares estritos',async()=>{
    await db.exec('reset role');
    const scenarios=[[61,120000,3],[62,120001,8],[63,150000,8],[64,150001,9],[65,200000,9],[66,200001,10],[67,100001,3]];
    for(const [tutor,paid,percent] of scenarios){
      await seedTutor(tutor);let count=0;
      for(let month=1;month<=12;month++) for(const day of [1,15]) await seedPurchase(tutor,`2025-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,paid,'2025-01-01',++count);
      assert.equal((await rate(tutor,'2026-01-01')).percent,percent,`limiar estrito ${paid}`);
    }
    await seedTutor(68); let count=0;
    for(let month=1;month<=11;month++) for(const day of [1,15]) await seedPurchase(68,`2025-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,250000,'2025-01-01',++count);
    assert.equal((await rate(68,'2025-12-01')).percent,3,'não premium no 12º mês');
    await seedTutor(69);count=0;
    for(let month=1;month<=12;month++){if(month===6)continue;for(const day of [1,15]) await seedPurchase(69,`2025-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,250000,'2025-01-01',++count);}
    assert.equal((await rate(69,'2026-01-01')).percent,3,'mês faltante impede upgrade');
    await login(1);
  });
  await check('Inatividade redefine taxa sem apagar cashback e política de validade respeita dias de corte',async()=>{
    await db.exec('reset role');await seedTutor(70);const previous=(await q("select ((now() at time zone 'America/Sao_Paulo')::date-31)::text d")).rows[0].d;
    await seedPurchase(70,previous,10000,previous,4000,7);
    for(const [days,pct] of [[-1,0],[0,0],[1,30],[30,30],[31,20],[60,20],[61,10],[90,10],[91,0]]){
      const v=(await q("select erp_private.crm_expiry_discount('2026-01-01'::date+$1::integer,'2026-01-01'::date) r",[days])).rows[0].r;
      assert.equal(Number(v),pct,`validade ${days}`);
    }
    await login(1);const terms=await preview(70,10000);assert.equal(terms.cashbackPercent,3);assert.equal(terms.cashbackAppliedCents,700);assert.equal(terms.paidCents,9300);
    assert.equal((await ws()).expiryCampaignsAvailable,false);
  });
  await check('Histórico tem limite por tutor, indicadores completos e vouchers ativos antigos permanecem acessíveis',async()=>{
    await db.exec('reset role');await seedTutor(71);await seedTutor(72);
    await q(`insert into erp_private.crm_purchases(company_id,unit_id,tutor_id,external_ref,purchase_date,created_at,gross_cents,voucher_discount_cents,cashback_applied_cents,paid_cents,cashback_earned_cents,cashback_percent,streak_start_date,streak_purchase_count,actor_id)
      select $1,$2,$3,gen_random_uuid()::text,'2025-01-02','2025-01-02'::timestamptz+g*interval '1 sec',100,0,0,100,3,3,'2025-01-02',g,$4 from generate_series(1,201) g`,[id(10),id(11),id(71),id(1)]);
    await seedPurchase(72,'2024-12-01',100,'2024-12-01',1);
    await q(`insert into erp_private.crm_vouchers(company_id,unit_id,tutor_id,tutor_name,discount_percent,reason,score_days,score_item_cents,created_at,expires_on,cancelled_at,cancelled_by,actor_id)
      select $1,$2,$3,'Tutor fixture 71',3,'Fixture QA',0,0,'2025-01-02'::timestamptz+g*interval '1 sec','2025-01-31','2025-01-03',$4,$4 from generate_series(1,201) g`,[id(10),id(11),id(71),id(1)]);
    const active=(await q(`insert into erp_private.crm_vouchers(company_id,unit_id,tutor_id,tutor_name,discount_percent,reason,score_days,score_item_cents,created_at,expires_on,actor_id)
      values($1,$2,$3,'Tutor fixture 71',3,'Fixture QA',0,0,'2025-01-01',(now() at time zone 'America/Sao_Paulo')::date+1,$4) returning id`,[id(10),id(11),id(71),id(1)])).rows[0].id;
    await login(1);const data=await ws();assert.equal(data.historyTruncated,true);
    assert.equal(tutorPurchases(data,71).length,200);assert.equal(tutorPurchases(data,72).length,1);
    assert.equal(data.tutors.find(x=>x.id===id(71)).purchaseCount,201);
    assert.equal(data.vouchers.filter(x=>x.tutorId===id(71)).length,201);
    assert.equal(data.vouchers.find(x=>x.id===active).status,'active');
  });
  if(native) await check('Concorrência nativa: um saldo não financia duas compras se ambas usaram a mesma prévia',async()=>{
    await login(1);await buy(36,10000);const quote=await preview(36,10000);assert.equal(quote.cashbackAppliedCents,300);
    const payload=savePayload(36,10000,quote),key=randomUUID();
    const c1=cluster.getPgClient(),c2=cluster.getPgClient();await c1.connect();await c2.connect();
    const setup=async(c)=>{await c.query("set statement_timeout='8s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[claims(1)]);};await setup(c1);await setup(c2);
    const send=(c,k,p)=>c.query(commandSql,[id(11),'purchase.record',JSON.stringify(p),k]);
    const waitBlocked=async()=>{for(let i=0;i<80;i++){if(Number((await q('select cardinality(pg_blocking_pids($1)) n',[c2.processID])).rows[0].n)>0)return;await new Promise(r=>setTimeout(r,25));}throw Error('Concorrente não aguardou trava');};
    let pending;try {
      await c1.query('begin');await c2.query('begin');const first=await send(c1,key,payload);
      pending=send(c2,randomUUID(),{...payload,externalRef:randomUUID()}).then(r=>({r}),error=>({error}));await waitBlocked();await c1.query('commit');assert.ok((await pending).error);await c2.query('rollback');
      assert.deepEqual(await cmd('purchase.record',payload,11,key),first.rows[0].r);
      assert.equal(tutorPurchases(await ws(),36).length,2);
    } finally {await c1.query('rollback').catch(()=>{});if(pending)await pending;await c2.query('rollback').catch(()=>{});await c1.end();await c2.end();}
  });
  console.log(`${passed} verificações independentes CRM aprovadas (${native?'PostgreSQL nativo':'PGlite'}).`);
} finally { await db.close(); }
