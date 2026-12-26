// Independent purchase/Cycle 021 regression and adversarial contract tests.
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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-purchase-review-pg-'));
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
const ws = async(unit=11) => (await q('select public.erp_purchase_query_v1($1,$2,$3::jsonb) r',[id(unit),'workspace',JSON.stringify({})])).rows[0].r;
const status = async(key,unit=11,payload={key}) => (await q("select public.erp_purchase_query_v1($1,'command.status',$2::jsonb) r",[id(unit),JSON.stringify(payload)])).rows[0].r;
const commandSql='select public.erp_purchase_command_v1($1,$2,$3::jsonb,$4) r';
const cmd = async(action,payload,unit=11,key=randomUUID()) => (await q(commandSql,[id(unit),action,JSON.stringify(payload),key])).rows[0].r;
const expectRejected = async (operation,codes=['22023','23505','23514','42501','22P02','23503','22003','P0001']) => assert.rejects(operation,error=>codes.includes(error.code),`Operação deveria falhar com ${codes.join(', ')}`);
const monetary = data => data.payables.reduce((s,line)=>s+Math.round(Number(line.amount)*100),0);
const productStock = (data,product) => Number(data.stock.find(x=>x.productId===product)?.quantity??0);
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  const migrationDir = new URL('../../supabase/migrations/',import.meta.url);
  for (const migration of (await readdir(migrationDir)).filter(n=>n.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(migration,migrationDir),'utf8'));
  for(let n=1;n<=9;n++) { await q('insert into auth.users values($1)',[id(n)]); await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]); }
  for(const c of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','clinic')",[id(c)]);
  for(const [u,c] of [[11,10],[12,10],[21,20]]) await q("insert into public.erp_units(id,company_id,name) values($1,$2,'Unidade QA')",[id(u),id(c)]);
  // Owner A spans units 11/12; buyer/stockkeeper/finance/reception restricted; manager B; revoked owner; owner inactive unit check.
  for(const [n,c,u,role] of [[1,10,null,'owner'],[2,10,11,'buyer'],[3,10,11,'stockkeeper'],[4,10,11,'finance'],[5,10,11,'reception'],[6,20,21,'manager'],[7,10,12,'manager'],[8,10,null,'owner'],[9,10,11,'manager']]) {
    await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  }
  await q("insert into erp_private.revoked_sessions(session_id,reason) values($1,'QA revogada')",[id(108)]);

  // Assertions are filled against the finalized cross-layer contract below.
  await login(1);
  await check('Owner autenticado AAL2 carrega workspace vazio e todos os arrays contratuais',async()=>{
    const data=await ws(); assert.equal(data.canReadPayables,true); for(const field of ['suppliers','products','orders','quotes','stock','payables','abc']) assert.deepEqual(data[field],[],field);
  });
  await check('AAL1 gerencial, recepção, anon e sessão revogada não recebem workspace ou comandos',async()=>{
    await login(1,'aal1'); await expectRejected(ws(),['42501']); await expectRejected(cmd('supplier.create',{name:'Forja'}),['42501']);
    await login(5); await expectRejected(ws(),['42501']); await expectRejected(cmd('supplier.create',{name:'Forja'}),['42501']);
    await login(8); await expectRejected(ws(),['42501']); await expectRejected(cmd('supplier.create',{name:'Forja'}),['42501']);
    await db.exec('reset role;set role anon'); await expectRejected(ws(),['42501']); await expectRejected(cmd('supplier.create',{name:'Forja'}),['42501']);
    await login(1);
  });
  await check('Owner e manager de outras empresas não podem consultar ou gravar unidade alheia',async()=>{
    await expectRejected(ws(21),['42501']); await expectRejected(cmd('supplier.create',{name:'Forja'},21),['42501']);
    await login(6); await expectRejected(ws(),['42501']); await expectRejected(cmd('supplier.create',{name:'Forja'}),['42501']);
    assert.deepEqual((await ws(21)).orders,[]); await login(1);
  });
  await check('Escopo de unidade é obrigatório para perfis operacionais',async()=>{
    for(const n of [2,3,4,9]) { await login(n); await expectRejected(ws(12),['42501']); }
    await login(7); await expectRejected(ws(),['42501']); await login(1);
  });
  const supplierData={name:'Fornecedor QA',document:'12345678000195',phone:'11900000000',email:'qa@example.com'};
  const productData={name:'Item QA',sku:'QA-001',unit:'un',minQuantity:5,referenceCost:19.99};
  let supplier,product,otherProduct,order;
  await check('Comandos retornam id; repetição exata preserva uma única entidade e mudança de payload é rejeitada',async()=>{
    const key=randomUUID(); supplier=(await cmd('supplier.create',supplierData,11,key)).id;
    assert.ok(supplier); assert.deepEqual(await cmd('supplier.create',supplierData,11,key),{id:supplier,kind:'supplier.create'});
    await expectRejected(cmd('supplier.create',{...supplierData,name:'Outro QA'},11,key),['23505']);
    const d=await ws(); assert.equal(d.suppliers.filter(x=>x.id===supplier).length,1);
    product=(await cmd('product.create',productData)).id;
    otherProduct=(await cmd('product.create',{...productData,name:'Item secundário QA',sku:'QA-002'})).id;
    assert.ok(product&&otherProduct); assert.notEqual(product,otherProduct);
  });
  await check('Reconciliação após resposta perdida: somente próprio ator/unidade confirma; ausência não muta registros',async()=>{
    await login(2,'aal1');const key=randomUUID();
    const ref=(await cmd('supplier.create',{name:'Reconciliação QA'},11,key)).id;
    const before=await ws();assert.deepEqual(await status(key),{found:true,id:ref,kind:'supplier.create'});
    assert.deepEqual(await status(randomUUID()),{found:false});
    assert.deepEqual(await ws(),before);
    await expectRejected(status(key,11,{key,actorId:id(1)}),['22023']);await expectRejected(status(' bad key '),['22023']);
    await expectRejected(status(key,12),['42501']);
    await login(1);assert.deepEqual(await status(key),{found:false});assert.deepEqual(await status(key,12),{found:false});
    await login(8);await expectRejected(status(key),['42501']);
    await db.exec('reset role;set role anon');await expectRejected(status(key),['42501']);await login(1);
  });
  await check('Dados inválidos de cotação, itens negativos e custo não-numérico não gravam',async()=>{
    for (const patch of [{quantity:0},{quantity:-1},{unitCost:-2},{unitCost:'not-a-number'},{productId:id(999)}]) await expectRejected(cmd('quote.create',{supplierId:supplier,productId:product,quantity:3,unitCost:19.99,...patch}));
    assert.equal((await ws()).quotes.length,0);
    const quote=(await cmd('quote.create',{supplierId:supplier,productId:product,quantity:3,unitCost:19.99})).id;
    assert.ok(quote); assert.ok((await ws()).quotes.some(x=>x.id===quote&&Number(x.unitCost)===19.99));
    for(const items of [[],[{productId:product,quantity:0,unitCost:19.99}],[{productId:product,quantity:3,unitCost:-1}]]) await expectRejected(cmd('order.create',{supplierId:supplier,items}));
    assert.equal((await ws()).orders.length,0);
  });
  await check('Criação de pedido, dois itens sem estoque/pagável até recebimento aprovado',async()=>{
    order=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:3,unitCost:19.99},{productId:otherProduct,quantity:2,unitCost:7.13}],notes:'QA'})).id;
    const data=await ws(), row=data.orders.find(x=>x.id===order); assert.equal(row.status,'draft'); assert.equal(row.items.length,2);
    const item=row.items.find(x=>x.productId===product);
    await expectRejected(cmd('order.receive',{orderId:order,items:[{itemId:item.id,quantity:1}]}));
    assert.equal(monetary(await ws()),0); assert.equal(productStock(await ws(),product),0);
    await cmd('order.approve',{orderId:order}); assert.equal((await ws()).orders.find(x=>x.id===order).status,'approved');
  });
  await check('Recebimento multi-item inválido não deixa nenhuma linha de estoque, financeiro ou quantidade parcial',async()=>{
    const before=await ws(), row=before.orders.find(x=>x.id===order), item=row.items.find(x=>x.productId===product), second=row.items.find(x=>x.productId===otherProduct);
    await expectRejected(cmd('order.receive',{orderId:order,items:[{itemId:item.id,quantity:1},{itemId:second.id,quantity:3}]}));
    const after=await ws(); assert.deepEqual(after.orders,before.orders); assert.deepEqual(after.payables,before.payables); assert.deepEqual(after.stock,before.stock);
  });
  await check('Recepção parcial cria quantidade e valor exatos; replay idempotente não duplica; excesso e cancelamento negados',async()=>{
    const item=(await ws()).orders.find(x=>x.id===order).items.find(x=>x.productId===product);
    const key=randomUUID(), payload={orderId:order,items:[{itemId:item.id,quantity:2}]};
    const result=await cmd('order.receive',payload,11,key); assert.ok(result.id);
    assert.deepEqual(await cmd('order.receive',payload,11,key),result);
    await expectRejected(cmd('order.receive',{orderId:order,items:[{itemId:item.id,quantity:1}]},11,key),['23505']);
    const after=await ws(); assert.equal(after.orders.find(x=>x.id===order).status,'partially_received'); assert.equal(productStock(after,product),2); assert.equal(monetary(after),3998);
    await expectRejected(cmd('order.receive',{orderId:order,items:[{itemId:item.id,quantity:2}]}));
    await expectRejected(cmd('order.cancel',{orderId:order}));
    assert.equal(monetary(await ws()),3998); assert.equal(productStock(await ws(),product),2);
  });
  await check('Recebimento final consolida pedido, estoque, valor em centavos e ABC; nova recepção bloqueada',async()=>{
    const row=(await ws()).orders.find(x=>x.id===order), item=row.items.find(x=>x.productId===product), second=row.items.find(x=>x.productId===otherProduct);
    await cmd('order.receive',{orderId:order,items:[{itemId:item.id,quantity:1},{itemId:second.id,quantity:2}]});
    const data=await ws(); assert.equal(data.orders.find(x=>x.id===order).status,'received'); assert.equal(productStock(data,product),3); assert.equal(productStock(data,otherProduct),2); assert.equal(monetary(data),7423);
    const abc=data.abc.find(x=>x.productId===product); assert.equal(Math.round(Number(abc.value)*100),5997);
    await expectRejected(cmd('order.receive',{orderId:order,items:[{itemId:item.id,quantity:1}]})); assert.equal(monetary(await ws()),7423);
  });
  await check('Comandos com referências de outra unidade/empresa não acessam o registro alheio',async()=>{
    await login(6); const before=await ws(21);
    await expectRejected(cmd('order.approve',{orderId:order},21)); await expectRejected(cmd('quote.create',{supplierId:supplier,productId:product,quantity:1,unitCost:3},21));
    assert.deepEqual(await ws(21),before);
    await login(7); await expectRejected(cmd('order.approve',{orderId:order},12));
    await login(1); assert.equal(monetary(await ws()),7423);
  });
  await check('Tabelas privadas de compras protegidas com RLS e sem SELECT/INSERT diretos por authenticated',async()=>{
    await db.exec('reset role');
    const tables=(await q("select n.nspname schema,c.relname name,c.relrowsecurity rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname='erp_private' and c.relname like 'purchase_%' order by c.relname")).rows;
    assert.ok(tables.length>=5,'espera-se tabelas privadas do módulo');
    for(const t of tables) assert.equal(t.rls,true,t.name);
    await login(1);
    for(const t of tables) await expectRejected(q('select * from '+t.schema+'.'+t.name),['42501']);
  });
  await check('Perfis operacionais separados: comprador cria; estoque recebe; financeiro consulta; alçada gerencial aprova',async()=>{
    await login(2,'aal1'); const key=randomUUID(), payload={supplierId:supplier,items:[{productId:product,quantity:1,unitCost:2.22}]};
    const roleOrder=(await cmd('order.create',payload,11,key)).id;
    await expectRejected(cmd('order.approve',{orderId:roleOrder}),['42501']); await expectRejected(cmd('order.cancel',{orderId:roleOrder}),['42501']);
    assert.equal((await ws()).payables.length,0); assert.equal((await ws()).canReadPayables,false);
    let row=(await ws()).orders.find(x=>x.id===roleOrder); assert.ok(row);
    await expectRejected(cmd('order.receive',{orderId:roleOrder,items:[{itemId:row.items[0].id,quantity:1}]}),['42501']);
    await login(3,'aal1'); await expectRejected(cmd('order.create',payload),['42501']); await expectRejected(cmd('order.approve',{orderId:roleOrder}),['42501']); assert.equal((await ws()).payables.length,0);
    await login(4); assert.equal((await ws()).canReadPayables,true); assert.equal(monetary(await ws()),7423); await expectRejected(cmd('order.create',payload),['42501']);
    await login(9,'aal1'); await expectRejected(ws(),['42501']); await login(9); await expectRejected(cmd('order.create',payload,11,key),['23505']);
    await cmd('order.approve',{orderId:roleOrder});
    await login(3,'aal1'); await cmd('order.receive',{orderId:roleOrder,items:[{itemId:row.items[0].id,quantity:1}]});
    assert.equal((await ws()).payables.length,0);
    await login(4); assert.equal(monetary(await ws()),7645);
    await login(1); assert.equal(productStock(await ws(),product),4);
  });
  await check('Arredondamento cumulativo fracionado fecha valor total sem duplicar centavos; chaves manipuladas rejeitadas',async()=>{
    const fractional=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:1,unitCost:0.01}]})).id;
    await cmd('order.approve',{orderId:fractional}); const item=(await ws()).orders.find(x=>x.id===fractional).items[0];
    await expectRejected(cmd('order.receive',{orderId:fractional,items:[{itemId:item.id,quantity:0.1},{itemId:item.id,quantity:0.1}]}),['22023']);
    await expectRejected(cmd('order.receive',{orderId:fractional,items:[{itemId:item.id,quantity:0.0001}]}),['22023']);
    await expectRejected(cmd('order.receive',{orderId:fractional,items:[{itemId:item.id,quantity:0.5}],dueDate:'2026-02-30'}),['22023']);
    for(const quantity of [0.5,0.5]) await cmd('order.receive',{orderId:fractional,items:[{itemId:item.id,quantity}],dueDate:'2026-12-30'});
    const data=await ws(); const amounts=data.payables.filter(x=>x.orderId===fractional); assert.equal(amounts.length,2);
    assert.equal(amounts.reduce((sum,x)=>sum+Math.round(Number(x.amount)*100),0),1);
    assert.ok(amounts.every(x=>x.dueDate==='2026-12-30')); assert.equal(monetary(data),7646); assert.equal(productStock(data,product),5);
  });
  if(native) await check('Concorrência nativa: duas recepções não excedem quantidade e mesma chave não duplica lançamento',async()=>{
    await login(1);
    const fresh=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:3,unitCost:10}]})).id;
    await cmd('order.approve',{orderId:fresh});
    const item=(await ws()).orders.find(x=>x.id===fresh).items[0];
    const c1=cluster.getPgClient(),c2=cluster.getPgClient(); await c1.connect();await c2.connect();
    const setup=async(c)=>{await c.query("set statement_timeout='8s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[claims(1)]);};
    await setup(c1);await setup(c2);
    const receipt=(c,key,quantity)=>c.query(commandSql,[id(11),'order.receive',JSON.stringify({orderId:fresh,items:[{itemId:item.id,quantity}]}),key]);
    const waitBlocked=async()=>{for(let i=0;i<80;i++){if(Number((await q('select cardinality(pg_blocking_pids($1)) n',[c2.processID])).rows[0].n)>0)return;await new Promise(r=>setTimeout(r,25));}throw Error('Concorrente não aguardou trava');};
    let pending;
    try {
      await c1.query('begin');await c2.query('begin');const key=randomUUID();
      const first=await receipt(c1,key,1);pending=receipt(c2,key,1).then(r=>({r}),error=>({error}));await waitBlocked();await c1.query('commit');
      const same=await pending;if(same.error)throw same.error;assert.deepEqual(same.r.rows[0].r,first.rows[0].r);await c2.query('commit');
      await c1.query('begin');await c2.query('begin');await receipt(c1,randomUUID(),2);pending=receipt(c2,randomUUID(),1).then(r=>({r}),error=>({error}));await waitBlocked();await c1.query('commit');assert.ok((await pending).error);await c2.query('rollback');
      const data=await ws();assert.equal(productStock(data,product),8);assert.equal(monetary(data),10646);assert.equal(data.orders.find(x=>x.id===fresh).status,'received');
    } finally {await c1.query('rollback').catch(()=>{});if(pending)await pending;await c2.query('rollback').catch(()=>{});await c1.end();await c2.end();}
  });
  await check('Limites financeiros: cotação e total do pedido não ultrapassam R$10 bilhões; valor exato seguro em cents',async()=>{
    await login(1);
    const payload={supplierId:supplier,productId:product,quantity:100,unitCost:100000000};
    await cmd('quote.create',payload);
    await expectRejected(cmd('quote.create',{...payload,quantity:100.001}),['22023']);
    await expectRejected(cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:100,unitCost:100000000},{productId:otherProduct,quantity:0.001,unitCost:100000000}]}),['22023']);
    const maxOrder=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:100,unitCost:100000000}]})).id;
    await cmd('order.approve',{orderId:maxOrder});const item=(await ws()).orders.find(x=>x.id===maxOrder).items[0];
    await cmd('order.receive',{orderId:maxOrder,items:[{itemId:item.id,quantity:100}]});
    const balance=(await ws()).payables.find(x=>x.orderId===maxOrder); assert.equal(Math.round(Number(balance.amount)*100),1000000000000);assert.ok(Number.isSafeInteger(Math.round(balance.amount*100)));
  });
  await check('Recebimento que excede saldo/valor acumulado seguro da unidade desfaz tudo',async()=>{
    // Fixtures represent a large historic ledger near the application limits, not any live data.
    await login(1); const supplier12=(await cmd('supplier.create',{...supplierData},12)).id;
    const product12=(await cmd('product.create',{...productData},12)).id;
    const origin=(await cmd('order.create',{supplierId:supplier12,items:[{productId:product12,quantity:1,unitCost:1}]},12)).id;
    await cmd('order.approve',{orderId:origin},12);const originItem=(await ws(12)).orders.find(x=>x.id===origin).items[0];
    await cmd('order.receive',{orderId:origin,items:[{itemId:originItem.id,quantity:1}]},12);
    const candidate=(await cmd('order.create',{supplierId:supplier12,items:[{productId:product12,quantity:1,unitCost:1}]},12)).id;
    await cmd('order.approve',{orderId:candidate},12);const item=(await ws(12)).orders.find(x=>x.id===candidate).items[0];
    await db.exec('reset role');await q('update erp_private.purchase_stock set quantity=1000000000000 where unit_id=$1 and product_id=$2',[id(12),product12]);
    await login(1);let before=await ws(12);await expectRejected(cmd('order.receive',{orderId:candidate,items:[{itemId:item.id,quantity:1}]},12),['22023']);assert.deepEqual(await ws(12),before);
    await db.exec('reset role');await q('update erp_private.purchase_stock set quantity=1 where unit_id=$1 and product_id=$2',[id(12),product12]);
    await q('update erp_private.purchase_payables set amount=1000000000000 where unit_id=$1 and order_id=$2',[id(12),origin]);
    await login(1);before=await ws(12);await expectRejected(cmd('order.receive',{orderId:candidate,items:[{itemId:item.id,quantity:1}]},12),['22023']);assert.deepEqual(await ws(12),before);
  });
  console.log(`${passed} verificações independentes de compras aprovadas (${native?'PostgreSQL nativo':'PGlite'}).`);
} finally { await db.close(); }
