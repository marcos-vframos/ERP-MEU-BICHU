// Independent stock/Cycle 023 migration and adversarial contract tests.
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
  const stockMigration=migrations.find(n=>n.endsWith('ciclo_023_stock.sql'));
  assert.ok(stockMigration,'Migração 023 ausente');
  for (const migration of migrations.filter(n=>n<stockMigration)) await db.exec(await readFile(new URL(migration,migrationDir),'utf8'));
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
  const otherProduct=(await purchaseCommand('product.create',{name:'Item QA',sku:'QA-002',unit:'un',minQuantity:2,referenceCost:20})).id;
  const order=(await purchaseCommand('order.create',{supplierId:supplier,items:[{productId:product,quantity:20,unitCost:10}]})).id;
  await purchaseCommand('order.approve',{orderId:order});
  const item=(await purchaseQuery()).orders.find(x=>x.id===order).items[0].id;
  const receivePayload={orderId:order,items:[{itemId:item,quantity:4.5}]};
  const receiptKey=randomUUID();
  const receipt=(await purchaseCommand('order.receive',receivePayload,11,receiptKey)).id;
  assert.equal((await purchaseQuery()).stock.find(x=>x.productId===product).quantity,4.5);
  const beforePurchase=await purchaseQuery();
  await db.exec('reset role');
  await db.exec(await readFile(new URL(stockMigration,migrationDir),'utf8'));
  await login(1);
  // Stock contract tests follow.
  const ws=async(unit=11) => (await q('select public.erp_stock_query_v1($1,$2,$3::jsonb) r',[id(unit),'workspace','{}'])).rows[0].r;
  const status=async(key,unit=11) => (await q('select public.erp_stock_query_v1($1,$2,$3::jsonb) r',[id(unit),'command.status',JSON.stringify({key})])).rows[0].r;
  const commandSql='select public.erp_stock_command_v1($1,$2,$3::jsonb,$4) r';
  const command=async(action,payload,unit=11,key=randomUUID()) => (await q(commandSql,[id(unit),action,JSON.stringify(payload),key])).rows[0].r;
  const qty=(data,productId=product) => Number(data.products.find(x=>x.id===productId)?.quantity??0);
  const unknown=(data,productId=product) => Number(data.products.find(x=>x.id===productId)?.unknownQuantity??0);
  let legacyLot, newReceiptLot, manualLot;
  await check('Migração preserva compras prévias e importa estoque histórico exatamente uma vez, validade desconhecida',async()=>{
    const migratedPurchase=await purchaseQuery();
    assert.equal(migratedPurchase.stockBasis,'physical');
    const {stockBasis:ignoredBasis,stock:physicalStock,...purchaseRest}=migratedPurchase;void ignoredBasis;
    assert.deepEqual({...purchaseRest,stock:physicalStock.map(({productId,quantity})=>({productId,quantity}))},beforePurchase);
    assert.equal(physicalStock.find(x=>x.productId===product).unknownQuantity,4.5);
    const w=await ws();
    assert.equal(w.canWrite,true);
    assert.equal(qty(w),4.5);assert.equal(unknown(w),4.5);
    assert.equal(qty(w,otherProduct),0);
    assert.equal(w.lots.length,1);
    legacyLot=w.lots[0];
    assert.equal(legacyLot.productId,product);assert.equal(legacyLot.expiresOn,null);assert.equal(legacyLot.discountPercent,0);
    assert.ok(legacyLot.sourceReceiptItemId);
    assert.equal(w.movements.filter(m=>m.kind==='purchase.receipt').length,1);
    assert.equal(Number(w.movements.find(m=>m.kind==='purchase.receipt').quantity),4.5);
    assert.deepEqual(await purchaseCommand('order.receive',receivePayload,11,receiptKey),{id:receipt,kind:'order.receive'});
    assert.equal(qty(await ws()),4.5);assert.equal((await ws()).lots.length,1);
  });
  await check('Recebimento posterior integra estoque na mesma transação sem duplicar em replay; excesso reverte',async()=>{
    const key=randomUUID(),payload={orderId:order,items:[{itemId:item,quantity:5.5}]};
    const result=await purchaseCommand('order.receive',payload,11,key);
    assert.deepEqual(await purchaseCommand('order.receive',payload,11,key),result);
    const w=await ws(); assert.equal(qty(w),10); assert.equal(unknown(w),10);
    assert.equal(w.lots.length,2);newReceiptLot=w.lots.find(x=>x.id!==legacyLot.id);
    assert.equal(Number(newReceiptLot.quantity),5.5);assert.equal(newReceiptLot.expiresOn,null);
    const previousPurchase=await purchaseQuery();
    await expectRejected(purchaseCommand('order.receive',{orderId:order,items:[{itemId:item,quantity:11}]}));
    assert.deepEqual(await ws(),w);assert.deepEqual(await purchaseQuery(),previousPurchase);
    // Two-item receipt: if the second exceeds its order quantity the first stock trigger rolls back.
    const secondOrder=(await purchaseCommand('order.create',{supplierId:supplier,items:[{productId:product,quantity:1,unitCost:10},{productId:otherProduct,quantity:1,unitCost:20}]})).id;
    await purchaseCommand('order.approve',{orderId:secondOrder});
    const secondItems=(await purchaseQuery()).orders.find(x=>x.id===secondOrder).items;
    await expectRejected(purchaseCommand('order.receive',{orderId:secondOrder,items:[{itemId:secondItems[0].id,quantity:1},{itemId:secondItems[1].id,quantity:2}]}));
    assert.deepEqual(await ws(),w);
  });
  await check('Atribuição parcial de lote e validade não altera saldo; replay exato, chave reutilizada com conteúdo diferente bloqueada',async()=>{
    const key=randomUUID(),payload={lotId:legacyLot.id,quantity:2.5,lotCode:'QA-DATED',expiresOn:await dateAfter(60),reason:'Conferência física QA'};
    const old=await ws(),res=await command('lot.assign',payload,11,key);
    assert.deepEqual(await command('lot.assign',payload,11,key),res);
    await expectRejected(command('lot.assign',{...payload,quantity:1},11,key),['23505']);
    const w=await ws();assert.equal(qty(w),qty(old));assert.equal(unknown(w),7.5);
    const lot=w.lots.find(x=>x.lotCode==='QA-DATED');assert.ok(lot);
    assert.equal(Number(lot.quantity),2.5);assert.equal(lot.discountPercent,20);
    assert.equal(Number(w.lots.find(x=>x.id===legacyLot.id).quantity),2);
    assert.equal(w.movements.length,old.movements.length+2);
    assert.equal(w.movements.filter(m=>m.kind.startsWith('lot.assign.')).reduce((s,m)=>s+Number(m.quantity),0),0);
    await expectRejected(command('lot.assign',{...payload,quantity:3}));
    await expectRejected(command('lot.assign',{...payload,lotId:lot.id,quantity:1}));
    assert.deepEqual(await ws(),w);
    assert.deepEqual(await status(key),{found:true,id:res.id,kind:'lot.assign'});
    assert.deepEqual(await status(randomUUID()),{found:false});
  });
  await check('Entrada manual quantitativa, data exige lote, tipos/precisão/referência não podem ser forjados',async()=>{
    const payload={productId:otherProduct,quantity:3.125,reason:'Inventário físico QA',lotCode:'QA-MANUAL',expiresOn:await dateAfter(91)};
    const key=randomUUID(),result=await command('stock.in',payload,11,key);
    assert.deepEqual(await command('stock.in',payload,11,key),result);
    const w=await ws();assert.equal(qty(w,otherProduct),3.125);
    manualLot=w.lots.find(l=>l.lotCode==='QA-MANUAL');assert.ok(manualLot);
    assert.equal(manualLot.discountPercent,0);assert.equal(manualLot.sourceReceiptItemId,null);
    for(const patch of [{quantity:0},{quantity:-1},{quantity:0.0001},{quantity:'1'},{quantity:null},{productId:id(999)},{reason:''},{lotCode:''},{expiresOn:'2027-02-30'},{extra:'forja'}]) {
      await expectRejected(command('stock.in',{...payload,...patch}));
    }
    const {lotCode:ignored,...withoutCode}=payload; void ignored;
    await expectRejected(command('stock.in',withoutCode));
    assert.deepEqual(await ws(),w);
  });
  await check('Política de validade exata: +91=0,+90=10,+61=10,+60=20,+31=20,+30=30,+1=30, hoje/vencida não ofertada',async()=>{
    for(const [days,discount] of [[90,10],[61,10],[60,20],[31,20],[30,30],[1,30],[0,0],[-1,0]]){
      await command('stock.in',{productId:otherProduct,quantity:1,reason:'QA limites de validade',lotCode:'QA-DAY-'+days,expiresOn:await dateAfter(days)});
      assert.equal((await ws()).lots.find(l=>l.lotCode==='QA-DAY-'+days).discountPercent,discount,`dia ${days}`);
    }
    const w=await ws();assert.equal(Number(w.products.find(x=>x.id===otherProduct).expiredQuantity),2);
    assert.equal(qty(w,otherProduct),11.125);
  });
  await check('Saída vencida para venda e consumo bloqueada; descarte explicita razão, sem negativos, replay não duplica',async()=>{
    const w=await ws(),expired=w.lots.find(l=>l.lotCode==='QA-DAY--1');
    const base={lotId:expired.id,quantity:1,reason:'Baixa QA'};
    for(const purpose of ['sale','consumption'])await expectRejected(command('stock.out',{...base,purpose}));
    const today=w.lots.find(l=>l.lotCode==='QA-DAY-0');
    for(const purpose of ['sale','consumption'])await expectRejected(command('stock.out',{...base,lotId:today.id,purpose}));
    assert.deepEqual(await ws(),w);
    const key=randomUUID(),payload={...base,purpose:'expired'};
    const result=await command('stock.out',payload,11,key);
    assert.deepEqual(await command('stock.out',payload,11,key),result);
    const after=await ws();assert.equal(qty(after,otherProduct),qty(w,otherProduct)-1);
    assert.equal(Number(after.products.find(x=>x.id===otherProduct).expiredQuantity),1);
    assert.equal(Number(after.lots.find(x=>x.id===expired.id).quantity),0);
    await expectRejected(command('stock.out',payload));
    for(const patch of [{lotId:id(999)},{quantity:4},{quantity:0},{quantity:-1},{reason:''},{purpose:'inventado'}])await expectRejected(command('stock.out',{lotId:manualLot.id,quantity:1,reason:'QA',purpose:'adjustment',...patch}));
    assert.deepEqual(await ws(),after);
  });
  await check('Baixa parcial de lote válido conserva balanço estoque e trilha auditável; zero desativa desconto',async()=>{
    const initial=await ws(),lot=initial.lots.find(l=>l.lotCode==='QA-DAY-30');
    await command('stock.out',{lotId:lot.id,quantity:0.75,purpose:'consumption',reason:'Uso QA'});
    assert.equal(Number((await ws()).lots.find(l=>l.id===lot.id).quantity),0.25);
    await command('stock.out',{lotId:lot.id,quantity:0.25,purpose:'sale',reason:'Saída QA'});
    const after=await ws();
    assert.equal(qty(after,otherProduct),qty(initial,otherProduct)-1);
    const emptied=after.lots.find(l=>l.id===lot.id);assert.equal(Number(emptied.quantity),0);assert.equal(emptied.discountPercent,0);
    assert.equal(after.movements.length,initial.movements.length+2);
    assert.equal(after.movements.filter(m=>m.lotId===lot.id&&m.kind==='stock.out').reduce((s,m)=>s+Number(m.quantity),0),-1);
    const purchase=await purchaseQuery();
    assert.ok(beforePurchase.payables.every(x=>purchase.payables.some(y=>JSON.stringify(x)===JSON.stringify(y))));
    // Stock movements are not an accounting or sales event. Only the two purchase receipts create payables.
    const physical=purchase.stock.find(x=>x.productId===otherProduct);
    assert.equal(physical.quantity,qty(after,otherProduct));
    assert.equal(physical.expiredQuantity,1);
    assert.equal(purchase.payables.length,2);assert.equal(purchase.payables.reduce((s,p)=>s+Number(p.amount),0),100);
  });
  await check('Unidades e empresas isoladas; AAL2 obrigatório gerencial; comprador leitura, estoque operacional escrita; sessão revogada bloqueada',async()=>{
    const initial=await ws(),payload={productId:otherProduct,quantity:1,reason:'QA permissões'};
    await login(1,'aal1');await expectRejected(ws(),['42501']);await expectRejected(command('stock.in',payload),['42501']);
    await login(1);await expectRejected(ws(21),['42501']);await expectRejected(command('stock.in',payload,21),['42501']);
    assert.deepEqual((await ws(12)).products,[]);await expectRejected(command('stock.in',payload,12),['42501']);
    await login(6);assert.deepEqual((await ws(21)).products,[]);await expectRejected(ws(),['42501']);
    await login(7);await expectRejected(ws(),['42501']);assert.deepEqual((await ws(12)).products,[]);
    for(const n of [4,5,8]){await login(n);await expectRejected(ws(),['42501']);await expectRejected(command('stock.in',payload),['42501']);}
    await login(2,'aal1');assert.equal((await ws()).canWrite,false);await expectRejected(command('stock.in',payload),['42501']);await expectRejected(ws(12),['42501']);
    await login(3,'aal1');assert.equal((await ws()).canWrite,true);await expectRejected(ws(12),['42501']);
    const key=randomUUID(),entry=await command('stock.in',payload,11,key);assert.deepEqual(await status(key),{found:true,id:entry.id,kind:'stock.in'});
    await login(1);assert.deepEqual(await status(key),{found:false});await expectRejected(command('stock.in',payload,11,key),['23505']);
    assert.equal(qty(await ws(),otherProduct),qty(initial,otherProduct)+1);
    await db.exec('reset role;set role anon');await expectRejected(ws(),['42501']);await expectRejected(command('stock.in',payload),['42501']);
  });
  await check('Tabelas privadas de estoque têm RLS e nenhum acesso direto do autenticado',async()=>{
    await db.exec('reset role');
    const tables=(await q("select relname,relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='erp_private' and c.relkind='r' and c.relname like 'stock_%'")).rows;
    assert.ok(tables.length>=2);assert.ok(tables.every(t=>t.relrowsecurity));
    await login(1);
    for(const t of tables){assert.match(t.relname,/^stock_[a-z_]+$/);await expectRejected(q('select * from erp_private.'+t.relname),['42501']);await expectRejected(q('delete from erp_private.'+t.relname),['42501']);}
  });
  if(native){
    await check('PostgreSQL concorrente: duas chaves distintas competem por saldo; replay concorrente não duplica',async()=>{
      await login(1);
      await command('stock.in',{productId:otherProduct,quantity:1,reason:'Concorrência QA',lotCode:'QA-RACE'});
      const lot=(await ws()).lots.find(l=>l.lotCode==='QA-RACE');
      const clients=[cluster.getPgClient(),cluster.getPgClient()];
      try{
        for(const c of clients){await c.connect();await c.query("set statement_timeout='10s';set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[claims(3,'aal1')]);}
        const payload={lotId:lot.id,quantity:0.75,reason:'Concorrência QA',purpose:'sale'};
        let results=await Promise.allSettled(clients.map(c=>c.query(commandSql,[id(11),'stock.out',JSON.stringify(payload),randomUUID()])));
        assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.filter(x=>x.status==='rejected').length,1);
        assert.equal(Number((await ws()).lots.find(l=>l.id===lot.id).quantity),0.25);
        const key=randomUUID(),entry={productId:otherProduct,quantity:1,reason:'Idempotência concorrente QA',lotCode:'QA-RACE-SAME'};
        results=await Promise.allSettled(clients.map(c=>c.query(commandSql,[id(11),'stock.in',JSON.stringify(entry),key])));
        assert.ok(results.every(x=>x.status==='fulfilled'));assert.deepEqual(results[0].value.rows[0].r,results[1].value.rows[0].r);
        assert.equal((await ws()).lots.filter(l=>l.lotCode==='QA-RACE-SAME').length,1);
      }finally{await Promise.all(clients.map(c=>c.end()));}
    });
  }
  await check('Comprovante numérico da baixa preserva idempotência e restringe consulta por filial',async()=>{
    await db.exec('reset role');
    await db.exec(await readFile(new URL('20261231143000_stock_movement_receipt.sql',migrationDir),'utf8'));
    await login(1);
    const find = async (unit,reference) => (await q('select public.erp_stock_movement_receipt_v1($1,$2) r',[id(unit),reference])).rows[0].r;
    const lot = (await ws()).lots.find(l=>l.lotCode==='QA-MANUAL');
    const payload={lotId:lot.id,quantity:1,purpose:'damage',reason:'Produto avariado · Descarte'};
    const key=randomUUID();
    const result=await command('stock.out',payload,11,key);
    const receipt=await find(11,result.id);
    assert.match(receipt.number,/^\d+$/);
    assert.equal(receipt.quantity,1);
    assert.equal(receipt.reason,payload.reason);
    assert.equal(receipt.lotCode,lot.lotCode);
    assert.deepEqual(await find(11,receipt.number),receipt);
    assert.deepEqual(await command('stock.out',payload,11,key),result);
    assert.equal(await find(12,receipt.number),null);
    await expectRejected(find(21,receipt.number),['42501']);
    await login(7);
    await expectRejected(find(11,receipt.number),['42501']);
  });
  await check('Lote agrupado apenas vincula baixas e estorno recompõe quantidade uma única vez',async()=>{
    await db.exec('reset role');
    await db.exec(await readFile(new URL('20261231163000_stock_exchange_batches.sql',migrationDir),'utf8'));
    await login(1);
    const lot=(await ws()).lots.find(l=>l.lotCode==='QA-MANUAL');
    const out=await command('stock.out',{lotId:lot.id,quantity:1,purpose:'damage',reason:'Avaria demonstração'});
    const after=(await ws()).lots.find(l=>l.id===lot.id).quantity;
    const rpc=async(action,payload,unit=11)=>(await q('select public.erp_stock_exchange_batch_v1($1,$2,$3::jsonb) r',[id(unit),action,JSON.stringify(payload)])).rows[0].r;
    const input={commandId:randomUUID(),movementIds:[out.id]};
    const batch=await rpc('record',input);
    assert.equal((await ws()).lots.find(l=>l.id===lot.id).quantity,after);
    assert.deepEqual(await rpc('record',input),batch);
    await expectRejected(rpc('record',{...input,commandId:randomUUID()}),['23505']);
    assert.equal(await rpc('find',{number:batch.number},12),null);
    await expectRejected(rpc('find',{number:batch.number},21),['42501']);
    await expectRejected(rpc('reverse',{number:batch.number,reason:'Conferido'}),['22023']);
    const reversal={number:batch.number,reason:'Contagem conferida',physicallyVerified:true};
    const result=await rpc('reverse',reversal);
    assert.ok(result.reversedAt);
    assert.deepEqual(await rpc('reverse',reversal),result);
    assert.equal(Number((await ws()).lots.find(l=>l.id===lot.id).quantity),Number(after)+1);
    await login(7);
    await expectRejected(rpc('reverse',reversal),['42501']);
  });
  await check('Transferência atômica preserva lote, saldo, isolamento e não entra em estorno de troca',async()=>{
    await db.exec('reset role');
    await db.exec(await readFile(new URL('20261231164500_stock_branch_transfers.sql',migrationDir),'utf8'));
    const origin=(await q("select l.id,p.sku,p.unit,l.expires_on from erp_private.stock_lots l join erp_private.purchase_products p on p.id=l.product_id where l.unit_id=$1 and l.lot_code='QA-MANUAL'",[id(11)])).rows[0];
    await q("insert into erp_private.purchase_products(company_id,unit_id,name,sku,unit,min_quantity,reference_cost,actor_id) values($1,$2,'Produto espelho',$3,$4,0,3,$5)",[id(10),id(12),origin.sku,origin.unit,id(1)]);
    await login(1);
    const input={destinationUnitId:id(12),lotId:origin.id,quantity:1,reason:'Redistribuição de teste',commandId:randomUUID()};
    const transfer=async(action,payload,unit=11)=>(await q('select public.erp_stock_transfer_v1($1,$2,$3::jsonb) r',[id(unit),action,JSON.stringify(payload)])).rows[0].r;
    const before=Number((await ws()).lots.find(l=>l.id===origin.id).quantity);
    await expectRejected(transfer('record',{...input,destinationUnitId:id(21)}),['42501']);
    const receipt=await transfer('record',input);
    assert.equal(receipt.quantity,1);
    assert.deepEqual(await transfer('record',input),receipt);
    assert.equal(Number((await ws()).lots.find(l=>l.id===origin.id).quantity),before-1);
    await expectRejected(q('select public.erp_stock_exchange_batch_v1($1,$2,$3::jsonb)',[id(11),'record',JSON.stringify({commandId:randomUUID(),movementIds:[receipt.sourceMovement]})]),['22023']);
    assert.deepEqual(await transfer('list',{},12),[receipt]);
    await db.exec('reset role');
    const dest=(await q('select lot_code,quantity,expires_on from erp_private.stock_lots where id=$1',[receipt.destinationLot])).rows[0];
    assert.equal(dest.lot_code,'QA-MANUAL');
    assert.equal(Number(dest.quantity),1);
    assert.deepEqual(dest.expires_on,origin.expires_on);
    await login(7);
    await expectRejected(transfer('list',{}),['42501']);
  });
  await check('Transformação registra saída e novo lote sem duplicar e preserva validade',async()=>{
    await db.exec('reset role');
    await db.exec(await readFile(new URL('20261231172000_stock_transformations.sql',migrationDir),'utf8'));
    await login(1);
    const lot=(await ws()).lots.find(l=>l.lotCode==='QA-MANUAL');
    const target=(await purchaseCommand('product.create',{name:'Porção de teste',sku:'QA-PORCAO',unit:'porção',minQuantity:0,referenceCost:2})).id;
    const rpc=async(action,payload,unit=11)=>(await q('select public.erp_stock_transformation_v1($1,$2,$3::jsonb) r',[id(unit),action,JSON.stringify(payload)])).rows[0].r;
    const payload={commandId:randomUUID(),lotId:lot.id,targetProductId:target,inputQuantity:1,outputQuantity:4,reason:'Separação em porções'};
    await expectRejected(rpc('record',{...payload,inputQuantity:100000},11),['22023']);
    const transformation=await rpc('record',payload);
    assert.deepEqual(await rpc('record',payload),transformation);
    const data=await ws(), output=data.lots.find(l=>l.id===transformation.outputLot);
    assert.equal(Number(data.lots.find(l=>l.id===lot.id).quantity),Number(lot.quantity)-1);
    assert.equal(Number(output.quantity),4);
    assert.equal(output.expiresOn,lot.expiresOn);
    assert.deepEqual(await rpc('list',{},12),[]);
    await login(7);
    await expectRejected(rpc('record',payload),['42501']);
  });
  console.log(`Stock ${native?'native PostgreSQL':'PGlite'}: ${passed}/${passed} passed`);
} finally { await db.close(); }
