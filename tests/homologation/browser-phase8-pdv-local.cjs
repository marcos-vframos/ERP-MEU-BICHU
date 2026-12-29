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
  let mismatch=false;let dropAction=null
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
        if(url.pathname.endsWith('/erp_pdv_reconcile_v1')){
          const a=req.postDataJSON()
          return pf((await q('select public.erp_pdv_reconcile_v1($1,$2) r',[a.p_unit_id,a.p_key])).rows[0].r)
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
          const a=req.postDataJSON();calls.push(['finance.query',a]);const result=(await q('select public.erp_finance_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r
          if(mismatch)result.movements[0].method='card'
          return pf(result)
        }
        if(url.pathname.endsWith('/erp_finance_command_v1')){
          const a=req.postDataJSON();calls.push(['finance.command',a]);if(dropAction==='before'){dropAction=null;return pf({code:'PGRST503',message:'Lost before commit'},503)}
          const result=(await q('select public.erp_finance_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
        }
        if(url.pathname.endsWith('/erp_pdv_query_v1')){
          const a=req.postDataJSON();calls.push(['query',a]);return pf((await q('select public.erp_pdv_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_pdv_command_v1')){
          const a=req.postDataJSON();calls.push(['command',a]);const result=(await q('select public.erp_pdv_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
        }
        if(url.pathname.endsWith('/erp_crm_query_v1')){
          const a=req.postDataJSON();calls.push(['query',a]);return pf((await q('select public.erp_crm_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_crm_command_v1')){
          const a=req.postDataJSON();calls.push(['command',a]);const result=(await q('select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
        }
        if(url.pathname.endsWith('/erp_stock_query_v1')){
          const a=req.postDataJSON();calls.push(['query',a]);return pf((await q('select public.erp_stock_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_stock_command_v1')){
          const a=req.postDataJSON();calls.push(['command',a]);const result=(await q('select public.erp_stock_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
        }
        if(url.pathname.startsWith('/functions/v1/')) return pf({ok:true,data:[]})
        return pf([])
      } catch(e){console.error(url.pathname,e.message);return pf({code:e.code||'XX000',message:e.message},400)}
    }
    queue=queue.then(run)
    return queue
  })
  const page=await ctx.newPage();page.setDefaultTimeout(6500)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.goto(appUrl+'/?area=pdv',{waitUntil:'domcontentloaded'})
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture-not-real')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByLabel('Empresa e unidade').waitFor()
  return {ctx,page,calls,errors,drain:()=>queue,mismatch:()=>{mismatch=true},dropNext:action=>{dropAction=action}}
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
 await consume('CUPOM-QA')
 const lotId=(await stock()).lots[0].id
 const expiresOn=new Date(Date.now()+90*86400000).toISOString().slice(0,10)
 await q("select public.erp_stock_command_v1($1,'lot.assign',$2::jsonb,$3)",[unit,JSON.stringify({lotId,quantity:5,lotCode:'QA-PDV',expiresOn,reason:'Conferência física QA'}),randomUUID()])
}
const stock=async()=>(await q("select public.erp_stock_query_v1($1,'workspace','{}') r",[unit])).rows[0].r
const finance=async()=>(await q("select public.erp_finance_query_v1($1,'workspace','{}') r",[unit])).rows[0].r
;(async()=>{
 await setup()
 await seed()
 const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
 let active
 try{
  const {page,calls,dropNext,errors,mismatch}=await browserContext(browser,'owner')

  active=page
  const button=name=>page.getByRole('button',{name,exact:true})
  const field=name=>page.getByRole(['Quantidade','Preço unitário (R$)'].includes(name)?'textbox':'combobox',{name,exact:true})
  await check('Gestão acessa PDV no celular e seleciona lote',async()=>{
   await page.setViewportSize({width:390,height:844})
   await field('Tutor').locator('option').filter({hasText:'Tutor QA'}).waitFor({state:'attached'})
   await field('Tutor').selectOption(uuid(31))
   await field('Produto e lote').selectOption({index:1})
   await field('Quantidade').fill('2')
   await field('Preço unitário (R$)').fill('10')
   await button('Adicionar item').click()
   await button('Revisar venda').click()
   await field('Forma de pagamento').selectOption('pix')
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  })
  await check('Confirmação obrigatória e resposta perdida após gravação',async()=>{
   assert.ok(await button('Registrar venda').isDisabled())
   await page.getByRole('checkbox',{name:/Recebimento confirmado/}).check()
   dropNext('sale.record')
   await button('Registrar venda').click()
   await button('Conciliar tentativa').click()
   await button('Conciliar tentativa').waitFor({state:'detached'})
   const moves=(await finance()).movements
   assert.equal(moves.length,1)
   assert.equal(moves[0].amountCents,1700)
   assert.equal(Number((await stock()).lots.find(x=>x.lotCode==='QA-PDV').quantity),3)
   assert.deepEqual(errors,[])
  })
  await check('Uma venda visível após conciliação e reabertura no desktop',async()=>{
   const recent=page.getByText(/Pix · R.\s*17,00/)
   await recent.waitFor()
   await page.setViewportSize({width:1366,height:768})
   await button('Atualizar').click()
   await recent.waitFor()
   assert.equal(await recent.count(),1)
   assert.equal(calls.filter(([,a])=>a.p_action==='sale.record').length,1)
   assert.deepEqual(errors,[])
  })
  const download=async name=>{
   const [file]=await Promise.all([page.waitForEvent('download'),button(name).click()])
   return readFile(await file.path(),'utf8')
  }
  await check('026 Busca sem acento, filtros e comprovante não fiscal',async()=>{
   await page.getByText('Conferido',{exact:true}).waitFor()
   const search=page.getByLabel('Buscar venda')
   await search.fill('inexistente')
   assert.ok(await button('Exportar CSV').isDisabled())
   await search.fill('racao')
   await page.locator('summary').filter({hasText:'Tutor QA'}).click()
   const receipt=await download('Baixar comprovante')
   for(const fragment of ['NÃO FISCAL','Tutor QA','Ração QA','17,00','3,00']) assert.ok(receipt.includes(fragment))
   await page.getByLabel('Data da venda').fill('2001-01-01')
   assert.ok(await button('Exportar CSV').isDisabled())
   await button('Limpar filtros').click()
  })
  await check('027 CSV sem tutor e alerta de divergência sem relançar',async()=>{
   const csv=await download('Exportar CSV')
   assert.match(csv,/Pix.*20,00.*3,00.*17,00.*Conferido/)
   assert.ok(!csv.includes('Tutor QA'))
   mismatch()
   await button('Atualizar').click()
   await page.getByText('Divergência no caixa',{exact:true}).waitFor()
   assert.equal((await finance()).movements.length,1)
   assert.deepEqual(errors,[])
  })
  await check('Recepção não acessa o PDV por URL',async()=>{
   const peer=await browserContext(browser,'reception')
   active=peer.page
   await active.getByText(/Ponto de venda restrito/).waitFor()
   assert.equal(await active.getByRole('button',{name:'Adicionar item'}).count(),0)
   assert.deepEqual(peer.errors,[])
  })
 }catch(e){if(active)console.log(await active.locator('body').innerText());throw e}finally{await browser.close();await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
