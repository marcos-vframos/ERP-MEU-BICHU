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
  await q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,'Tutor QA','11900000000')",[uuid(31),company,unit])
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
        if(url.pathname.endsWith('/erp_finance_reconcile_v1')){
          const a=req.postDataJSON()
          return pf((await q('select public.erp_finance_reconcile_v1($1,$2) r',[a.p_unit_id,a.p_key])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_finance_discounts_v1')){
          const a=req.postDataJSON()
          return pf((await q('select public.erp_finance_discounts_v1($1,$2,$3,$4) r',[a.p_unit_id,a.p_from,a.p_to,a.p_offset])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_finance_cost_v1')){
          const a=req.postDataJSON()
          const result=(await q('select public.erp_finance_cost_v1($1,$2::jsonb,$3) r',[a.p_unit_id,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r
          if(dropAction==='cost.record'){dropAction=null;return pf({code:'PGRST503',message:'Lost after commit'},503)}
          return pf(result)
        }
        if(url.pathname.endsWith('/erp_finance_query_v1')){
          const a=req.postDataJSON();calls.push(['finance.query',a]);return pf((await q('select public.erp_finance_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_finance_command_v1')){
          const a=req.postDataJSON();calls.push(['finance.command',a]);if(dropAction==='before'){dropAction=null;return pf({code:'PGRST503',message:'Lost before commit'},503)}
          const result=(await q('select public.erp_finance_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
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
  await page.goto(appUrl+'/?area=financeiro',{waitUntil:'domcontentloaded'})
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture-not-real')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByLabel('Empresa e unidade').waitFor()
  return {ctx,page,calls,errors,drain:()=>queue,dropNext:action=>{dropAction=action}}
}


async function seed(){
  const supplier=(await cmd('supplier.create',{name:'Fornecedor QA'})).id
  const product=(await cmd('product.create',{name:'Ração QA',sku:'QA-RACAO',unit:'kg',minQuantity:5,referenceCost:5})).id
  await cmd('product.create',{name:'Coleira QA',sku:'QA-COLEIRA',unit:'un',minQuantity:2,referenceCost:12})
  const order=(await cmd('order.create',{supplierId:supplier,items:[{productId:product,quantity:5,unitCost:5}]})).id
  await cmd('order.approve',{orderId:order})
  const item=(await workspace()).orders.find(x=>x.id===order).items[0].id
  await cmd('order.receive',{orderId:order,items:[{itemId:item,quantity:5}]})
 const crm=async(action,payload)=>(await q('select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r',[unit,action,JSON.stringify(payload),randomUUID()])).rows[0].r
 const consume=async(reference,voucherId)=>{
  const payload={tutorId:uuid(31),items:[{name:'Alimento QA',amountCents:10000}],...(voucherId?{voucherId}:{})}
  const terms=(await q("select public.erp_crm_query_v1($1,'purchase.preview',$2::jsonb) r",[unit,JSON.stringify(payload)])).rows[0].r
  return (await crm('purchase.record',{...payload,externalRef:reference,paidCents:terms.paidCents,previewToken:terms.previewToken})).id
 }
 const purchaseId=await consume('CUPOM-QA')
 await crm('consent.set',{tutorId:uuid(31),granted:true})
 const voucher=await crm('voucher.create',{tutorId:uuid(31)})
 await consume('REF-'+'A'.repeat(116),voucher.id)
 await q('select public.erp_finance_cost_v1($1,$2::jsonb,$3)',[unit,JSON.stringify({purchaseId,expectedRevision:0,directCents:5000,otherCents:500,reason:'Custo QA'}),randomUUID()])
}
const finance=async()=>(await q("select public.erp_finance_query_v1($1,'workspace','{}') r",[unit])).rows[0].r
;(async()=>{
 await setup()
 await seed()
 const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
 let active
 try{
  const {page,calls,dropNext,errors}=await browserContext(browser,'owner')
  active=page
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
  const tab=name=>page.getByRole('tab',{name,exact:true})
  const dialog=page.getByRole('dialog')
  const field=name=>dialog.getByLabel(name,{exact:true})
  const row=hasText=>page.getByRole('listitem').filter({hasText})
  const manual=row('QA-MANUAL')
  const billing=row('Fornecedor QA')
  const hide=()=>dialog.waitFor({state:'hidden'})
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await check('Compras de R$ 25,00 chegam ao financeiro sem baixa',async()=>{
   await billing.waitFor()
   assert.equal((await finance()).totals.payableCents,2500)
   assert.equal((await finance()).totals.netCents,0)
   await fit()
  })
  await check('Conta a receber valida centavos e busca sem acentos',async()=>{
   await button('Nova conta').click()
   await dialog.getByRole('combobox',{name:'Tipo de conta'}).selectOption('receivable')
   await field('Descrição').fill('Serviço veterinário')
   await field('Fornecedor ou cliente').fill('João QA')
   await field('Referência da conta').fill('QA-MANUAL')
   await field('Valor (R$)').fill('100,251')
   await button('Salvar conta',dialog).click()
   await dialog.getByRole('alert').waitFor()
   assert.equal((await finance()).titles.length,1)
   await field('Valor (R$)').fill('100,25')
   await button('Salvar conta',dialog).click()
   await hide()
   await manual.waitFor()
   await page.getByLabel('Buscar conta').fill('joao')
   await manual.waitFor()
   assert.equal(await billing.count(),0)
   await page.getByLabel('Buscar conta').fill('')
  })
  await check('Baixa parcial sem duplicação após perda de resposta',async()=>{
   await button('Registrar baixa',manual).click()
   await field('Valor da baixa (R$)').fill('40,25')
   await field('Referência da baixa').fill('QA-PIX')
   dropNext('title.settle')
   await button('Confirmar baixa',dialog).click()
   await button('Reenviar mesma operação',dialog).click()
   await hide()
   await manual.getByText('Parcial').waitFor()
   const writes=calls.filter(([t,a])=>t==='finance.command'&&a.p_action==='title.settle')
   assert.equal(writes.length,2)
   assert.equal(writes[0][1].p_idempotency_key,writes[1][1].p_idempotency_key)
   const after=await finance()
   assert.equal(after.totals.receivableCents,6000)
   assert.equal(after.totals.netCents,4025)
  })
  await check('Estorno confirmado por chave, sem segundo estorno',async()=>{
   await tab('Fluxo de caixa').click()
   await button('Estornar',row('QA-PIX')).click()
   await field('Justificativa').fill('Valor incorreto')
   dropNext('settlement.reverse')
   await button('Confirmar estorno',dialog).click()
   await button('Conferir registro',dialog).click()
   await hide()
   await page.getByText(/Motivo do estorno.*Valor incorreto/).waitFor()
   assert.equal((await finance()).totals.netCents,0)
   await fit()
  })
  await check('Resolução sem baixa se a requisição não chegar ao servidor',async()=>{
   await tab('Contas').click()
   await button('Registrar baixa',billing).click()
   await field('Referência da baixa').fill('TESTE-PERDA')
   dropNext('before')
   await button('Confirmar baixa',dialog).click()
   await button('Resolver pendência',dialog).click()
   await hide()
   await page.getByText(/Operação encerrada sem lançamento/).waitFor()
   assert.equal((await finance()).totals.payableCents,2500)
  })
  await check('Quitação e cancelamento manual no celular',async()=>{
   await page.setViewportSize({width:390,height:844})
   await button('Registrar baixa',billing).click()
   await field('Referência da baixa').fill('PG-TESTE')
   await button('Confirmar baixa',dialog).click()
   await hide()
   await billing.getByText('Quitada').waitFor()
   await button('Cancelar conta',manual).click()
   await field('Justificativa').fill('Acordo encerrado')
   await button('Confirmar cancelamento',dialog).click()
   await hide()
   await manual.getByText('Cancelada',{exact:true}).waitFor()
   await fit()
   const after=await finance()
   assert.equal(after.totals.netCents,-2500)
   assert.equal(after.totals.receivableCents,0)
  })
  await check('Descontos e margem sobre valor pago. Reenvio da revisão em 390px',async()=>{
   await tab('Descontos e margem').click()
   await page.getByText(/Margem do período pendente/).waitFor()
   await fit()
   await button('Informar custos').click()
   await field('Custo dos produtos e serviços (R$)').fill('50,00')
   await field('Tributos, taxas e outros custos (R$)').fill('5')
   await field('Referência ou motivo da revisão').fill('Custos atualizados')
   assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   dropNext('cost.record')
   await button('Salvar custos',dialog).click()
   await button('Reenviar mesma revisão',dialog).click()
   await hide()
   await page.getByText(/Resultado após custos informados/).waitFor()
   assert.match(await page.getByText(/Resultado após custos informados/).innerText(),/84,00/)
   await fit()
   assert.equal((await finance()).totals.netCents,-2500)
   assert.deepEqual(errors,[])
  })
  await check('Indicadores da semana e retorno ao período anterior',async()=>{
   await page.goto(appUrl+'/?area=bi',{waitUntil:'domcontentloaded'})
   await page.getByText('Caixa diário',{exact:true}).waitFor()
   await page.getByText(/84,00/).first().waitFor()
   await fit()
   await button('Sete dias anteriores').click()
   await page.getByText('Sem vendas').first().waitFor()
   await button('Sete dias seguintes').click()
   await page.getByText(/84,00/).first().waitFor()
  })
  console.log('Financeiro Chromium '+passed+'/'+passed)
 }catch(e){if(active)console.error((await active.locator('body').innerText()).slice(-1800));throw e}
 finally{await browser.close();await db.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
