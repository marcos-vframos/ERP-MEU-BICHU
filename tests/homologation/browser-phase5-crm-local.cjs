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
const stamp = '2026-12-27T11:00:00Z'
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
  return (await q('select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r',[unit,action,JSON.stringify(payload),randomUUID()])).rows[0].r
}
async function workspace(){
  return (await q("select public.erp_crm_query_v1($1,'workspace','{}'::jsonb) r",[unit])).rows[0].r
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
  await q("insert into public.erp_tutors(id,company_id,unit_id,name) values($1,$2,$3,'Marina QA')",[uuid(30),company,unit])
  await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,'Nina QA','canino')",[uuid(31),company,unit,uuid(30)])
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
        if(url.pathname.endsWith('/erp_crm_query_v1')){
          const a=req.postDataJSON();calls.push(['query',a]);return pf((await q('select public.erp_crm_query_v1($1,$2,$3::jsonb) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload)])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_crm_expiry_leads_v1')){
          const a=req.postDataJSON();calls.push(['expiry',a]);return pf((await q('select public.erp_crm_expiry_leads_v1($1) r',[a.p_unit_id])).rows[0].r)
        }
        if(url.pathname.endsWith('/erp_crm_command_v1')){
          const a=req.postDataJSON();calls.push(['command',a]);const result=(await q('select public.erp_crm_command_v1($1,$2,$3::jsonb,$4) r',[a.p_unit_id,a.p_action,JSON.stringify(a.p_payload),a.p_idempotency_key])).rows[0].r; if(dropAction===a.p_action){dropAction=null;return pf({code:'PGRST503',message:'Fixture: response lost after commit'},503)} return pf(result)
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
  await page.goto(appUrl+'/?area=crm',{waitUntil:'domcontentloaded'})
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture-not-real')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByLabel('Empresa e unidade').waitFor()
  return {ctx,page,calls,errors,drain:()=>queue,dropNext:action=>{dropAction=action}}
}
// Browser flow: actual RPC SQL, fake authentication/transport only.
;(async()=>{
  await setup()
  const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
  try{
    const {ctx,page,calls,errors,drain,dropNext}=await browserContext(browser,'owner')
    const dialog=()=>page.getByRole('dialog')
    const btn=name=>page.getByRole('button',{name,exact:true})
    const pickTutor=async()=>{await page.getByRole('button',{name:/Marina QA/}).click();await btn('Registrar consumo').waitFor()}
    const buy=async(ref,paid,drop=false)=>{
      await btn('Registrar consumo').click()
      await dialog().getByLabel('Referência única do comprovante externo').fill(ref)
      await dialog().getByLabel('Produto ou serviço 1').fill('Ração QA')
      await dialog().getByLabel('Valor bruto item 1 (R$)').fill('100')
      await dialog().getByRole('button',{name:'Calcular valores no servidor'}).click()
      await dialog().getByText('Prévia confirmada pelo servidor',{exact:true}).waitFor()
      await dialog().getByLabel('Valor efetivamente pago no comprovante (R$)').fill(paid)
      await dialog().getByRole('checkbox').check()
      if(drop) dropNext('purchase.record')
      await dialog().getByRole('button',{name:'Confirmar registro do consumo'}).click()
      if(drop){
        const retry=dialog().getByRole('button',{name:'Reenviar mesma operação'})
        await retry.waitFor();await drain()
        assert.equal((await workspace()).purchases.filter(p=>p.externalRef===ref).length,1)
        assert.equal(await page.getByLabel('Empresa e unidade').isDisabled(),true)
        await retry.click()
      }
      await dialog().waitFor({state:'hidden'});await drain()
      await page.getByText('Ref. '+ref,{exact:true}).waitFor()
    }
    await check('Owner vê tutor e pet existentes; nenhum consumo fictício',async()=>{
      await page.getByRole('heading',{name:'CRM e fidelidade'}).waitFor()
      await page.getByLabel('Buscar tutor ou pet').fill('Nina QA')
      await pickTutor();assert.equal((await workspace()).tutors[0].pets[0].name,'Nina QA')
      assert.equal((await workspace()).purchases.length,0)
      assert.equal(await btn('Gerar voucher').isDisabled(),true)
    })
    await check('Compra real no laboratório gera 3%; replay da resposta perdida preserva uma referência',async()=>{
      await buy('QA-CRM-001','100',true)
      const purchases=(await workspace()).purchases
      assert.equal(purchases.length,1);assert.equal(purchases[0].cashbackEarnedCents,300)
      const writes=calls.filter(x=>x[0]==='command'&&x[1].p_action==='purchase.record');assert.equal(writes.length,2);assert.equal(writes[0][1].p_idempotency_key,writes[1][1].p_idempotency_key)
    })
    await check('Segunda compra exige 3,00 de cashback e gera 2,91 sobre 97,00 efetivamente pago',async()=>{
      await buy('QA-CRM-002','97')
      const w=await workspace(), p=w.purchases.find(x=>x.externalRef==='QA-CRM-002')
      assert.equal(p.cashbackAppliedCents,300);assert.equal(p.paidCents,9700);assert.equal(p.cashbackEarnedCents,291);assert.equal(w.tutors[0].cashbackBalanceCents,291)
    })
    await check('Consentimento, voucher de produto e campanha personalizada persistem',async()=>{
      await btn('Registrar autorização').click()
      await dialog().getByRole('checkbox').check();await dialog().getByRole('button',{name:'Confirmar autorização'}).click();await dialog().waitFor({state:'hidden'});await drain()
      await btn('Gerar voucher').click()
      await dialog().getByRole('checkbox').check();await dialog().getByRole('button',{name:'Confirmar geração'}).click();await dialog().waitFor({state:'hidden'});await drain()
      await btn('Nova campanha').click()
      await dialog().getByRole('checkbox').check();await dialog().getByRole('button',{name:'Criar rascunho'}).click();await dialog().waitFor({state:'hidden'});await drain()
      await page.getByText('Oferta especial para Marina QA',{exact:true}).waitFor()
      const w=await workspace();assert.equal(w.vouchers.length,1);assert.equal(w.vouchers[0].targetItem,'Ração QA');assert.equal(w.campaigns.length,1);assert.match(w.campaigns[0].message,/Nina QA/);assert.equal(w.campaigns[0].status,'draft')
    })
    await check('Recarregar persiste dados, tema e tela mobile sem erro de execução',async()=>{
      await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'CRM e fidelidade'}).waitFor();await pickTutor()
      await page.getByText('Ref. QA-CRM-002',{exact:true}).waitFor()
      if(await page.getByRole('button',{name:'Modo claro'}).isVisible()) await page.getByRole('button',{name:'Modo claro'}).click()
      await page.getByRole('button',{name:'Modo escuro'}).click()
      await page.getByRole('button',{name:'Modo claro'}).waitFor()
      await page.setViewportSize({width:390,height:844});await btn('Registrar consumo').waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true)
      assert.deepEqual(errors,[])
    })
    await check('Campanha de validade usa lote real e histórico consentido; não gera voucher nem envio',async()=>{
      await loginDb('owner')
      const product=(await q('select public.erp_purchase_command_v1($1,$2,$3::jsonb,$4) r',[unit,'product.create',JSON.stringify({name:'Ração QA',sku:'QA-CRM-EXPIRY',unit:'un',minQuantity:1,referenceCost:10}),randomUUID()])).rows[0].r.id
      const expiresOn=(await q("select ((now() at time zone 'America/Sao_Paulo')::date+30)::text d")).rows[0].d
      await q('select public.erp_stock_command_v1($1,$2,$3::jsonb,$4)',[unit,'stock.in',JSON.stringify({productId:product,quantity:1,reason:'QA CRM',lotCode:'QA-LOTE-CRM',expiresOn}),randomUUID()])
      await page.getByRole('tab',{name:/Campanhas/}).click()
      await btn('Consultar estoque e clientes').click()
      await page.getByText(/QA-LOTE-CRM/).waitFor()
      await page.getByText(/Sugestão de texto: Olá, Marina QA!/).waitFor()
      assert.equal((await workspace()).vouchers.length,1)
      assert.ok(calls.some(x=>x[0]==='expiry'))
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true)
      await page.getByRole('tab',{name:/Clientes/}).click();await btn('Registrar consumo').waitFor()
    })
    await check('Exporta flyer PNG verdadeiro e revogação bloqueia novos downloads',async()=>{
      const downloadPromise=page.waitForEvent('download')
      await btn('Baixar flyer PNG').click()
      const download=await downloadPromise
      const bytes=await readFile(await download.path())
      assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10])
      assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1350)
      await btn('Revogar autorização').click();await dialog().getByRole('checkbox').check();await dialog().getByRole('button',{name:'Confirmar revogação'}).click();await dialog().waitFor({state:'hidden'});await drain()
      await btn('Baixar flyer PNG').waitFor();assert.equal(await btn('Baixar flyer PNG').isDisabled(),true)
      assert.equal((await workspace()).vouchers[0].status,'cancelled')
      assert.equal((await workspace()).tutors[0].cashbackBalanceCents,291)
    })
    await ctx.close()
    await check('Recepção sem autorização não carrega CRM da unidade',async()=>{
      const r=await browserContext(browser,'reception');await r.page.waitForTimeout(500)
      assert.equal(await r.page.getByRole('heading',{name:'CRM e fidelidade'}).count(),0)
      assert.equal(r.calls.filter(x=>x[0]==='query'&&x[1].p_action==='workspace').length,0)
      await r.ctx.close()
    })
    console.log(`${passed}/8 cenários de navegador CRM aprovados (Auth/HTTP fixture, SQL real PGlite).`)
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.close())
