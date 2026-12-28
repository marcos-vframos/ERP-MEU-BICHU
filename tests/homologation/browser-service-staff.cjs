// Synthetic Auth/REST/RPC fixtures; no live connection or user data.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const root = process.env.ERP_QA_ROOT || 'http://127.0.0.1:5183'
const origin = 'https://eddsdxfoassauccpzbie.supabase.co'
const id = n => '58000000-0000-4000-8000-'+String(n).padStart(12,'0')
const user={id:id(1),aud:'authenticated',role:'authenticated',email:'qa@fixture.invalid',created_at:'2026-12-27T00:00:00Z',app_metadata:{},user_metadata:{}}
const jwt=[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal2',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'fixture'].join('.')
const companies=[{id:id(2),name:'World QA'}]
const units=[{id:id(3),company_id:id(2),name:'Store QA',timezone_name:'America/Sao_Paulo'}]
const serviceRows=[]
const staffRows=[]
const staffUnits=[]
const staffLinks=[]
const laneRows=[]
const serviceCommands=[]
const staffCommands=[]
let dropResponse=true
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM||'/tmp/erpqa-browser/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try {
  const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Sao_Paulo'})
  page.setDefaultTimeout(15000)
  const errors=[]; page.on('pageerror', e=>errors.push(e.message))
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.origin===new URL(root).origin)return route.continue()
   if(u.origin!==origin)return route.abort()
   let data=[],status=200
   if(req.method()==='OPTIONS')data={}
   else if(u.pathname==='/auth/v1/token')data={access_token:jwt,refresh_token:'fixture',token_type:'bearer',expires_in:3600,user}
   else if(u.pathname==='/auth/v1/user')data=user
   else if(u.pathname.endsWith('/erp_memberships'))data=[{company_id:id(2),unit_id:null,role:'owner'}]
   else if(u.pathname.endsWith('/erp_companies'))data=companies
   else if(u.pathname.endsWith('/erp_units'))data=units
   else if(u.pathname.endsWith('/erp_tutors'))data=[{id:id(4),name:'Tutor QA',phone:'11999990000'}]
   else if(u.pathname.endsWith('/erp_pets'))data=[{id:id(5),tutor_id:id(4),name:'Pet QA',species:'canino'}]
   else if(u.pathname.endsWith('/erp_staff'))data=staffRows
   else if(u.pathname.endsWith('/erp_staff_units'))data=staffUnits
   else if(u.pathname.endsWith('/erp_services'))data=serviceRows
   else if(u.pathname.endsWith('/erp_service_lanes'))data=laneRows
   else if(u.pathname.endsWith('/erp_staff_services'))data=staffLinks
   else if(u.pathname.endsWith('/erp_register_service_v1')){
    const p=req.postDataJSON(); serviceCommands.push(p)
    assert.equal(p.p_company,id(2)); assert.equal(p.p_unit,id(3))
    assert.equal(p.p_type,'consulta'); assert.equal(p.p_price_cents,12550)
    assert.equal(p.p_duration,40); assert.equal(p.p_capacity,4)
    if(!serviceRows.length) {
      serviceRows.push({id:id(6),name:p.p_name,service_type:p.p_type,price_cents:p.p_price_cents,duration_minutes:p.p_duration,max_duration_minutes:600})
      for(let i=0;i<p.p_capacity;i++) laneRows.push({service_id:id(6)})
    }
    if(dropResponse){dropResponse=false; status=503; data={code:'PGRST503',message:'Fixture: resposta perdida após commit'}}
    else data={serviceId:id(6)}
   }
   else if(u.pathname.endsWith('/erp_register_staff_v1')){
    const p=req.postDataJSON(); staffCommands.push(p)
    assert.equal(p.p_company,id(2)); assert.equal(p.p_unit,id(3)); assert.deepEqual(p.p_services,[id(6)])
    staffRows.push({id:id(7),name:p.p_name}); staffUnits.push({staff_id:id(7)}); staffLinks.push({staff_id:id(7),service_id:id(6)})
    data={staffId:id(7)}
   }
   else if(u.pathname.endsWith('/appointments'))data={success:true,message:'OK',data:[]}
   await route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(data)})
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const dialog=()=>page.getByRole('dialog')
  await page.goto(root)
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture')
  await button('Entrar').click()
  await page.getByLabel('Empresa e unidade').waitFor()
  await page.getByText('Perfis autorizados: Proprietário',{exact:true}).waitFor({state:'attached'})
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await button('Equipe').click()
  await page.getByText('Cadastre ao menos um serviço na unidade antes de incluir profissionais na agenda.').waitFor()
  assert.equal(await button('Novo profissional').isDisabled(),true)
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await button('Serviços').click()
  await page.getByText('Nenhum serviço cadastrado nesta unidade.',{exact:true}).waitFor()
  await button('Novo serviço').click()
  await dialog().getByLabel('Tipo de procedimento').selectOption('consulta')
  await dialog().getByLabel('Nome do serviço').fill('Consulta QA')
  await dialog().getByLabel('Preço (R$)').fill('125,50')
  await dialog().getByLabel('Duração padrão (minutos)').fill('40')
  await dialog().getByLabel('Capacidade simultânea').fill('4')
  await dialog().getByRole('button',{name:'Salvar serviço',exact:true}).click()
  await dialog().getByRole('alert').waitFor()
  await dialog().getByRole('button',{name:'Salvar serviço',exact:true}).click()
  await dialog().waitFor({state:'hidden'})
  await page.getByText('Consulta QA',{exact:true}).waitFor()
  assert.equal(serviceCommands.length,2)
  assert.equal(serviceCommands[0].p_command,serviceCommands[1].p_command)
  assert.equal(serviceRows.length,1);assert.equal(laneRows.length,4)
  await page.getByText(/40 min · 4 simultâneo/).waitFor()
  console.log('PASS criação de serviço a partir de catálogo vazio; persistência fixture e retry idempotente após resposta perdida')
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await button('Equipe').click()
  await button('Novo profissional').click()
  await dialog().getByLabel('Nome completo').fill('Profissional QA')
  await dialog().getByRole('checkbox',{name:'Consulta QA'}).check()
  await dialog().getByRole('button',{name:'Salvar profissional',exact:true}).click()
  await dialog().waitFor({state:'hidden'})
  await page.getByText('Profissional QA',{exact:true}).waitFor()
  assert.equal(staffCommands.length,1); assert.equal(staffRows.length,1)
  console.log('PASS cadastro profissional e vínculo com serviço no catálogo recarregado')
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await button('Agenda').click()
  await button('Novo agendamento').click()
  const service=dialog().getByLabel('Serviço',{exact:true})
  const staff=dialog().getByLabel('Profissional',{exact:true})
  assert.equal(await service.inputValue(),id(6))
  assert.equal(await staff.inputValue(),id(7))
  assert.equal(await dialog().getByLabel('Duração (min)').inputValue(),'40')
  assert.equal(await dialog().getByLabel('Duração (min)').getAttribute('max'),'600')
  assert.deepEqual(errors,[])
  console.log('PASS agenda usa serviço/profissional cadastrado e duração de 40 minutos com limite 600; sem erros JS')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
