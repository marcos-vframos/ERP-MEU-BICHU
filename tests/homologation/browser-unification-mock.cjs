// Browser QA with synthetic JWTs and intercepted HTTP only. No real users/writes.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const origin = 'https://eddsdxfoassauccpzbie.supabase.co'
const uid = '43000000-0000-4000-8000-000000000003'
const company = '43000000-0000-4000-8000-000000000001'
const unit = '43000000-0000-4000-8000-000000000002'
const factor = '43000000-0000-4000-8000-000000000004'
const stamp = '2026-12-22T00:00:00Z'
const user = { id: uid, aud:'authenticated', role:'authenticated', email:'qa@fixture.invalid', app_metadata:{}, user_metadata:{}, created_at:stamp, factors:[] }
const jwt = aal => [Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aal,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'stub'].join('.')
const session = aal => ({access_token:jwt(aal),refresh_token:'stub-refresh',token_type:'bearer',expires_in:3600,user})
;(async () => {
 const browser = await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM || '/usr/bin/chromium', headless:true,args:['--no-sandbox']})
 try {
  const page = await browser.newPage()
  let aal = 'aal1', enrolled = false, authCalls = 0
  await page.route(origin+'/**',async route => {
   const req=route.request(), path=new URL(req.url()).pathname
   let status=200, body=[]
   if(req.method()==='OPTIONS') body={}
   else if(path==='/auth/v1/token'){authCalls++;body=session(aal)}
   else if(path==='/auth/v1/user') body=user
   else if(path==='/auth/v1/factors'){enrolled=true;user.factors=[{id:factor,status:'unverified',factor_type:'totp'}];body={id:factor,type:'totp',totp:{secret:'FIXTURENOTAREALSECRET',qr_code:'',uri:''}}}
   else if(path.endsWith('/factors/'+factor) && req.method()==='DELETE'){enrolled=false;user.factors=[];body={id:factor}}
   else if(path.endsWith('/challenge')){assert.ok(enrolled);body={id:factor,type:'totp',expires_at:Math.floor(Date.now()/1000)+60}}
   else if(path.endsWith('/verify')){
    if(req.postDataJSON().code!=='123456'){status=400;body={message:'Invalid code',code:'mfa_verification_failed'}}
    else {aal='aal2';user.factors=[{id:factor,status:'verified',factor_type:'totp',friendly_name:'Fixture'}];body=session(aal)}
   }
   else if(path.endsWith('/logout'))body={}
   else if(path.endsWith('erp_memberships'))body=aal==='aal2'?[{company_id:company,unit_id:null,role:'owner'}]:[]
   else if(path.endsWith('erp_companies'))body=aal==='aal2'?[{id:company,name:'Empresa fixture'}]:[]
   else if(path.endsWith('erp_units'))body=aal==='aal2'?[{id:unit,company_id:company,name:'Unidade fixture',timezone_name:'America/Sao_Paulo'}]:[]
   else if(path.startsWith('/functions/v1/'))body={success:true,data:[]}
   await route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(body)})
  })
  const root=process.env.ERP_QA_ROOT||'http://localhost:5173'
  await page.goto(root)
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture-password')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByText(/Nenhuma unidade autorizada nesta sessão/).waitFor()
  console.log('PASS raiz real e proprietário bloqueado na fixture AAL1')
  await page.getByRole('button',{name:'Autenticação em duas etapas',exact:true}).click()
  await page.getByRole('button',{name:'Configurar autenticador'}).click()
  await page.getByText('FIXTURENOTAREALSECRET',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Cancelar configuração pendente'}).click()
  await page.getByRole('button',{name:'Configurar autenticador'}).waitFor()
  assert.equal(await page.getByText('FIXTURENOTAREALSECRET',{exact:true}).count(),0)
  await page.getByRole('button',{name:'Configurar autenticador'}).click()
  await page.getByText('FIXTURENOTAREALSECRET',{exact:true}).waitFor()
  console.log('PASS cancelamento de configuração não verificada e nova tentativa')
  await page.getByLabel('Código de seis dígitos').fill('000000')
  await page.getByRole('button',{name:'Confirmar código'}).click()
  await page.getByText(/Código não confirmado/).waitFor()
  console.log('PASS código incorreto não libera proprietário')
  await page.getByLabel('Código de seis dígitos').fill('123456')
  await page.getByRole('button',{name:'Confirmar código'}).click()
  await page.getByText('Perfis autorizados: Proprietário',{exact:true}).waitFor()
  assert.equal(await page.getByText('FIXTURENOTAREALSECRET',{exact:true}).count(),0)
  console.log('PASS AAL2 fixture recarrega vínculos e remove segredo da tela')
  await page.getByRole('button',{name:'Sair',exact:true}).click()
  await page.getByLabel('E-mail',{exact:true}).waitFor()
  for (const path of ['/demo','/homologacao/agenda?area=agenda']){
   await page.goto(root+path)
   await page.getByLabel('E-mail',{exact:true}).waitFor()
   assert.equal(new URL(page.url()).pathname,'/')
   assert.equal(await page.getByText(/DEMONSTRAÇÃO — dados em memória/).count(),0)
   assert.equal(await page.getByRole('link',{name:/demo/i}).count(),0)
  }
  assert.equal(authCalls,1)
  console.log('PASS logout e redirecionamento das rotas legadas para o login oficial')
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
