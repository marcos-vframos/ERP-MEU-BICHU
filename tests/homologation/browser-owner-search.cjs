// UI regression with synthetic JWT/catalog and intercepted HTTP, no real writes.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const root=process.env.ERP_QA_ROOT||'http://127.0.0.1:5181'
const origin='https://eddsdxfoassauccpzbie.supabase.co'
const id=n=>'45000000-0000-4000-8000-'+String(n).padStart(12,'0')
const user={id:id(1),aud:'authenticated',role:'authenticated',email:'qa@fixture.invalid',created_at:'2026-12-27T00:00:00Z',app_metadata:{},user_metadata:{}}
const companies=[{id:id(2),name:'Clínica QA'},{id:id(3),name:'World QA'}]
const units=[{id:id(4),company_id:id(2),name:'A Recepção',timezone_name:'America/Sao_Paulo'},{id:id(5),company_id:id(3),name:'B Store',timezone_name:'America/Sao_Paulo'}]
const tutors=[{id:id(6),name:'José Oliveira',phone:'11999990000'},{id:id(7),name:'Maria Santos',phone:'11999990001'}]
const pets=[{id:id(8),tutor_id:id(6),name:'Trovão',species:'dog'},{id:id(9),tutor_id:id(7),name:'Luna',species:'dog'}]
const staff=[{id:id(10),name:'Ana Paula'}]
const services=[{id:id(11),service_type:'consulta',name:'Consulta',duration_minutes:60,max_duration_minutes:600,price_cents:10000}]
const jwt=[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aal:'aal2',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'fixture'].join('.')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Sao_Paulo'})
  const errors=[];page.on('pageerror',err=>errors.push(err.message));page.setDefaultTimeout(15000)
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.origin===new URL(root).origin)return route.continue()
   if(u.origin!==origin)return route.abort()
   let data=[]
   if(req.method()==='OPTIONS')data={}
   else if(u.pathname==='/auth/v1/token')data={access_token:jwt,refresh_token:'fixture',token_type:'bearer',expires_in:3600,user}
   else if(u.pathname==='/auth/v1/user')data=user
   else if(u.pathname.endsWith('/erp_memberships'))data=[{company_id:id(2),unit_id:id(4),role:'reception'},{company_id:id(3),unit_id:null,role:'owner'}]
   else if(u.pathname.endsWith('/erp_companies'))data=companies
   else if(u.pathname.endsWith('/erp_units'))data=units
   else if(u.pathname.endsWith('/erp_tutors'))data=tutors
   else if(u.pathname.endsWith('/erp_pets'))data=pets
   else if(u.pathname.endsWith('/erp_staff'))data=staff
   else if(u.pathname.endsWith('/erp_staff_units'))data=[{staff_id:id(10)}]
   else if(u.pathname.endsWith('/erp_services'))data=services
   else if(u.pathname.endsWith('/erp_staff_services'))data=[{staff_id:id(10),service_id:id(11)}]
   else if(u.pathname.endsWith('/appointments')){
    const date=u.searchParams.get('date'),companyId=u.searchParams.get('companyId'),unitId=u.searchParams.get('unitId')
    const sunday=new Date(date+'T12:00:00').getDay()===0
    data={success:true,message:'OK',data:sunday?tutors.map((t,i)=>({id:id(15+i),companyId,unitId,tutorId:t.id,tutorName:t.name,tutorPhone:t.phone,petId:pets[i].id,petName:pets[i].name,service:'consulta',serviceLabel:'Consulta',staffId:staff[0].id,staffName:staff[0].name,date,timeSlot:i?'10:00':'08:00',durationMinutes:60,status:'confirmed',notes:'',price:100})):[]}
   }
   await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(data)})
  })
  await page.goto(root)
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByText('Perfis autorizados: Proprietário',{exact:true}).waitFor()
  assert.equal(await page.getByLabel('Empresa e unidade').inputValue(),id(5))
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await page.getByRole('button',{name:'Equipe',exact:true}).waitFor()
  await page.getByRole('button',{name:'Serviços',exact:true}).waitFor()
  console.log('PASS proprietário selecionado primeiro e menu gerencial disponível')
  await page.getByRole('button',{name:'Agenda',exact:true}).click()
  const cards=page.locator('[data-agenda-appointment]')
  await cards.first().waitFor()
  assert.equal(await cards.count(),2)
  const search=page.getByLabel('Buscar agendamentos por nome')
  await search.fill('jose')
  const results=page.getByRole('region',{name:'Resultados da busca na agenda'})
  await results.getByRole('button',{name:/Trovão/}).waitFor()
  assert.equal(await results.getByRole('button').count(),1)
  assert.equal(await cards.count(),2,'buscar não oculta bloco ocupado')
  await search.fill('trovao');await results.getByRole('button',{name:/Trovão/}).waitFor()
  await search.fill('ana paula');assert.equal(await results.getByRole('button').count(),2)
  await search.fill('inexistente');assert.equal(await results.getByRole('button').count(),0)
  assert.equal(await cards.count(),2)
  await search.fill('')
  console.log('PASS pesquisa semanal por tutor/pet/profissional sem acento; horários ocupados preservados')
  await page.getByRole('button',{name:'Novo agendamento',exact:true}).click()
  await page.getByLabel('Buscar tutor ou animal',{exact:true}).fill('trovao')
  const tutor=page.getByLabel('Tutor',{exact:true})
  assert.equal(await tutor.locator('option').count(),2)
  assert.equal(await tutor.inputValue(),'')
  await tutor.selectOption(id(6))
  assert.equal(await page.getByLabel('Pet',{exact:true}).inputValue(),id(8))
  await page.getByLabel('Buscar tutor ou animal',{exact:true}).fill('maria')
  assert.equal(await tutor.inputValue(),'')
  await tutor.selectOption(id(7))
  assert.equal(await page.getByLabel('Pet',{exact:true}).inputValue(),id(9))
  await page.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click()
  console.log('PASS busca no agendamento e vínculo correto tutor/pet sem seleção antiga')
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await page.getByRole('navigation',{name:'Navegação principal'}).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('navigation',{name:'Navegação principal'}).waitFor({state:'hidden'})
  await page.getByLabel('Empresa e unidade').selectOption(id(4))
  await page.getByText('Perfis autorizados: Recepção',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await page.getByRole('button',{name:'Agenda',exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Equipe',exact:true}).count(),0)
  assert.equal(await page.getByRole('button',{name:'Serviços',exact:true}).count(),0)
  assert.equal(await page.getByRole('button',{name:'Compras',exact:true}).count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS menu recolhível e isolamento do perfil recepção')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
