// Browser QA against a real, isolated SQL migration and intercepted transport.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {createRequire}=require('node:module')
const path=require('node:path')
const {readFile,readdir}=require('node:fs/promises')
const dbRequire=createRequire(path.join(__dirname,'../backend-db/package.json'))
const {PGlite}=dbRequire('@electric-sql/pglite')
const {btree_gist}=dbRequire('@electric-sql/pglite/contrib/btree_gist')
const db=new PGlite({extensions:{btree_gist}})
const q=(s,p=[])=>db.query(s,p)
const root=process.env.ERP_QA_ROOT||'http://127.0.0.1:5181'
const origin=process.env.ERP_QA_SUPABASE_ORIGIN||'https://eddsdxfoassauccpzbie.supabase.co'
const id=n=>'45000000-0000-4000-8000-'+String(n).padStart(12,'0')
const uid=id(1), sid=id(2), co=id(3), unit=id(4), service=id(5)
const user={id:uid,aud:'authenticated',role:'authenticated',email:'staff-qa@fixture.invalid',created_at:'2026-12-27T00:00:00Z',app_metadata:{},user_metadata:{}}
const claims={sub:uid,session_id:sid,role:'authenticated',aal:'aal2',exp:Math.floor(Date.now()/1000)+3600}
const jwt=[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify(claims)).toString('base64url'),'fixture'].join('.')
;(async()=>{
 let browser
 try{
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`)
  const dir=path.resolve(__dirname,'../../supabase/migrations')
  for(const file of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort())await db.exec(await readFile(path.join(dir,file),'utf8'))
  await q('insert into auth.users values($1)',[uid])
  await q('insert into auth.sessions(id,user_id) values($1,$2)',[sid,uid])
  await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','clinic')",[co])
  await q("insert into public.erp_units(id,company_id,name) values($1,$2,'Unidade QA')",[unit,co])
  await q("insert into public.erp_memberships(user_id,company_id,role,unit_id) values($1,$2,'owner',null)",[uid,co])
  await q("insert into public.erp_services(id,company_id,unit_id,service_type,name,duration_minutes,max_duration_minutes,price_cents) values($1,$2,$3,'banho','Banho QA',40,600,10000)",[service,co,unit])
  await q("insert into public.erp_service_lanes(company_id,unit_id,service_id,lane_no) values($1,$2,$3,1)",[co,unit,service])
  await db.exec('set role authenticated')
  await q("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(claims)])
  browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Sao_Paulo'})
  const errors=[];page.on('pageerror',err=>errors.push(err.message));page.setDefaultTimeout(15000)
  let queue=Promise.resolve(), loseResponse=true;const commands=[]
  await page.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.origin===new URL(root).origin)return route.continue()
   if(u.origin!==origin)return route.abort()
   queue=queue.then(async()=>{
    const send=(body,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(body)})
    try{
      if(req.method()==='OPTIONS')return send({})
      if(u.pathname==='/auth/v1/token')return send({access_token:jwt,refresh_token:'fixture',token_type:'bearer',expires_in:3600,user})
      if(u.pathname==='/auth/v1/user')return send(user)
      if(u.pathname.endsWith('/erp_register_staff_v1')){
        const a=req.postDataJSON();commands.push(a.p_command)
        const result=(await q('select public.erp_register_staff_v1($1,$2,$3,$4,$5) r',[a.p_company,a.p_unit,a.p_name,a.p_services,a.p_command])).rows[0].r
        if(loseResponse){loseResponse=false;return send({code:'PGRST503',message:'fixture: committed but response lost'},503)}
        return send(result)
      }
      const table=u.pathname.split('/').at(-1)
      if(['erp_memberships','erp_companies','erp_units','erp_tutors','erp_pets','erp_staff','erp_staff_units','erp_services','erp_staff_services'].includes(table))return send((await q('select * from public.'+table)).rows)
      if(u.pathname.startsWith('/functions/'))return send({success:true,data:[]})
      return send([])
    }catch(e){return send({code:e.code||'XX000',message:e.message},400)}
   });return queue
  })
  await page.goto(root)
  await page.getByLabel('E-mail',{exact:true}).fill(user.email)
  await page.getByLabel('Senha',{exact:true}).fill('fixture')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await page.getByRole('button',{name:'Abrir menu de navegação',exact:true}).click()
  await page.getByRole('button',{name:'Equipe',exact:true}).click()
  await page.getByRole('button',{name:'Novo profissional',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByLabel('Nome completo').fill('João QA')
  const save=dialog.getByRole('button',{name:'Salvar profissional',exact:true})
  assert.equal(await save.isDisabled(),true)
  await dialog.getByLabel('Banho QA').click()
  await save.click()
  const retry=dialog.getByRole('button',{name:'Reenviar mesma operação',exact:true})
  await retry.waitFor()
  assert.equal(await dialog.getByLabel('Nome completo').isDisabled(),true)
  assert.equal(await page.getByLabel('Empresa e unidade').isDisabled(),true)
  assert.equal((await q('select count(*)::int n from public.erp_staff')).rows[0].n,1)
  await retry.click()
  await dialog.waitFor({state:'hidden'})
  assert.equal(commands.length,2);assert.equal(commands[0],commands[1])
  assert.equal((await q('select count(*)::int n from public.erp_staff')).rows[0].n,1)
  assert.equal(await page.getByLabel('Empresa e unidade').isDisabled(),false)
  await page.getByText('João QA',{exact:true}).waitFor()
  await page.getByLabel('Buscar profissional').fill('joao')
  await page.getByText('João QA',{exact:true}).waitFor()
  await page.getByLabel('Buscar profissional').fill('inexistente')
  await page.getByText('Nenhum profissional encontrado.',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS cadastro real SQL via navegador fixture (mobile): serviço obrigatório, timeout após commit e retry idempotente, busca sem acentos')
 }finally{if(browser)await browser.close();await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
