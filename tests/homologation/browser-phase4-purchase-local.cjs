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
        if(url.pathname.startsWith('/functions/v1/')) return pf({ok:true,data:[]})
        return pf([])
      } catch(e){return pf({code:e.code||'XX000',message:e.message},400)}
    }
    queue=queue.then(run)
    return queue
  })
  const page=await ctx.newPage();page.setDefaultTimeout(15000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto(appUrl+'/?area=compras',{waitUntil:'domcontentloaded'})
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture-not-real')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByLabel('Empresa e unidade').waitFor()
  return {ctx,page,calls,errors,drain:()=>queue,dropNext:action=>{dropAction=action}}
}
// Tests follow below; fixtures for Auth and transport are never sent externally.
;(async()=>{
  await setup()
  const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
  try{
    let {ctx,page,calls,errors,drain,dropNext}=await browserContext(browser,'owner')
    const tab=name=>page.getByRole('tab',{name,exact:true})
    const dialog=()=>page.getByRole('dialog')
    const btn=name=>page.getByRole('button',{name,exact:true})
    const save=async()=>{await dialog().getByRole('button',{name:'Salvar',exact:true}).click();await dialog().waitFor({state:'hidden'})}
    let supplier,product,order
    await check('Owner abre Compras, cadastra fornecedor e produto persistidos pelo SQL',async()=>{
      await tab('Cadastros').click()
      await btn('Novo fornecedor').click()
      await dialog().getByLabel('Nome do fornecedor').fill('Fornecedor QA')
      dropNext('supplier.create')
      await dialog().getByRole('button',{name:'Salvar',exact:true}).click()
      const retry=dialog().getByRole('button',{name:'Reenviar mesma operação'})
      await retry.waitFor()
      assert.equal(await page.getByLabel('Empresa e unidade').isDisabled(),true,'unidade bloqueada na operação incerta')
      await drain();assert.equal((await workspace()).suppliers.length,1,'commit ocorreu antes da resposta perdida')
      await retry.click();await dialog().waitFor({state:'hidden'})
      await drain()
      const writes=calls.filter(x=>x[0]==='command'&&x[1].p_action==='supplier.create')
      assert.equal(writes.length,2)
      assert.equal(writes[0][1].p_idempotency_key,writes[1][1].p_idempotency_key)
      assert.equal((await workspace()).suppliers.length,1,'retry idempotente')
      await page.getByText('Fornecedor QA',{exact:true}).waitFor()
      await btn('Novo produto').click()
      await dialog().getByLabel('Nome do produto').fill('Ração QA')
      await dialog().getByLabel('SKU',{exact:true}).fill('QA-001')
      await dialog().getByLabel('Unidade de medida').fill('kg')
      await dialog().getByLabel('Estoque mínimo').fill('5')
      await dialog().getByLabel('Custo de referência (R$)').fill('10.25')
      await save()
      await page.getByText('Ração QA',{exact:true}).waitFor()
      await drain()
      const data=await workspace()
      supplier=data.suppliers[0];product=data.products[0]
      assert.equal(product.referenceCost,10.25);assert.equal(supplier.name,'Fornecedor QA')
    })
    await check('Cotação real e geração de pedido com os valores ofertados',async()=>{
      await tab('Cotações').click();await btn('Nova cotação').click()
      await dialog().getByLabel('Fornecedor',{exact:true}).selectOption(supplier.id)
      await dialog().getByLabel('Produto',{exact:true}).selectOption(product.id)
      await dialog().getByLabel('Quantidade da oferta').fill('10')
      await dialog().getByLabel('Preço unitário ofertado (R$)').fill('10.25')
      await save()
      await btn('Criar pedido').click()
      assert.equal(await dialog().getByLabel('Quantidade 1',{exact:true}).inputValue(),'10')
      assert.equal(await dialog().getByLabel('Preço unitário 1 (R$)').inputValue(),'10.25')
      await save()
      await drain();const data=await workspace()
      assert.equal(data.quotes.length,1);assert.equal(data.orders.length,1)
      order=data.orders[0];assert.equal(order.status,'draft');assert.equal(order.items[0].unitCost,10.25)
    })
    await check('Pedido aprovado e recebido em duas parcelas sem duplicar estoque ou títulos',async()=>{
      await tab('Pedidos').click()
      const detail=page.locator('details').filter({hasText:'Fornecedor QA'})
      const expand=async()=>{await detail.waitFor(); if(!(await detail.evaluate(el=>el.open))) await detail.locator('summary').click()}
      await expand();await btn('Aprovar').click();await dialog().getByRole('button',{name:'Confirmar aprovação'}).click();await dialog().waitFor({state:'hidden'})
      await detail.getByText('Aprovado',{exact:true}).waitFor()
      await expand();await btn('Receber itens').click()
      await dialog().getByLabel('Recebido agora').fill('4')
      await dialog().getByRole('button',{name:'Confirmar recebimento'}).click();await dialog().waitFor({state:'hidden'})
      await detail.getByText('Recebimento parcial',{exact:true}).waitFor()
      await drain();let data=await workspace()
      assert.equal(data.stock[0].quantity,4);assert.equal(data.payables[0].amount,41)
      await expand();await btn('Receber itens').click()
      await dialog().getByLabel('Recebido agora').fill('6')
      dropNext('order.receive')
      await dialog().getByRole('button',{name:'Confirmar recebimento'}).click()
      await dialog().getByRole('button',{name:'Reenviar mesma operação'}).waitFor()
      const marker=await page.evaluate(()=>Object.keys(sessionStorage).find(k=>k.startsWith('erp-purchase-v1:')))
      assert.ok(marker,'chave persistida para reconciliação')
      page.once('dialog',d=>d.accept())
      await page.reload({waitUntil:'domcontentloaded'})
      await page.getByText('Operação anterior confirmada pelo servidor; dados atualizados.').waitFor()
      assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),marker),null)
      assert.ok(calls.some(x=>x[0]==='query'&&x[1].p_action==='command.status'))
      await drain();data=await workspace()
      assert.equal(data.orders[0].status,'received')
      assert.equal(data.stock[0].quantity,10)
      assert.equal(data.payables.reduce((s,p)=>s+p.amount,0),102.5)
      assert.equal(data.payables.length,2);assert.equal(data.abc[0].value,102.5)
      assert.equal(calls.filter(x=>x[0]==='command'&&x[1].p_action==='order.receive').length,2)
    })
    await check('Estoque/financeiro refletem o banco; mudança de unidade sem vazamento; mobile e tema escuro',async()=>{
      await tab('Estoque e reposição').click();await page.getByText('Ração QA',{exact:true}).waitFor()
      await tab('Financeiro e ABC').click();await page.getByRole('heading',{name:'Contas a pagar de compras'}).waitFor()
      await page.getByText('Ração QA',{exact:true}).waitFor()
      await page.getByLabel('Empresa e unidade').selectOption(unrelatedUnit)
      await btn('Compras').click();await tab('Cadastros').click();await page.getByText('Nenhum fornecedor registrado.').waitFor()
      assert.equal(await page.getByText('Fornecedor QA',{exact:true}).count(),0)
      await page.getByLabel('Empresa e unidade').selectOption(unit)
      await btn('Compras').click();await tab('Cadastros').click();await page.getByText('Fornecedor QA',{exact:true}).waitFor()
      await page.setViewportSize({width:390,height:844});await page.waitForTimeout(200)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'overflow no mobile')
      await btn('Modo claro').click();await page.getByText('Fornecedor QA',{exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('light')),true)
      await btn('Modo escuro').click();await page.getByText('Fornecedor QA',{exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('dark')),true)
      assert.deepEqual(errors,[])
    })
    await check('Marcador sem confirmação bloqueia nova chave; não confunde ausência com falha',async()=>{
      const fakeMarker='erp-purchase-v1:'+users.owner+':'+unit+':'+('0'.repeat(64))
      await page.evaluate(k=>sessionStorage.setItem(k,'fixture-command-not-yet-visible'),fakeMarker)
      await page.reload({waitUntil:'domcontentloaded'})
      await page.getByText(/Existe uma operação anterior sem confirmação neste navegador/).waitFor()
      assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),fakeMarker),'fixture-command-not-yet-visible')
      await tab('Cadastros').click()
      await btn('Novo fornecedor').click()
      await dialog().getByLabel('Nome do fornecedor').fill('Fornecedor distinto')
      const count=calls.filter(x=>x[0]==='command').length
      await dialog().getByRole('button',{name:'Salvar',exact:true}).click()
      await dialog().getByText(/Existe uma operação anterior sem confirmação/).waitFor()
      assert.equal(calls.filter(x=>x[0]==='command').length,count)
      await page.evaluate(k=>sessionStorage.removeItem(k),fakeMarker) // cleanup fixture only
    })
    await ctx.close()
    await check('Financeiro consulta títulos sem botões de alteração; recepção não acessa Compras',async()=>{
      let s=await browserContext(browser,'finance')
      await s.page.getByRole('tab',{name:'Financeiro e ABC'}).click()
      await s.page.getByRole('heading',{name:'Contas a pagar de compras'}).waitFor()
      assert.equal(await s.page.getByRole('button',{name:'Novo pedido',exact:true}).count(),0)
      assert.equal(s.calls.filter(x=>x[0]==='command').length,0)
      assert.deepEqual(s.errors,[]);await s.ctx.close()
      s=await browserContext(browser,'reception')
      await s.page.getByText(/Área de compras restrita/).waitFor()
      assert.equal(await s.page.getByRole('button',{name:'Compras',exact:true}).count(),0)
      assert.equal(s.calls.filter(x=>x[0]==='query').length,0)
      assert.deepEqual(s.errors,[]);await s.ctx.close()
    })
    console.log(passed+'/6 verificações browser + SQL local aprovadas.')
  } finally {await browser.close();await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1;db.close().catch(()=>{})})
