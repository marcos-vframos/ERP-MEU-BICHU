// Ciclo 025 — PDV integrado. Use --native para testar concorrência real.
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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-pdv-pg-'));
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
  for(let n=1;n<=5;n++){await q('insert into auth.users values($1)',[id(n)]);await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]);}
  for(const c of [10,20])await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','petshop')",[id(c)]);
  for(const [u,c] of [[11,10],[12,10],[21,20]])await q("insert into public.erp_units(id,company_id,name,timezone_name) values($1,$2,'Local QA','America/Sao_Paulo')",[id(u),id(c)]);
  for(const [n,c,u,role] of [[1,10,null,'owner'],[2,10,11,'reception'],[3,20,null,'owner'],[4,10,12,'manager'],[5,10,11,'manager']])await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  for(const [t,c,u] of [[31,10,11],[32,10,11],[33,10,11],[34,10,12]])await q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,'Tutor QA','11900000000')",[id(t),id(c),id(u)]);
  await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,'Pet QA','canino')",[id(41),id(10),id(11),id(31)]);
  await login(1);
  const cmd=async(action,payload,unit=11)=>(await q('select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r',[id(unit),action,JSON.stringify(payload),randomUUID()])).rows[0].r;
  const stock=async(action,payload)=>(await q('select public.erp_stock_command_v1($1,$2,$3::jsonb,$4) r',[id(11),action,JSON.stringify(payload),randomUUID()])).rows[0].r;
  const stockWs=async()=>(await q("select public.erp_stock_query_v1($1,'workspace','{}') r",[id(11)])).rows[0].r;
  const report=async(u=11,from=null,to=null,offset=0)=>(await q('select public.erp_finance_discounts_v1($1,$2,$3,$4) r',[id(u),from,to,offset])).rows[0].r;
  const ws=async()=>(await q("select public.erp_finance_query_v1($1,'workspace','{}') r",[id(11)])).rows[0].r;
  const pdv = async (action='workspace', payload={}, unit=11) =>
    (await q('select public.erp_pdv_query_v1($1,$2,$3::jsonb) r',[id(unit), action, JSON.stringify(payload)])).rows[0].r;
  const record = async (payload, key=randomUUID(), client=db, unit=11) =>
    (await client.query("select public.erp_pdv_command_v1($1,'sale.record',$2::jsonb,$3) r",
      [id(unit), JSON.stringify(payload), key])).rows[0].r;
  const cart = (lotId, quantity=1, unitPriceCents=10000, tutor=31) =>
    ({tutorId:id(tutor), items:[{lotId, quantity, unitPriceCents}]});
  const prepare = async payload => {
    const {paidCents, previewToken} = await pdv('sale.preview', payload);
    return {...payload, paidCents, previewToken, method:'pix'};
  };
  const productId = (await purchaseCommand('product.create',
    {name:'Ração QA',sku:'QA-001',unit:'un',minQuantity:1,referenceCost:10})).id;
  const fill = async (lotCode, quantity, days=120) => {
    await stock('stock.in',{productId, quantity, reason:'Entrada QA', lotCode, expiresOn:await dateAfter(days)});
    return (await stockWs()).lots.find(l=>l.lotCode===lotCode).id;
  };
  const balance = async lotId => Number((await stockWs()).lots.find(l=>l.id===lotId).quantity);
  const state = async () => [(await pdv()).sales, await ws(), await report(), await stockWs()];
  const main = await fill('QA-001',12);
  const expired = await fill('VENCIDO',1,-1);
  const original = await prepare(cart(main,2,5000));
  const key = randomUUID();

  await check('ACL, escopo, autenticação forte e sessão revogada', async () => {
    const blocked = async () => {
      await assert.rejects(pdv(),{code:'42501'});
      await assert.rejects(record(original,key),{code:'42501'});
    };
    for (const n of [2,3,4]) { await login(n); await blocked(); }
    await login(1,'aal1'); await blocked();
    await db.exec('reset role; set role anon'); await blocked();
    await db.exec("reset role; update auth.sessions set not_after=now()-interval '1 day'");
    await login(1); await blocked();
    await db.exec('reset role; update auth.sessions set not_after=null');
    await login(1);
    await assert.rejects(q('select * from erp_private.pdv_sales'),{code:'42501'});
    await assert.rejects(pdv('sale.preview',cart(main),12));
    await assert.rejects(pdv('sale.preview',cart(main,1,5000,34)));
    assert.deepEqual((await pdv('workspace',{},12)).sales,[]);
  });

  await check('Carrinho inválido, lote vencido, falta de saldo, preço e total adulterados', async () => {
    const before = await state();
    for (const bad of [cart(expired),cart(main,13),cart(main,0),cart(main,1,-1),cart(main,1,0),cart(main,1,1.5)]) {
      await assert.rejects(pdv('sale.preview',bad));
      await assert.rejects(record({...original,...bad}));
    }
    for (const changes of [{paidCents:99},{previewToken:'x'},{method:'invalid'},cart(main,1,10000)]) {
      await assert.rejects(record({...original,...changes},key));
    }
    assert.deepEqual(await state(),before);
  });

  await check('Falha ao gravar venda desfaz caixa, estoque e CRM e libera a chave', async () => {
    const before = await state();
    await db.exec(`reset role;
      create function public.qa_fail() returns trigger language plpgsql as $$
      begin raise exception 'falha simulada PDV'; end $$;
      create trigger qa_abort after insert on erp_private.pdv_sales for each row execute function public.qa_fail();`);
    await login(1);
    await assert.rejects(record(original,key),/falha simulada PDV/);
    await db.exec('reset role; drop trigger qa_abort on erp_private.pdv_sales; drop function public.qa_fail()');
    await login(1);
    assert.deepEqual(await state(),before);
  });

  await check('Uma venda, uma baixa, um recebimento e uma compra após reenvio e nova autenticação', async () => {
    const receipt = await record(original,key);
    await login(1);
    assert.deepEqual(await record(original,key),receipt);
    await assert.rejects(record({...original,method:'cash'},key));
    await assert.rejects(record(original));
    assert.equal((await pdv()).sales.length,1);
    assert.equal((await pdv()).sales[0].id,receipt.id);
    assert.equal(await balance(main),10);
    const finance = await ws();
    assert.equal(finance.totals.netCents,10000);
    assert.equal(finance.totals.receivableCents,0);
    assert.equal(finance.titles.find(t=>t.id===receipt.titleId).status,'settled');
    assert.equal(finance.movements.find(m=>m.id===receipt.settlementId).method,'pix');
    const crm = await report();
    assert.equal(crm.total,1);
    assert.equal(crm.earnedCents,300);
    assert.equal(crm.entries[0].id,receipt.purchaseId);
    await assert.rejects(q("select public.erp_finance_command_v1($1,'settlement.reverse',$2::jsonb,$3)",
      [id(11),JSON.stringify({settlementId:receipt.settlementId,reason:'Erro de caixa'}),randomUUID()]),
      /estorno financeiro isolado/);
    await login(5);
    assert.equal((await pdv()).sales[0].id,receipt.id);
    assert.deepEqual(await pdv('command.status',{key}),{found:false});
    await assert.rejects(record(original,key),{code:'42501'});
    await login(3);
    await assert.rejects(pdv('command.status',{key}),{code:'42501'});
    await assert.rejects(record(original,key),{code:'42501'});
    await login(1);
  });

  await check('Voucher e cashback obrigatório reduzem a entrada líquida e não duplicam descontos', async () => {
    await cmd('consent.set',{tutorId:id(31),granted:true});
    const voucherId = (await cmd('voucher.create',{tutorId:id(31)})).id;
    const payload = {...cart(main),voucherId};
    const second = await prepare(payload);
    assert.equal(second.paidCents,9400);
    await record(second);
    await assert.rejects(prepare(payload));
    assert.equal((await ws()).totals.netCents,19400);
    const crm = await report();
    assert.equal(crm.voucherCents,300);
    assert.equal(crm.redeemedCents,300);
    assert.equal(crm.earnedCents,582);
    assert.equal(crm.paidCents,19400);
    assert.equal(await balance(main),9);
  });

  await check('Pagamento integral em cashback não produz recebimento fictício', async () => {
    const free = await prepare(cart(main,1,200));
    assert.equal(free.paidCents,0);
    const before = await ws();
    await record({...free,method:'other'});
    assert.deepEqual(await ws(),before);
    assert.equal((await report()).redeemedCents,500);
    assert.equal(await balance(main),8);
  });

  const reconcile = async k => (await q('select public.erp_pdv_reconcile_v1($1,$2) r',[id(11),k])).rows[0].r;
  await check('Reconciliação conserva a venda confirmada e impede execução tardia de chave abandonada', async () => {
    const status = await pdv('command.status',{key});
    assert.equal(status.found,true);
    assert.equal(status.kind,'sale.record');
    assert.equal(status.id,(await record(original,key)).id);
    assert.deepEqual(await reconcile(key),status);
    const k = randomUUID();
    const pending = await prepare(cart(main));
    assert.deepEqual(await reconcile(k),{found:false,abandoned:true});
    await assert.rejects(record(pending,k));
    assert.equal(await balance(main),8);
  });

  await check('Dois lotes, arredondamento por linha e limites de precisão', async () => {
    const other = await fill('QA-002',2);
    const today = await fill('HOJE',1,0);
    const payload = cart(main,0.125,1004,32);
    for (const invalid of [cart(today),cart(other,0.0001),cart(other,0.001,1),
      {...payload,items:[...payload.items,...payload.items]}]) await assert.rejects(prepare(invalid));
    payload.items.push(...cart(other,1,101).items);
    await login(5);
    const multi = await prepare(payload);
    assert.equal(multi.paidCents,227);
    await record(multi);
    await login(1);
    assert.equal(await balance(main),7.875);
    assert.equal(await balance(other),1);
    assert.equal((await ws()).totals.netCents,19627);
  });

  await check('Indicadores mensais reconciliam PDV, série e mapa sem acesso cruzado', async () => {
    const monthly = async () => (await q('select public.erp_monthly_sales_indicators_v1($1) r',[id(11)])).rows[0].r;
    const report = await monthly();
    assert.equal(report.summary.net, (await ws()).totals.netCents);
    assert.equal(report.summary.net, report.summary.gross - report.summary.discounts);
    assert.equal(report.daily.filter(row => row.period === 0).reduce((sum,row) => sum + row.volume,0), report.summary.sales);
    assert.equal(report.heat.reduce((sum,row) => sum + row.volume,0), report.summary.sales);
    assert.ok(report.summary.items > 0 && report.summary.customers > 0);
    await login(3);
    await assert.rejects(monthly(),{code:'42501'});
    await login(1);
  });

  if (native) {
    const clients = [cluster.getPgClient(),cluster.getPgClient()];
    try {
      for (const c of clients) {
        await c.connect();
        await c.query("set statement_timeout='10s'; set role authenticated");
        await c.query("select set_config('request.jwt.claims',$1,false)",[claims(1)]);
      }
      await check('Concorrência • dupla confirmação da mesma chave só movimenta uma vez', async () => {
        const k = randomUUID();
        const order = await prepare(cart(main,1,5000,33));
        const [a,b] = await Promise.all(clients.map(c=>record(order,k,c)));
        assert.deepEqual(a,b);
        assert.equal(await balance(main),6.875);
        assert.equal((await ws()).totals.netCents,24627);
      });
      await check('Concorrência • tutores diferentes disputando a última unidade', async () => {
        const last = await fill('ULTIMA',1);
        const orders = await Promise.all([31,32].map(n=>prepare(cart(last,1,1500,n))));
        const before = await ws();
        const count = (await report()).total;
        const results = await Promise.allSettled(clients.map((c,i)=>record(orders[i],randomUUID(),c)));
        const winners = results.filter(r=>r.status==='fulfilled');
        assert.equal(winners.length,1);
        assert.ok(['22023','23514','40001'].includes(results.find(r=>r.status==='rejected').reason.code));
        assert.equal(await balance(last),0);
        assert.equal((await report()).total,count+1);
        assert.equal((await ws()).totals.netCents,before.totals.netCents+winners[0].value.paidCents);
      });
      await check('Concorrência • duas chaves não podem consumir o mesmo cashback', async () => {
        const order = await prepare(cart(main,1,5000,33));
        assert.equal(order.paidCents,4850);
        const before = await ws();
        const qty = await balance(main);
        const results = await Promise.allSettled(clients.map(c=>record(order,randomUUID(),c)));
        assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
        assert.equal(await balance(main),qty-1);
        assert.equal((await ws()).totals.netCents,before.totals.netCents+4850);
      });
      await check('Concorrência • reconciliação e comando em trânsito concordam sobre o desfecho', async () => {
        const order = await prepare(cart(main));
        const k = randomUUID();
        const qty = await balance(main);
        const [sale,resolution] = await Promise.allSettled([record(order,k,clients[0]),reconcile(k)]);
        assert.equal(resolution.status,'fulfilled');
        assert.deepEqual(await pdv('command.status',{key:k}),resolution.value);
        if (resolution.value.found) {
          assert.equal(sale.status,'fulfilled');
          assert.equal(sale.value.id,resolution.value.id);
          assert.equal(await balance(main),qty-1);
        } else {
          assert.equal(resolution.value.abandoned,true);
          assert.equal(sale.status,'rejected');
          assert.equal(await balance(main),qty);
        }
      });
    } finally { await Promise.allSettled(clients.map(c=>c.end())); }
  }
  await check('Troca parcial por linha preserva venda e gera vale fixo idempotente resgatável', async () => {
    await login(1);
    const first = await fill('QA-EXCH-1',5);
    const second = await fill('QA-EXCH-2',5);
    const basket = cart(first,2,1001,32);
    basket.items.push(...cart(second,1,1000,32).items);
    const sale = await record(await prepare(basket));
    const date = await dateAfter(0);
    const search = (filters,unit=11) => q("select public.erp_pdv_exchange_query_v1($1,'search',$2::jsonb) r",[id(unit),JSON.stringify(filters)]).then(r=>r.rows[0].r);
    const issue = (line, quantity, key=randomUUID(),unit=11) => q('select public.erp_pdv_exchange_issue_v1($1,$2,$3,$4,$5,$6) r',
      [id(unit),sale.id,line,quantity,'Embalagem incompatível',key]).then(r=>r.rows[0].r);
    const fiscal = number => q('select public.erp_pdv_exchange_register_fiscal_v1($1,$2,$3) r',[id(11),sale.id,number]);
    const before = await state();
    await assert.rejects(search({}),{code:'22023'});
    await fiscal('0008');
    await assert.rejects(fiscal('0009'),{code:'22023'});
    await db.exec('reset role');
    await q(`insert into erp_private.registry_tutor_details(company_id,unit_id,tutor_id,details) values($1,$2,$3,'{"document":"731.920.000-00"}')`,[id(10),id(11),id(32)]);
    await login(1);
    const filters={date,fiscalReceipt:'0008',paidCents:sale.paidCents,cpf:'73192000000'};
    assert.equal((await search(filters))[0].id,sale.id);
    assert.deepEqual(await search({...filters,cpf:'00000000000'}),[]);
    await login(3);
    await assert.rejects(search(filters),{code:'42501'});
    await assert.rejects(issue(1,1),{code:'42501'});
    await login(1,'aal1');
    await assert.rejects(issue(1,1),{code:'42501'});
    await login(1);
    const exchangeKey=randomUUID();
    const exchange=await issue(1,1,exchangeKey);
    const linePaid=Math.floor(2002*sale.paidCents/3002);
    assert.equal(exchange.amountCents,Math.floor(linePaid/2));
    assert.deepEqual(await issue(1,1,exchangeKey),exchange);
    await assert.rejects(issue(1,0.5,exchangeKey),{code:'22023'});
    await assert.rejects(issue(1,1.001),{code:'22023'});
    const remaining=(await search(filters))[0].lines;
    assert.deepEqual(remaining.map(x=>x.remaining),[1,1]);
    const exchangeRest=await issue(1,1);
    assert.equal(exchange.amountCents+exchangeRest.amountCents,linePaid);
    await assert.rejects(issue(1,1),{code:'22023'});
    assert.deepEqual(await state(),before);
    assert.equal((await search(filters))[0].lines[1].remaining,1);

    await cmd('consent.set',{tutorId:id(32),granted:false});
    const credits=async()=>(await q("select public.erp_pdv_exchange_query_v1($1,'credits','{}') r",[id(11)])).rows[0].r;
    assert.ok((await credits()).some(x=>x.id===exchange.voucherId));
    await assert.rejects(prepare({...cart(first,1,10000,31),voucherId:exchange.voucherId}),{code:'42501'});
    await assert.rejects(prepare({...cart(first,1,exchange.amountCents-1,32),voucherId:exchange.voucherId}),{code:'22023'});
    const redeem=await prepare({...cart(first,1,10000,32),voucherId:exchange.voucherId});
    const redeemed=await record(redeem);
    assert.equal(redeemed.voucherDiscountCents,exchange.amountCents);
    await assert.rejects(prepare({...cart(first,1,10000,32),voucherId:exchange.voucherId}),{code:'22023'});
    assert.equal((await credits()).some(x=>x.id===exchange.voucherId),false);
  });
  await check('Doca evita conflitos e vincula referência fiscal somente após recebimento',async()=>{
    await login(1);
    const supplier=(await purchaseCommand('supplier.create',{name:'Fornecedor de descarga QA'})).id;
    const product=(await purchaseCommand('product.create',{name:'Mercadoria para doca QA',sku:'DOCA-QA',unit:'un',minQuantity:0,referenceCost:4})).id;
    const order=(await purchaseCommand('order.create',{supplierId:supplier,items:[{productId:product,quantity:3,unitCost:4}]})).id;
    await purchaseCommand('order.approve',{orderId:order});
    const workspace=(await q("select public.erp_purchase_query_v1($1,'workspace','{}') r",[id(11)])).rows[0].r;
    const item=workspace.orders.find(x=>x.id===order).items[0].id;
    const dock=async(action,payload,unit=11)=>(await q('select public.erp_receiving_dock_v1($1,$2,$3::jsonb) r',[id(unit),action,JSON.stringify(payload)])).rows[0].r;
    const request={id:randomUUID(),orderId:order,startAt:(await dateAfter(1))+'T08:00',minutes:30,dock:'Doca 1'};
    assert.equal((await dock('book',request)).state,'booked');
    assert.deepEqual(await dock('book',request),await dock('book',request));
    await assert.rejects(dock('book',{...request,id:randomUUID()}),{code:'22023'});
    assert.equal((await dock('unload',{id:request.id})).state,'unloading');
    await assert.rejects(dock('finish',{id:request.id,fiscalReference:'2201'}),{code:'22023'});
    await purchaseCommand('order.receive',{orderId:order,items:[{itemId:item,quantity:3}]});
    assert.equal((await dock('finish',{id:request.id,fiscalReference:'2201'})).state,'checked');
    const refs=await dock('documents',{reference:'2201'});
    assert.equal(refs.length,1);
    assert.equal(refs[0].source_id,order);
    assert.deepEqual(await dock('documents',{reference:'2201'},12),[]);
    await login(3);
    await assert.rejects(dock('documents',{reference:'2201'}),{code:'42501'});
  });
  console.log('PDV',native?'PostgreSQL':'PGlite',passed,'OK');
} finally { await db.close(); }
