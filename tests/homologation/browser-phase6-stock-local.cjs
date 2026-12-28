// Browser + actual versioned SQL in an ephemeral PGlite database.
// Auth/JWT and HTTP transport are fixtures; no calls to live Supabase or Railway.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { createRequire } = require('node:module')
const { readdir, readFile } = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const dbRequire = createRequire(path.join(__dirname, '../backend-db/package.json'))
const { PGlite } = dbRequire('@electric-sql/pglite')
const { btree_gist } = dbRequire('@electric-sql/pglite/contrib/btree_gist')
const origin = 'https://erp-qa.invalid'
const appUrl = process.env.ERP_QA_DEMO_URL || 'http://127.0.0.1:5178'
const uuid = n => '44000000-0000-4000-8000-' + String(n).padStart(12,'0')
const company = uuid(1), unit = uuid(2), unrelatedUnit = uuid(3)
const stamp = '2026-12-26T11:00:00Z'
const db = new PGlite({ extensions:{ btree_gist } })
const q = (s,p=[]) => db.query(s,p)
const users = { owner:uuid(10), reception:uuid(11), finance:uuid(12), buyer:uuid(13), stockkeeper:uuid(14) }
const claims = role => ({sub: users[role],session_id:uuid(100+Object.keys(users).indexOf(role)),aal:'aal2',role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})
const jwt = role => Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify(claims(role))).toString('base64url')+'.fixture'
let passed=0
async function check(label,fn){ await fn(); console.log('PASS '+label); passed++ }
async function loginDb(role){
  await db.exec('reset role; set role authenticated')
  await q("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(claims(role))])
}
async function cmd(action,payload){
  return (await q('select public.erp_purchase_command_v1($1,$2,$3::jsonb,$4) r',[unit,action,JSON.stringify(payload),randomUUID()])).rows[0].r
}
async function workspace(){
  return (await q("select public.erp_purchase_query_v1($1,'workspace','{}'::jsonb) r",[unit])).rows[0].r
}
async function setup(){
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`)
  const dir=path.join(__dirname,'../../supabase/migrations')
  for(const migration of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort()) await db.exec(await readFile(path.join(dir,migration),'utf8'))
  await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA Fictícia','petshop')",[company])
  await q("insert into public.erp_units(id,company_id,name) values($1,$3,'Loja QA'),($2,$3,'Outra loja')",[unit,unrelatedUnit,company])
  for(const [i,[role,user]] of Object.entries(Object.entries(users))){
    await q('insert into auth.users values($1)',[user])
    await q('insert into auth.sessions(id,user_id) values($1,$2)',[uuid(100+Number(i)),user])
    await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[user,company,role==='owner'?null:unit,role])
  }
  await loginDb('owner')
}
async function browserContext(browser,role){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'America/Sao_Paulo'})
  const user={id:users[role],aud:'authenticated',role:'authenticated',email:role+'@fixture.invalid',app_metadata:{},user_metadata:{},created_at:stamp}
  const calls=[]
  let dropAction=null
  let queue=Promise.resolve()
  await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin===new URL(appUrl).origin) return route.continue()
    if(url.origin!==origin) return route.abort()
    const run=async()=>{
      const pf=(data,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(data)})
      if(req.method()==='OPTIONS') return pf({})
      try {
        if(url.pathname==='/auth/v1/token') return pf({access_token:jwt(role),refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,user})
        if(url.pathname==='/auth/v1/user') return pf(user)
        if(url.pathname.startsWith('/auth/v1/')) return pf({})
        await loginDb(role)
        if(url.pathname.endsWith('/erp_memberships')) return pf((await q('select company_id,unit_id,role from public.erp_memberships where user_id=$1 and active',[user.id])).rows)
        if(url.pathname.endsWith('/erp_companies')) return pf((await q('select id,name from public.erp_companies where active')).rows)
        if(url.pathname.endsWith('/erp_units')) return pf((await q('select id,company_id,name,timezone_name from public.erp_units where active order by name')).rows)
        if(url.pathname.endsWith('/erp_purchase_query_v1')){
          const a=req.postDataJSON();calls.push(['query',a]);return pf((await q('select public.erp_purchase_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_purchase_command_v1')){
          const a=req.postDataJSON();calls.push(['command',a]);const result=(await q('select public.erp_purchase_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
        }
        if(url.pathname.endsWith('/erp_stock_query_v1')){
          const a=req.postDataJSON();calls.push(['stock.query',a]);return pf((await q('select public.erp_stock_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_stock_command_v1')){
          const a=req.postDataJSON();calls.push(['stock.command',a]);const result=(await q('select public.erp_stock_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
        }
        if(url.pathname.startsWith('/functions/v1/')) return pf({ok:true,data:[]})
        return pf([])
      } catch(e){return pf({code:e.code||'XX000',message:e.message},400)}
    }
    queue=queue.then(run)
    return queue
  })
  const page=await ctx.newPage();page.setDefaultTimeout(15000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto(appUrl+'/?area=estoque',{waitUntil:'domcontentloaded'})
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture-not-real')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByLabel('Empresa e unidade').waitFor()
  return {ctx,page,calls,errors,drain:()=>queue,dropNext:action=>{dropAction=action}}
}
async function stock(){
  return (await q("select public.erp_stock_query_v1($1,'workspace','{}'::jsonb) r",[unit])).rows[0].r
}
async function seed(){
  const supplier=(await cmd('supplier.create',{name:'Fornecedor QA'})).id
  const product=(await cmd('product.create',{name:'Ração QA',sku:'QA-RACAO',unit:'kg',minQuantity:5,referenceCost:5})).id
  await cmd('product.create',{name:'Coleira QA',sku:'QA-COLEIRA',unit:'un',minQuantity:2,referenceCost:12})
  const order=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:5,unitCost:5}]})).id
  await cmd('order.approve',{orderId:order})
  const item=(await workspace()).orders.find(x=>x.id===order).items[0].id
  await cmd('order.receive',{orderId:order,items:[{itemId:item,quantity:5}]})
  return product
}
// Tests run against fixture Auth/HTTP and actual SQL. No live credentials.
;(async()=>{
  await setup()
  const product=await seed()
  const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
  try{
    const {ctx,page,calls,errors,drain,dropNext}=await browserContext(browser,'owner')
    const btn=name=>page.getByRole('button',{name,exact:true})
    const tab=name=>page.getByRole('tab',{name,exact:true})
    const dialog=()=>page.getByRole('dialog')
    const date=async(days)=>(await q("select ((now() at time zone 'America/Sao_Paulo')::date+$1::int)::text d",[days])).rows[0].d
    await check('Owner vê recebimento real, pesquisa produto por nome/SKU, sem misturar unidade',async()=>{
      await page.getByRole('heading',{name:'Estoque',exact:true}).waitFor()
      await page.getByText('Ração QA',{exact:true}).waitFor()
      assert.ok(await page.getByText('Coleira QA',{exact:true}).isVisible())
      await page.getByLabel('Pesquisar estoque').fill('QA-RACAO')
      assert.ok(await page.getByText('Ração QA',{exact:true}).isVisible())
      assert.equal(await page.getByText('Coleira QA',{exact:true}).count(),0)
      await page.getByLabel('Pesquisar estoque').fill('')
      assert.equal((await stock()).products.find(x=>x.id===product).quantity,5)
      assert.equal((await stock()).lots[0].expiresOn,null)
      await page.getByLabel('Empresa e unidade').selectOption(unrelatedUnit)
      await btn('Estoque').click()
      await page.getByText(/Nenhum produto cadastrado/).waitFor()
      assert.equal(await page.getByText('Ração QA',{exact:true}).count(),0)
      await page.getByLabel('Empresa e unidade').selectOption(unit)
      await btn('Estoque').click()
      await page.getByText('Ração QA',{exact:true}).waitFor()
    })
    await check('Identificação parcial de lote recebido preserva saldo e sugere 30% por 30 dias',async()=>{
      await tab('Lotes e validade').click()
      await btn('Identificar').click()
      await dialog().getByLabel('Quantidade',{exact:true}).fill('2')
      await dialog().getByLabel('Código do lote',{exact:true}).fill('QA-LOTE')
      await dialog().getByLabel('Validade',{exact:true}).fill(await date(30))
      await dialog().getByLabel('Motivo / referência',{exact:true}).fill('Conferência QA')
      await dialog().getByRole('button',{name:'Confirmar registro',exact:true}).click()
      await dialog().waitFor({state:'hidden'})
      await page.getByText('Sugestão 30%',{exact:true}).waitFor()
      await drain()
      assert.equal((await stock()).products.find(x=>x.id===product).quantity,5)
      assert.equal((await stock()).products.find(x=>x.id===product).unknownQuantity,3)
      assert.equal((await stock()).lots.find(x=>x.lotCode==='QA-LOTE').quantity,2)
      await btn('Até 90 dias').click()
      assert.equal(await page.getByText('Lote sem código · Recebimento',{exact:true}).count(),0)
    })
    await check('Entrada, resposta perdida após commit, reenvio idempotente com unidade bloqueada',async()=>{
      await btn('Entrada manual').click()
      await dialog().getByLabel('Produto',{exact:true}).selectOption(product)
      await dialog().getByLabel('Quantidade',{exact:true}).fill('1')
      await dialog().getByLabel('Motivo / referência',{exact:true}).fill('Inventário QA')
      dropNext('stock.in')
      await dialog().getByRole('button',{name:'Confirmar registro',exact:true}).click()
      const retry=dialog().getByRole('button',{name:'Reenviar mesma operação',exact:true})
      await retry.waitFor()
      assert.equal(await page.getByLabel('Empresa e unidade').isDisabled(),true)
      await drain()
      assert.equal((await stock()).products.find(x=>x.id===product).quantity,6)
      await retry.click();await dialog().waitFor({state:'hidden'});await drain()
      const writes=calls.filter(x=>x[0]==='stock.command'&&x[1].p_action==='stock.in')
      assert.equal(writes.length,2);assert.equal(writes[0][1].p_idempotency_key,writes[1][1].p_idempotency_key)
      assert.equal((await stock()).products.find(x=>x.id===product).quantity,6)
    })
    await check('Saída em lote identificado e trilha persistem, inclusive após reload',async()=>{
      await btn('Até 90 dias').click()
      await page.getByRole('row').filter({hasText:'QA-LOTE'}).getByRole('button',{name:'Saída',exact:true}).click()
      await dialog().getByLabel('Quantidade',{exact:true}).fill('0.5')
      await dialog().getByLabel('Finalidade da saída',{exact:true}).selectOption('consumption')
      await dialog().getByLabel('Motivo / referência',{exact:true}).fill('Consumo QA')
      await dialog().getByRole('button',{name:'Confirmar registro',exact:true}).click()
      await dialog().waitFor({state:'hidden'});await drain()
      assert.equal((await stock()).products.find(x=>x.id===product).quantity,5.5)
      await tab('Movimentações').click()
      await page.getByText('Consumo QA',{exact:true}).waitFor()
      await page.reload({waitUntil:'domcontentloaded'})
      await page.getByRole('heading',{name:'Estoque',exact:true}).waitFor()
      await tab('Movimentações').click();await page.getByText('Consumo QA',{exact:true}).waitFor()
      assert.equal(errors.length,0,errors.join('\n'))
    })
    await check('Mobile 390px, tema escuro e rolagem interna da tabela sem overflow da página',async()=>{
      await page.setViewportSize({width:390,height:844})
      await tab('Produtos').click()
      const theme=page.getByRole('button',{name:/Modo (escuro|claro)/i})
      await theme.click()
      await page.getByText('Ração QA',{exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
      await theme.click()
    })
    await check('Compras calcula reposição a partir do saldo físico, exclui vencidos e não soma entradas históricas',async()=>{
      await loginDb('owner')
      const lot=(await stock()).lots.find(l=>l.lotCode==='QA-LOTE')
      const stockWrite=(action,payload)=>q('select public.erp_stock_command_v1($1,$2,$3::jsonb,$4) r',[unit,action,JSON.stringify(payload),randomUUID()])
      await stockWrite('stock.in',{productId:product,quantity:3,reason:'QA vencido',lotCode:'QA-VENCIDO',expiresOn:await date(0)})
      await stockWrite('stock.out',{lotId:lot.id,quantity:1,reason:'QA reposição',purpose:'consumption'})
      assert.equal((await stock()).products.find(x=>x.id===product).quantity,7.5)
      const purchase=(await workspace()).stock.find(x=>x.productId===product)
      assert.equal(purchase.quantity,7.5);assert.equal(purchase.expiredQuantity,3)
      await btn('Abrir menu de navegação').click()
      await btn('Compras').click()
      await page.getByRole('tab',{name:'Estoque e reposição',exact:true}).click()
      const row=page.getByRole('row').filter({hasText:'Ração QA'})
      await row.getByText('Físico 7,5 · Vencido 3 · Sem validade 4',{exact:true}).waitFor()
      const cells=row.getByRole('cell');assert.equal(await cells.last().innerText(),'5,5')
      await btn('Abrir menu de navegação').click()
      await btn('Estoque').click();await page.getByRole('heading',{name:'Estoque',exact:true}).waitFor()
    })
    await ctx.close()
    const buyer=await browserContext(browser,'buyer')
    await check('Comprador consulta estoque sem ação escrita; recepção não recebe requisição de estoque',async()=>{
      await buyer.page.getByText('Ração QA',{exact:true}).waitFor()
      assert.equal(await buyer.page.getByRole('button',{name:'Entrada manual',exact:true}).count(),0)
      assert.ok(await buyer.page.getByText(/Seu perfil permite consulta/).isVisible())
      await buyer.ctx.close()
      const reception=await browserContext(browser,'reception')
      await reception.page.getByText(/Estoque restrito aos perfis/).waitFor()
      assert.equal(reception.calls.filter(x=>x[0]==='stock.query').length,0)
      await reception.ctx.close()
    })
  }finally{await browser.close();await db.close()}
  console.log('Stock Chromium + SQL fixture: '+passed+'/'+passed+' passed')
})().catch(e=>{console.error(e);process.exitCode=1})
