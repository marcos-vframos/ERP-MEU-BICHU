// MOCK UI only: intercepts all Supabase routes in browser; no real credentials or remote writes.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const origin='https://eddsdxfoassauccpzbie.supabase.co'
const company='43000000-0000-4000-8000-000000000001',unit='43000000-0000-4000-8000-000000000002',user='43000000-0000-4000-8000-000000000003',pet='43000000-0000-4000-8000-000000000004',tutor='43000000-0000-4000-8000-000000000005'
const p={id:pet,name:'Animal Controle Fictício',tutorId:tutor,tutorName:'Tutor Controle Fictício',species:'canino'}
const data={patient:p,notes:[],stays:[]}
const stamp='2026-12-21T02:15:00.000Z'
const calls=[]
const authToken=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:user,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.stub'
const stubUser={id:user,aud:'authenticated',role:'authenticated',email:'qa-mock@fixture.invalid',app_metadata:{},user_metadata:{},created_at:stamp}
async function setup(browser,role){
 const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'America/Sao_Paulo'})
 await context.route(origin+'/**',async route=>{
 const req=route.request(),u=new URL(req.url()),path=u.pathname
 let json,code=200
 const pf=(x)=>route.fulfill({status:code,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(x)})
 if(req.method()==='OPTIONS')return pf({})
 if(path==='/auth/v1/token')json={access_token:authToken,refresh_token:'stub-refresh',token_type:'bearer',expires_in:3600,user:stubUser}
 else if(path==='/auth/v1/user')json=stubUser
 else if(path.endsWith('erp_memberships'))json=[{company_id:company,unit_id:unit,role}]
 else if(path.endsWith('erp_companies'))json=[{id:company,name:'Clínica Controle Fictício'}]
 else if(path.endsWith('erp_units'))json=[{id:unit,company_id:company,name:'Unidade Controle',timezone_name:'America/Sao_Paulo'}]
 else if(path.endsWith('erp_clinical_search_v1')){
   const body=req.postDataJSON();calls.push(['search',body]);json=[p].filter(x=>(x.name+x.tutorName).toLowerCase().includes(body.p_query.toLowerCase()))
 }
 else if(path.endsWith('erp_clinical_history_v1')){calls.push(['history',req.postDataJSON()]);json=data}
 else if(path.endsWith('erp_clinical_append_v1')){
   const body=req.postDataJSON();calls.push([body.p_kind,body]);
   const id=randomUUID(),v=body.p_payload
   if(body.p_kind==='admission')data.stays.push({id,reason:v.reason,therapeuticPlan:v.therapeuticPlan,admittedAt:v.admittedAt,dischargedAt:null,status:'internado',admittedBy:user,dischargedBy:null,timezone:'America/Sao_Paulo',evolutions:[],medications:[]})
   else if(body.p_kind==='evolution')data.stays[0].evolutions.push({id,shiftDate:v.shiftDate,shift:v.shift,observation:v.observation,appetite:v.appetite,hydration:v.hydration,recordedAt:stamp,actorId:user})
   else if(body.p_kind==='medication')data.stays[0].medications.push({id,medication:v.medication,dose:v.dose,route:v.route,administeredAt:v.administeredAt,notes:v.notes,shiftDate:'2026-12-20',shift:'noite',actorId:user})
   else if(body.p_kind==='note')data.notes.push({id,category:v.category,title:v.title,body:v.body,occurredAt:v.occurredAt,actorId:user})
   else if(body.p_kind==='discharge')data.stays[0].dischargedAt=v.dischargedAt
   json={id,kind:body.p_kind}
 }
 else if(path.startsWith('/functions/v1/'))json={ok:true,data:[]}
 else json=[]
 return pf(json)
 })
 const page=await context.newPage();page.setDefaultTimeout(10000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto((process.env.ERP_QA_DEMO_URL||'http://127.0.0.1:5178')+'/homologacao/agenda?area=clinica',{waitUntil:'domcontentloaded'})
 await page.getByLabel('E-mail',{exact:true}).fill('qa-mock@fixture.invalid').catch(async e=>{console.log('LOGINDEBUG',await page.locator('body').innerText(),errors);throw e})
 await page.getByLabel('Senha',{exact:true}).fill('invalid-fixture-secret')
 await page.getByRole('button',{name:'Entrar',exact:true}).click()
 await page.getByLabel('Empresa e unidade').waitFor()
 return {context,page,errors}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM||'/tmp/chromium',headless:true,args:['--no-sandbox']})
 try{
  let {context,page,errors}=await setup(browser,'vet')
  await page.getByRole('heading',{name:'Prontuário e internação'}).waitFor()
  await page.getByLabel('Buscar por animal ou tutor').fill('Tutor Controle')
  await page.getByRole('button',{name:/Animal Controle Fictício/}).click()
  await page.getByRole('heading',{name:'Animal Controle Fictício'}).waitFor()
  await page.getByRole('button',{name:'Novo registro'}).click()
  await page.getByLabel('Título',{exact:true}).fill('Fato clínico fictício')
  await page.getByLabel('Registro clínico',{exact:true}).fill('Observação fictícia de teste')
  await page.getByRole('button',{name:'Confirmar registro'}).click()
  await page.getByText('Fato clínico fictício',{exact:true}).waitFor()
  console.log('PASS [MOCK UI] vet busca pelo tutor, seleciona pet e registra histórico')
  await page.getByRole('button',{name:'Internar',exact:true}).click()
  await page.getByLabel('Motivo da internação').fill('Admissão fictícia para teste')
  await page.getByLabel('Plano terapêutico registrado').fill('Plano fictício sem fármacos')
  await page.getByLabel(/Data e horário/).fill('2026-12-20T10:00')
  await page.getByRole('button',{name:'Confirmar registro'}).click()
  await page.getByRole('button',{name:'Registrar administração'}).click().catch(async e=>{console.log("DEBUG",JSON.stringify(calls),await page.locator("body").innerText(),errors);throw e})
  assert.equal(await page.getByLabel('Medicamento administrado',{exact:true}).inputValue(),'')
  await page.getByLabel('Medicamento administrado',{exact:true}).fill('Produto Controle Fictício')
  await page.getByLabel('Dose administrada, com unidade').fill('2 unidades fictícias')
  await page.getByLabel('Via de administração').fill('Via fictícia')
  await page.getByLabel(/Data e horário efetivos/).fill('2026-12-20T23:15')
  await page.getByRole('button',{name:'Confirmar registro'}).click()
  assert.equal(calls.filter(x=>x[0]==='medication').length,0,'medication sent before explicit confirmation')
  await page.getByRole('checkbox',{name:/Confirmo que a administração/}).check()
  await page.getByRole('button',{name:'Confirmar registro'}).click()
  await page.getByText('Produto Controle Fictício · 2 unidades fictícias').waitFor()
  await page.getByText('20/12/2026 · Noite').waitFor()
  await page.getByText('Observação do turno ainda não registrada.').waitFor()
  console.log('PASS [MOCK UI] administração não prefill, confirmação obrigatória, dose visível no turno antes de evolução')
  await page.getByRole('button',{name:'Nova evolução'}).click()
  await page.getByLabel('Data do turno').fill('2026-12-20')
  await page.getByLabel('Turno',{exact:true}).selectOption('noite')
  await page.getByLabel('Observações do turno').fill('Evolução de teste ficcional')
  await page.getByLabel('Apetite observado').selectOption('sim')
  await page.getByLabel('Hidratação observada').selectOption('nao')
  await page.getByRole('button',{name:'Confirmar registro'}).click()
  await page.getByText('Evolução de teste ficcional').waitFor()
  await page.getByText('Produto Controle Fictício · 2 unidades fictícias').waitFor()
  assert.ok(calls.filter(x=>x[0]==='evolution').every(x=>x[1].p_payload.appetite===true&&x[1].p_payload.hydration===false))
  await page.getByRole('button',{name:'Recarregar histórico'}).click()
  await page.getByText('Evolução de teste ficcional').waitFor()
  await page.setViewportSize({width:390,height:800})
  await page.waitForTimeout(150)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,'overflow mobile')
  assert.deepEqual(errors,[])
  console.log('PASS [MOCK UI] evolução vinculada ao mesmo turno e medicações, recarga de histórico, mobile sem overflow')
  await context.close()
  ;({context,page,errors}=await setup(browser,'vet_assistant'))
  await page.getByRole('button',{name:/Animal Controle Fictício/}).click()
  await page.getByRole('heading',{name:'Animal Controle Fictício'}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Internar',exact:true}).count(),0)
  assert.equal(await page.getByRole('button',{name:'Novo registro'}).count(),0)
  assert.equal(await page.getByRole('button',{name:'Alta',exact:true}).count(),0)
  await page.getByRole('button',{name:'Registrar administração'}).waitFor()
  await page.getByRole('button',{name:'Nova evolução'}).waitFor()
  assert.deepEqual(errors,[])
  await context.close()
  console.log('PASS [MOCK UI] auxiliar só registra evolução/administração; sem prescrever, internar, alta')
  let before=calls.filter(x=>['search','history'].includes(x[0])).length
  ;({context,page,errors}=await setup(browser,'reception'))
  await page.getByText(/Área clínica restrita/).waitFor()
  assert.equal(await page.getByRole('button',{name:'Prontuário e internação'}).count(),0)
  await page.waitForTimeout(500)
  assert.equal(calls.filter(x=>['search','history'].includes(x[0])).length,before)
  await context.close()
  console.log('PASS [MOCK UI] recepção sem área clínica nem chamada de RPC clínica')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
