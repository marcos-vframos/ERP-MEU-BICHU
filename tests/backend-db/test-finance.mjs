// Independent finance/Cycle 024 migration and adversarial contract tests.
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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-finance-pg-'));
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
const purchaseQuery = async (unit=11) => (await q('select public.erp_purchase_query_v1($1,$2,$3::jsonb) r',[id(unit),'workspace',JSON.stringify({})])).rows[0].r;
const purchaseCommand = async(action,payload,unit=11,key=randomUUID()) => (await q('select public.erp_purchase_command_v1($1,$2,$3::jsonb,$4) r',[id(unit),action,JSON.stringify(payload),key])).rows[0].r;
const expectRejected = async (operation,codes=['22023','23505','23514','42501','22P02','23503','22003','P0001']) => assert.rejects(operation,error=>codes.includes(error.code),`Operação deveria falhar com ${codes.join(', ')}`);
const dateAfter = async days => (await q("select ((now() at time zone 'America/Sao_Paulo')::date + $1::int)::text d",[days])).rows[0].d;
const migrationDir = new URL('../../supabase/migrations/',import.meta.url);
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  const migrations=(await readdir(migrationDir)).filter(n=>n.endsWith('.sql')).sort();
  const financeMigration=migrations.find(n=>n.endsWith('ciclo_024_finance.sql'));
  assert.ok(financeMigration,'Migração 024 ausente');
  for (const migration of migrations.filter(n=>n<financeMigration)) await db.exec(await readFile(new URL(migration,migrationDir),'utf8'));
  for(let n=1;n<=9;n++) {
    await q('insert into auth.users values($1)',[id(n)]);
    await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]);
  }
  for(const c of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','clinic')",[id(c)]);
  for(const [u,c] of [[11,10],[12,10],[21,20]]) await q("insert into public.erp_units(id,company_id,name,timezone_name) values($1,$2,'Unidade QA','America/Sao_Paulo')",[id(u),id(c)]);
  for(const [n,c,u,role] of [[1,10,null,'owner'],[2,10,11,'buyer'],[3,10,11,'stockkeeper'],[4,10,11,'finance'],[5,10,11,'reception'],[6,20,21,'manager'],[7,10,12,'manager'],[8,10,null,'owner'],[9,10,11,'manager']]) {
    await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  }
  await q("insert into erp_private.revoked_sessions(session_id,reason) values($1,'QA revogada')",[id(108)]);
  await login(1);
  const supplier=(await purchaseCommand('supplier.create',{name:'Fornecedor QA'})).id;
  const product=(await purchaseCommand('product.create',{name:'Ração QA',sku:'QA-001',unit:'un',minQuantity:5,referenceCost:10})).id;
  const order=(await purchaseCommand('order.create',{supplierId:supplier,items:[{productId:product,quantity:20,unitCost:10}]})).id;
  await purchaseCommand('order.approve',{orderId:order});
  const item=(await purchaseQuery()).orders.find(x=>x.id===order).items[0].id;
  const receivePayload={orderId:order,items:[{itemId:item,quantity:4.5}]};
  const receiptKey=randomUUID();
  const receipt=(await purchaseCommand('order.receive',receivePayload,11,receiptKey)).id;
  assert.equal((await purchaseQuery()).stock.find(x=>x.productId===product).quantity,4.5);
  const beforePurchase=await purchaseQuery();
  await db.exec('reset role');
  await db.exec(await readFile(new URL(financeMigration,migrationDir),'utf8'));
  await login(1);
  const ws=async(payload={},u=11)=>(await q("select public.erp_finance_query_v1($1,'workspace',$2::jsonb) r",[id(u),JSON.stringify(payload)])).rows[0].r;
  const sql='select public.erp_finance_command_v1($1,$2,$3::jsonb,$4) r';
  const run=async(action,payload,key=randomUUID(),u=11)=>(await q(sql,[id(u),action,JSON.stringify(payload),key])).rows[0].r;
  const status=async key=>(await q("select public.erp_finance_query_v1($1,'command.status',$2::jsonb) r",[id(11),JSON.stringify({key})])).rows[0].r;
  const reconcile=async key=>(await q('select public.erp_finance_reconcile_v1($1,$2) r',[id(11),key])).rows[0].r;
  const today=await dateAfter(0),yesterday=await dateAfter(-1),tomorrow=await dateAfter(1);
  const invoice={direction:'receivable',amountCents:10025,dueDate:yesterday,description:'Serviço',counterparty:'Cliente',reference:'NF-01'};
  const paid=(titleId,amountCents,reference,paidOn=today)=>({titleId,amountCents,reference,paidOn,method:'pix'});
  const key=randomUUID();
  let manual,first;
  await check('Converte recebimentos anteriores sem alterar compras ou gerar saída em caixa',async()=>{
    assert.deepEqual(await purchaseQuery(),beforePurchase);
    const data=await ws();
    assert.equal(data.totals.payableCents,4500);
    assert.equal(data.titles[0].source,'purchase');
    assert.equal(data.titles[0].counterparty,'Fornecedor QA');
    assert.equal(data.titles[0].id,beforePurchase.payables[0].id);
    assert.equal(data.movements.length,0);
    await expectRejected(run('title.cancel',{titleId:data.titles[0].id,reason:'Erro'}),['23514']);
  });
  await check('Recebimento parcial gera obrigação única, com identificação e data próprias',async()=>{
    assert.equal((await purchaseCommand('order.receive',receivePayload,11,receiptKey)).id,receipt);
    await purchaseCommand('order.receive',{...receivePayload,dueDate:tomorrow});
    const d=await ws();assert.equal(d.titles.length,2);assert.equal(d.totals.payableCents,9000);
    assert.equal((await ws({from:tomorrow,to:tomorrow})).titles.length,1);
  });
  await check('Criação idempotente, referência única e isolamento da chave',async()=>{
    manual=await run('title.create',invoice,key);
    assert.deepEqual(await run('title.create',invoice,key),manual);
    assert.deepEqual(await status(key),{found:true,...manual});
    assert.deepEqual(await reconcile(key),{found:true,...manual});
    await expectRejected(run('title.create',{...invoice,reference:'NF-02'},key),['23505']);
    await expectRejected(run('title.create',{...invoice,reference:' nf-01 '}),['23505']);
    assert.equal((await ws()).totals.overdueReceivableCents,10025);
  });
  await check('MFA, isolamento entre unidades e empresas, sessão revogada, RLS e permissões',async()=>{
   for(const [n,aal] of [[1,'aal1'],[4,'aal1'],[2],[3],[5],[6],[7],[8]]) {
    await login(n,aal);
    await expectRejected(ws(),['42501']);await expectRejected(run('title.create',invoice),['42501']);
    await expectRejected(reconcile(key),['42501']);await expectRejected(status(key),['42501']);
   }
   await login(4);
   assert.equal((await ws()).titles.length,3);
   assert.deepEqual(await status(key),{found:false});
   await expectRejected(reconcile(key),['42501']);
   await expectRejected(run('title.create',invoice,key),['23505']);
   for(const tab of ['finance_titles','finance_movements','finance_commands']) {
    await expectRejected(q('select * from erp_private.'+tab),['42501']);
    assert.equal((await q("select relrowsecurity from pg_class where relname=$1",[tab])).rows[0].relrowsecurity,true);
   }
   await db.exec("reset role;set role anon");await expectRejected(ws(),['42501']);
   await expectRejected(run('title.create',invoice),['42501']);await expectRejected(reconcile(key),['42501']);
   await login(1);
   await expectRejected(run('title.settle',paid(manual.id,2,'QA'),randomUUID(),12),['42501']);
   assert.equal((await ws({},12)).titles.length,0);
  });
  await check('Recusa fração de centavo, tipos, datas, caracteres e propriedades indevidas',async()=>{
   for(const patch of [{amountCents:1.1},{amountCents:'100'},{amountCents:0},{amountCents:1e10},{dueDate:'2026-02-30'},{direction:'credit'},{counterparty:' \t\n'},{reference:'COMpRA:n'},{reference:'AB\nX'},{actorId:id(3)}]){
    await expectRejected(run('title.create',{...invoice,reference:'TEST',...patch}),['22023']);
   }
   await expectRejected(ws({from:today}),['22023']);await expectRejected(ws({from:tomorrow,to:today}),['22023']);
   await expectRejected(run('title.settle',paid(manual.id,1000,'A',tomorrow)),['22023']);
   await expectRejected(run('title.settle',{...paid(manual.id,100,'B'),method:'credit'}),['22023']);
   await expectRejected(run('title.settle',paid(manual.id,10026,'B')),['23514']);
  });
  await check('Baixa parcial em centavos, repetição após falha de rede e filtros independentes',async()=>{
   const data=paid(manual.id,4025,'BAIXA-01');
   first=await run('title.settle',data,'BAIXA');
   assert.deepEqual(await run('title.settle',data,'BAIXA'),first);
   await expectRejected(run('title.settle',data),['23505']);
   await expectRejected(run('title.cancel',{titleId:manual.id,reason:'Erro'}),['23514']);
   const d=await ws();
   assert.equal(d.totals.netCents,4025);assert.equal(d.totals.receivableCents,6000);
   assert.equal(d.titles.find(t=>t.id===manual.id).status,'partial');
   const prev=await ws({from:yesterday,to:yesterday});
   assert.equal(prev.totals.receivableCents,6000);assert.equal(prev.totals.netCents,0);
   assert.equal((await ws({from:today,to:today})).totals.receivableCents,0);
  });
  await check('Estorno inverso e imutável, com motivo, sem duplo estorno',async()=>{
   const args={settlementId:first.id,reason:'Pagamento errado'};
   const undo=await run('settlement.reverse',args);
   await expectRejected(run('settlement.reverse',args),['23514']);
   await expectRejected(run('settlement.reverse',{...args,settlementId:undo.id}),['23514']);
   const d=await ws();
   assert.equal(d.totals.netCents,0);assert.equal(d.totals.receivableCents,10025);
   assert.equal(d.movements.find(x=>x.id===first.id).reversed,true);
   assert.equal(d.movements.find(x=>x.id===undo.id).reason,args.reason);
  });
  await check('Retroatividade preserva o saldo de cada fechamento diário',async()=>{
   const old=await run('title.settle',paid(manual.id,10025,'ANT',yesterday));
   await run('settlement.reverse',{settlementId:old.id,reason:'Estorno de hoje'});
   for(const d of [yesterday,await dateAfter(-2)]) await expectRejected(run('title.settle',paid(manual.id,1,'NEG',d)),['23514']);
   await run('title.settle',paid(manual.id,10025,'HOJE'));
   assert.equal((await ws()).totals.receivableCents,0);
  });
  await check('Pagamento de compra e seu estorno não alteram os itens recebidos',async()=>{
   const purchase=beforePurchase.payables[0].id;
   const m=await run('title.settle',paid(purchase,4500,'SAIDA'));
   assert.equal((await ws()).totals.netCents,5525);
   await run('settlement.reverse',{settlementId:m.id,reason:'Restituição'});
   assert.equal((await ws()).totals.netCents,10025);
   assert.equal((await ws()).totals.payableCents,9000);
   assert.equal((await purchaseQuery()).stock.find(x=>x.productId===product).quantity,9);
  });
  await check('Cancelamento manual não movimenta caixa e impede liquidação posterior',async()=>{
   const c=await run('title.create',{...invoice,direction:'payable',reference:'CANCEL'});
   await run('title.cancel',{titleId:c.id,reason:'Cadastro incorreto'});
   await expectRejected(run('title.settle',paid(c.id,1,'CANCEL')),['23514']);
   assert.equal((await ws()).titles.find(x=>x.id===c.id).status,'cancelled');
   assert.equal((await ws()).totals.payableCents,9000);
  });
  await check('Reconciliação impede operação tardia e confirma operação já gravada',async()=>{
    const k=randomUUID();
    assert.deepEqual(await status(k),{found:false});
    for(const x of [await reconcile(k),await reconcile(k),await status(k)]) assert.deepEqual(x,{found:false,abandoned:true});
    await expectRejected(run('title.create',{...invoice,reference:'LATE'},k),['23505']);
    assert.deepEqual(await reconcile('BAIXA'),{found:true,...first});
  });
  if(native){
   const clients=[cluster.getPgClient(),cluster.getPgClient()];
   const send=(idx,act,body,k=randomUUID())=>clients[idx].query(sql,[id(11),act,JSON.stringify(body),k]).then(r=>r.rows[0].r);
   const closeKey=(idx,k)=>clients[idx].query("select public.erp_finance_reconcile_v1($1,$2) r",[id(11),k]).then(r=>r.rows[0].r);
   const oneSuccess=async promises=>{
    const both=await Promise.allSettled(promises);
    assert.equal(both.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(both.find(x=>x.status==='rejected').reason.code,'23514');
    return both.find(x=>x.status==='fulfilled').value;
   };
   try {
    for(const c of clients) {
      await c.connect();
      await c.query("set statement_timeout='10s'; set role authenticated");
      await c.query("select set_config('request.jwt.claims',$1,false)",[claims(9)]);
    }
    let race;
    await check('Baixas concorrentes não excedem o saldo e estornos não se repetem',async()=>{
      race=(await run('title.create',{...invoice,reference:'RACE'})).id;
      const m=await oneSuccess([0,1].map(i=>send(i,'title.settle',paid(race,6000,'R'+i))));
      await oneSuccess([0,1].map(i=>send(i,'settlement.reverse',{settlementId:m.id,reason:'Duplicado'})));
      assert.equal((await ws()).totals.receivableCents,10025);
    });
    await check('Reenvio simultâneo da mesma chave confirma somente uma baixa',async()=>{
      const results=await Promise.all([0,1].map(i=>send(i,'title.settle',paid(race,3000,'SAME'),'SIM')));
      assert.deepEqual(results[0],results[1]);assert.equal((await ws()).totals.receivableCents,7025);
    });
    await check('Cancelamento e baixa concorrentes têm só um vencedor',async()=>{
      const t=(await run('title.create',{...invoice,reference:'CANCEL2'})).id;
      await oneSuccess([send(0,'title.cancel',{titleId:t,reason:'Cancelamento'}),send(1,'title.settle',paid(t,10025,'RACE2'))]);
      assert.equal((await ws()).totals.receivableCents,7025);
    });
    const waitLock=async()=>{
     for(let n=0;n<100;n++) {
      if((await q("select exists(select from pg_locks where locktype='advisory' and not granted and pid=$1) waiting",[clients[1].processID])).rows[0].waiting)return;
      await new Promise(r=>setTimeout(r,10));
     }
     assert.fail('A segunda sessão não aguardou a trava');
    };
    await check('Reconciliação ganha a trava e bloqueia recebimento tardio',async()=>{
      const k=randomUUID();
      await clients[0].query('begin');
      assert.deepEqual(await closeKey(0,k),{found:false,abandoned:true});
      const pending=assert.rejects(send(1,'title.create',{...invoice,reference:'TARDIO'},k),{code:'23505'});
      await waitLock(); await clients[0].query('commit');await pending;
    });
    await check('Reconciliação aguarda comando em trânsito e retorna o registro salvo',async()=>{
      const k=randomUUID();await clients[0].query('begin');
      const saved=await send(0,'title.create',{...invoice,reference:'CONFIRMADO'},k);
      const pending=closeKey(1,k);await waitLock();await clients[0].query('commit');
      assert.deepEqual(await pending,{found:true,...saved});
    });
    await check('Revogação durante espera na trava bloqueia escrita',async()=>{
      await clients[0].query('begin');await closeKey(0,randomUUID());
      const pending=assert.rejects(send(1,'title.create',{...invoice,reference:'REVOKED'}),{code:'42501'});
      await waitLock();await db.exec('reset role');
      await q('update public.erp_memberships set active=false where user_id=$1',[id(9)]);
      await clients[0].query('commit');await pending;await login(1);
      assert.equal((await ws()).titles.some(x=>x.reference==='REVOKED'),false);
    });
   } finally {await Promise.all(clients.map(c=>c.end()));}
  }
  console.log('Finance '+(native?'native PostgreSQL':'PGlite')+': '+passed+'/'+passed+' passed');
} finally {await db.close();}
