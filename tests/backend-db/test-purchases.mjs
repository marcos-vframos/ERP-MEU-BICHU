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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-purchase-pg-'));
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
  for (const file of ['20261221131332_erp_foundation.sql','20261221131340_erp_authorization.sql','20261221131346_erp_agenda_kernel.sql','20261221131354_erp_agenda_api_v1.sql','20261222134001_erp_agenda_registration.sql','20261222135254_ciclo_018_agenda_edits.sql','20261222182835_ciclo_019_registry.sql','20261222210906_ciclo_020_clinical.sql','20261226084000_ciclo_021_purchases.sql']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
  }
  // owner, buyer, stockkeeper, finance, reception, manager, other tenant buyer, same tenant other unit, revoked buyer
  for (let n=1;n<=9;n++) { await q('insert into auth.users values($1)',[id(n)]); await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]); }
  for (const c of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa fictícia','petshop')",[id(c)]);
  for (const [u,c] of [[11,10],[12,10],[21,20]]) await q("insert into public.erp_units(id,company_id,name) values($1,$2,'Unidade fictícia')",[id(u),id(c)]);
  for (const [n,c,u,role] of [[1,10,null,'owner'],[2,10,11,'buyer'],[3,10,11,'stockkeeper'],[4,10,11,'finance'],[5,10,11,'reception'],[6,10,11,'manager'],[7,20,21,'buyer'],[8,10,12,'buyer'],[9,10,11,'buyer']]) await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  await q('insert into erp_private.revoked_sessions(session_id,reason) values($1,$2)',[id(109),'revogada QA']);
  const workspace=async(unit=11)=>(await q("select public.erp_purchase_query_v1($1,'workspace') r",[id(unit)])).rows[0].r;
  const status=async(key,unit=11)=>(await q("select public.erp_purchase_query_v1($1,'command.status',$2) r",[id(unit),{key}])).rows[0].r;
  const cmd=async(action,payload,key,unit=11)=>(await q('select public.erp_purchase_command_v1($1,$2,$3,$4) r',[id(unit),action,payload,key])).rows[0].r;
  const supplierPayload={name:'Fornecedor QA',document:'QA-123',phone:'',email:''};
  const productPayload={name:'Produto QA',sku:'QA-01',unit:'kg',minQuantity:5,referenceCost:12.25};
  let supplier,product,otherSupplier,otherProduct,order,item;
  await check('Proprietário com MFA lê unidades da empresa; sem MFA ou empresa alheia negado',async()=>{
    await login(1,'aal2'); const w=await workspace(); assert.deepEqual(w.suppliers,[]); assert.equal(w.canReadPayables,true);
    assert.deepEqual((await workspace(12)).orders,[]); await assert.rejects(workspace(21),{code:'42501'});
    await login(1);await assert.rejects(workspace(),{code:'42501'});
  });
  await check('Comprador registra fornecedores e catálogo idempotentes, sem acesso a obrigações',async()=>{
    await login(2);const s=await cmd('supplier.create',supplierPayload,'supplier-1');
    supplier=s.id;assert.deepEqual(await cmd('supplier.create',supplierPayload,'supplier-1'),s);
    await assert.rejects(cmd('supplier.create',{...supplierPayload,name:'Divergente'},'supplier-1'),{code:'23505'});
    product=(await cmd('product.create',productPayload,'product-1')).id;
    const w=await workspace();assert.equal(w.suppliers.length,1);assert.equal(w.products.length,1);assert.equal(w.stock[0].quantity,0);assert.equal(w.canReadPayables,false);
    assert.deepEqual(w.payables,[]);
  });
  await check('Validação de dados, duplicidade de SKU/documento e escopos de comprador',async()=>{
    for(const invalid of [{...productPayload,minQuantity:-1},{...productPayload,minQuantity:1.0001},{...productPayload,referenceCost:1.005},{...productPayload,actorId:id(1)},{...productPayload,name:null}])
      await assert.rejects(cmd('product.create',invalid,'bad-prod'),{code:'22023'});
    await assert.rejects(cmd('product.create',{...productPayload,sku:'qa-01'},'dup-prod'),{code:'23505'});
    await assert.rejects(cmd('supplier.create',{...supplierPayload,document:'qa-123'},'dup-sup'),{code:'23505'});
    await assert.rejects(workspace(12),{code:'42501'});await assert.rejects(workspace(21),{code:'42501'});
    await login(7);otherSupplier=(await cmd('supplier.create',supplierPayload,'supplier-1',21)).id;otherProduct=(await cmd('product.create',productPayload,'product-1',21)).id;
    assert.equal((await workspace(21)).suppliers.length,1);
  });
  await check('Cotações e pedidos não aceitam fornecedor/produto de outra empresa nem itens duplicados',async()=>{
    await login(2);const quote={supplierId:supplier,productId:product,quantity:4,unitCost:12.25};
    await assert.rejects(cmd('quote.create',{...quote,quantity:100000000,unitCost:100000000},'huge-quote'),{code:'22023'});
    await cmd('quote.create',quote,'quote-1');assert.equal((await workspace()).quotes.length,1);
    await assert.rejects(cmd('quote.create',{...quote,productId:otherProduct},'invalid-quote'),{code:'42501'});
    await assert.rejects(cmd('quote.create',{...quote,supplierId:otherSupplier},'invalid-quote'),{code:'42501'});
    const line={productId:product,quantity:4,unitCost:12.25};
    await assert.rejects(cmd('order.create',{supplierId:supplier,items:[{...line,quantity:100000000,unitCost:100000000}]},'huge-order'),{code:'22023'});
    await assert.rejects(cmd('order.create',{supplierId:supplier,items:[line,line]},'invalid-order'),{code:'22023'});
    await assert.rejects(cmd('order.create',{supplierId:supplier,items:[line,{...line,productId:otherProduct}]},'invalid-order'),{code:'42501'});
    assert.equal((await workspace()).orders.length,0);
    order=(await cmd('order.create',{supplierId:supplier,items:[line]},'order-1')).id;
    const r=(await workspace()).orders[0];assert.equal(r.status,'draft');assert.equal(r.items.length,1);item=r.items[0].id;
  });
  await check('Aprovação e recebimento segregados por função e MFA',async()=>{
    await assert.rejects(cmd('order.approve',{orderId:order},'approve-1'),{code:'42501'});
    await assert.rejects(cmd('order.receive',{orderId:order,items:[{itemId:item,quantity:1}]},'receive-1'),{code:'42501'});
    await login(3);await assert.rejects(cmd('order.receive',{orderId:order,items:[{itemId:item,quantity:1}]},'receive-1'),{code:'22023'});
    await login(6);await assert.rejects(cmd('order.approve',{orderId:order},'approve-1'),{code:'42501'});
    await login(6,'aal2');await cmd('order.approve',{orderId:order},'approve-1');assert.equal((await workspace()).orders[0].status,'approved');
    await login(4,'aal2');assert.equal((await workspace()).canReadPayables,true);await assert.rejects(cmd('order.approve',{orderId:order},'approve-2'),{code:'42501'});
  });
  await check('Recebimento parcial e repetição atualizam estoque e financeiro atomicamente',async()=>{
    await login(3);
    const payload={orderId:order,items:[{itemId:item,quantity:1.5}],dueDate:'2027-01-31'};
    const r=await cmd('order.receive',payload,'receive-1');assert.deepEqual(await cmd('order.receive',payload,'receive-1'),r);
    let w=await workspace();assert.equal(w.stock[0].quantity,1.5);assert.equal(w.orders[0].status,'partially_received');assert.equal(w.orders[0].items[0].receivedQuantity,1.5);
    assert.deepEqual(w.payables,[]);assert.equal(w.canReadPayables,false);
    await login(4,'aal2');w=await workspace();assert.equal(w.payables.length,1);assert.equal(w.payables[0].amount,18.38);assert.equal(w.payables[0].dueDate,'2027-01-31');assert.equal(w.abc[0].value,18.38);
  });
  await check('Falhas de recebimento revertem integralmente qualquer entrada ou obrigação',async()=>{
    await login(3);let before=await workspace();
    for(const bad of [
      {items:[{itemId:item,quantity:3}]},
      {items:[{itemId:item,quantity:1},{itemId:item,quantity:1}]},
      {items:[{itemId:item,quantity:1},{itemId:id(999),quantity:1}]},
      {items:[{itemId:item,quantity:0}]},
      {items:[{itemId:item,quantity:1}],dueDate:'2027-99-99'},
    ]) await assert.rejects(cmd('order.receive',{orderId:order,...bad},'bad-receive'));
    assert.deepEqual(await workspace(),before);
    await login(4,'aal2');assert.equal((await workspace()).payables.length,1);
    await login(6,'aal2');await assert.rejects(cmd('order.cancel',{orderId:order},'bad-cancel'),{code:'22023'});
  });
  await check('Recebimento total mantém arredondamento cumulativo exato, encerra pedido',async()=>{
    await login(3);await cmd('order.receive',{orderId:order,items:[{itemId:item,quantity:2.5}]},'receive-2');
    await assert.rejects(cmd('order.receive',{orderId:order,items:[{itemId:item,quantity:1}]},'receive-3'),{code:'22023'});
    await login(4,'aal2');const w=await workspace();
    assert.equal(w.orders[0].status,'received');assert.equal(w.stock[0].quantity,4);assert.equal(w.payables.length,2);
    assert.equal(Math.round(w.payables.reduce((a,p)=>a+p.amount,0)*100),4900);assert.equal(w.abc[0].value,49);
  });
  await check('Cancelamento antes de recebimento, sem movimentação financeira ou de estoque',async()=>{
    await login(6,'aal2');const second=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:1,unitCost:12}]},'order-2')).id;
    await cmd('order.cancel',{orderId:second},'cancel-2');assert.equal((await workspace()).orders.find(x=>x.id===second).status,'cancelled');
    assert.equal((await workspace()).payables.length,2);assert.equal((await workspace()).stock[0].quantity,4);
    await assert.rejects(cmd('order.approve',{orderId:second},'approve-2'),{code:'22023'});
  });
  await check('Reconciliação após recarga confirma só comando comprometido do ator e unidade originais',async()=>{
    await login(3);const found=await status('receive-2');
    assert.equal(found.found,true);assert.equal(found.kind,'order.receive');assert.match(found.id,/^[0-9a-f-]{36}$/);
    assert.deepEqual(await status('nao-gravado'),{found:false});assert.deepEqual(await status('bad-receive'),{found:false});
    assert.deepEqual(await status('supplier-1'),{found:false});await assert.rejects(status('receive-2',12),{code:'42501'});
    for(const key of ['', ' receive-2', 'a b', 'x'.repeat(129), null]) await assert.rejects(status(key),{code:'22023'});
    await login(6,'aal2');assert.deepEqual(await status('receive-2'),{found:false});
    await login(1,'aal2');assert.deepEqual(await status('receive-2'),{found:false});assert.deepEqual(await status('receive-2',12),{found:false});
    await login(9);await assert.rejects(status('receive-2'),{code:'42501'});
  });
  await check('Negação de sessão revogada, estranhos, anon e acesso direto às tabelas; trilha imutável',async()=>{
    for(const actor of [5,9]){await login(actor,'aal2');await assert.rejects(workspace(),{code:'42501'});}
    await login(8);assert.equal((await workspace(12)).orders.length,0);await assert.rejects(workspace(),{code:'42501'});
    await login(2);for(const table of ['purchase_suppliers','purchase_products','purchase_quotes','purchase_orders','purchase_order_items','purchase_stock','purchase_receipts','purchase_receipt_items','purchase_payables','purchase_commands']){
      await assert.rejects(q('select * from erp_private.'+table),{code:'42501'});await assert.rejects(q('delete from erp_private.'+table),{code:'42501'});
    }
    await db.exec('reset role; set role anon');await assert.rejects(workspace(),{code:'42501'});
    await db.exec('reset role; set role service_role');assert.equal((await q("select count(*)::int n from erp_private.purchase_commands where kind='order.receive'")).rows[0].n,2);
    await assert.rejects(workspace(),{code:'42501'});
  });
  if(native){
    await check('Concorrência PostgreSQL real: duas chaves concorrentes não recebem acima do saldo; mesma chave não duplica',async()=>{
      await login(6,'aal2');const order2=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:1,unitCost:10}]},'order-race')).id;
      await cmd('order.approve',{orderId:order2},'approve-race');
      const item2=(await workspace()).orders.find(x=>x.id===order2).items[0].id;
      const c1=cluster.getPgClient(),c2=cluster.getPgClient();await c1.connect();await c2.connect();
      try{
        for(const c of [c1,c2]){await c.query("set statement_timeout='10s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(3),session_id:id(103),aal:'aal1'})]);}
        const receive=(c,key,payload)=>c.query('select public.erp_purchase_command_v1($1,$2,$3,$4) r',[id(11),'order.receive',payload,key]);
        const payload={orderId:order2,items:[{itemId:item2,quantity:0.5}]};
        const same=await Promise.all([receive(c1,'race-same',payload),receive(c2,'race-same',payload)]);
        assert.deepEqual(same[0].rows[0].r,same[1].rows[0].r);
        const different=await Promise.allSettled([receive(c1,'race-one',payload),receive(c2,'race-two',payload)]);
        assert.equal(different.filter(x=>x.status==='fulfilled').length,1);assert.equal(different.find(x=>x.status==='rejected').reason.code,'22023');
        const w=await workspace();assert.equal(w.orders.find(x=>x.id===order2).status,'received');assert.equal(w.stock[0].quantity,5);assert.equal(w.payables.filter(x=>x.orderId===order2).length,2);
      }finally{await c1.end();await c2.end();}
    });
  }
  console.log(`PASS ${passed}/${passed} compras (${native?'PostgreSQL nativo':'PGlite'})`);
} finally { await db.close(); }
