import assert from 'node:assert/strict'
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:net'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'

// Banco efêmero; somente simulação de sessão/JWT. Não acessa Supabase remoto.
const native = process.argv.includes('--native')
let cluster, db, dir
if (native) {
  const { default: EmbeddedPostgres } = await import('embedded-postgres')
  const server = createServer()
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  const port = server.address().port
  await new Promise((resolve) => server.close(resolve))
  dir = await mkdtemp(join(tmpdir(), 'erp-service-catalog-'))
  cluster = new EmbeddedPostgres({
    databaseDir: join(dir, 'data'), user: 'postgres', password: randomBytes(24).toString('hex'), port,
    persistent: false, autoRehydrateSymlinks: true, postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'unix_socket_directories='],
    onLog: () => {}, onError: console.error,
  })
  try {
    await cluster.initialise(); await cluster.start()
    const client = cluster.getPgClient(); await client.connect()
    db = { query: (...args) => client.query(...args), exec: s => client.query(s), close: async () => {
      await client.end(); await cluster.stop(); await rm(dir, {recursive:true, force:true})
    } }
  } catch(e) { try { await cluster.stop() } catch {}; await rm(dir,{recursive:true,force:true}); throw e }
} else db = new PGlite({ extensions: { btree_gist } })
const id = n => `58000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const q = (sql, params = []) => db.query(sql,params)
let passed = 0
const check = async(label, fn) => { await fn(); console.log('PASS '+label); passed++ }
const login = async (n, aal='aal2') => {
  await db.exec('reset role; set role authenticated')
  await q("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub:id(n),session_id:id(n+100),aal,role:'authenticated'})])
}
const create = async ({company=10, unit=11, type='consulta', name='Consulta Geral', price=12500,duration=40,capacity=3,key=randomUUID()}={}) =>
 (await q('select public.erp_register_service_v1($1,$2,$3,$4,$5,$6,$7,$8) r',[id(company),id(unit),type,name,price,duration,capacity,key])).rows[0].r
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`)
  const migrationDir = new URL('../../supabase/migrations/',import.meta.url)
  for (const m of (await readdir(migrationDir)).filter(n=>n.endsWith('.sql')).sort())
    await db.exec(await readFile(new URL(m,migrationDir),'utf8'))
  for (const n of [1,2,3,4,5,6,7]) {
    await q('insert into auth.users values($1)',[id(n)])
    await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)])
  }
  for(const co of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa QA','clinic')",[id(co)])
  for(const [u,co,active] of [[11,10,true],[12,10,true],[13,10,false],[21,20,true]]) await q("insert into public.erp_units(id,company_id,name,active) values($1,$2,'Unidade QA',$3)",[id(u),id(co),active])
  for(const [u,co,unit,role,active] of [[1,10,null,'owner',true],[2,10,null,'admin',true],[3,10,11,'manager',true],[4,10,11,'reception',true],[5,20,null,'owner',true],[6,10,11,'manager',false],[7,10,null,'owner',true]])
    await q('insert into public.erp_memberships(user_id,company_id,unit_id,role,active) values($1,$2,$3,$4,$5)',[id(u),id(co),unit===null?null:id(unit),role,active])
  await q("insert into erp_private.revoked_sessions(session_id,reason) values($1,'Teste')",[id(107)])
  await check('Recepção, anônimo, revogados, inativos, AAL1 sem acesso; isolamento empresa/unidade',async()=>{
    for(const n of [4,5,6,7]) { await login(n); await assert.rejects(create(),{code:'42501'}) }
    for(const n of [1,2,3]) { await login(n,'aal1'); await assert.rejects(create(),{code:'42501'}) }
    await login(3); await assert.rejects(create({unit:12}),{code:'42501'})
    await login(1); await assert.rejects(create({unit:13}),{code:'42501'})
    await assert.rejects(create({company:20,unit:21}),{code:'42501'})
    await db.exec('reset role;set role anon'); await assert.rejects(create(),{code:'42501'})
  })
  await check('Escrita direta e leitura da auditoria bloqueadas',async()=>{
    await login(1)
    await assert.rejects(q("insert into public.erp_services(company_id,unit_id,service_type,name,duration_minutes,max_duration_minutes,price_cents) values($1,$2,'consulta','Forja',60,600,0)",[id(10),id(11)]),{code:'42501'})
    await assert.rejects(q('select * from erp_private.service_registration_commands'),{code:'42501'})
  })
  await check('Rejeita campos inválidos e não deixa resíduo',async()=>{
    await login(1)
    for(const fields of [{name:'x'},{name:'a\nb'},{type:'inventado'},{price:-1},{duration:0},{duration:601},{capacity:0},{capacity:201},{key:null}])
      await assert.rejects(create(fields),{code:'22023'})
    assert.equal((await q('select count(*)::int n from public.erp_services')).rows[0].n,0)
  })
  let service
  await check('Proprietário cria serviço e capacidade na unidade, preço em centavos e máximo 600',async()=>{
    await login(1)
    const key=randomUUID()
    service=(await create({key,name:' Consulta   Geral '})).serviceId
    assert.ok(service)
    const row=(await q('select name,duration_minutes,max_duration_minutes,price_cents from public.erp_services where id=$1',[service])).rows[0]
    assert.deepEqual(row,{name:'Consulta Geral',duration_minutes:40,max_duration_minutes:600,price_cents:native?'12500':12500})
    assert.equal((await q('select count(*)::int n from public.erp_service_lanes where service_id=$1',[service])).rows[0].n,3)
    assert.equal((await create({key,name:'Consulta Geral'})).serviceId,service)
    await assert.rejects(create({key,name:'Outro nome'}),{code:'23505'})
    await assert.rejects(create(),{code:'23505'})
  })
  await check('Auditoria idempotente com ator e sem duplicação de vagas; admin/gerente autorizados',async()=>{
    await db.exec('reset role')
    const row=(await q('select actor_id,count(*)::int n,min(octet_length(payload_hash)) bytes from erp_private.service_registration_commands group by actor_id')).rows[0]
    assert.deepEqual(row,{actor_id:id(1),n:1,bytes:32})
    await login(2); assert.ok((await create({type:'banho',name:'Banho',price:0,capacity:1})).serviceId)
    await login(3); assert.ok((await create({type:'tosa',name:'Tosa',duration:600})).serviceId)
    await login(4); assert.equal((await q('select count(*)::int n from public.erp_services')).rows[0].n,3)
    await login(5); assert.equal((await q('select count(*)::int n from public.erp_services')).rows[0].n,0)
  })
  await check('Serviço novo, profissionais vinculados e três agendamentos simultâneos reais por profissionais distintos',async()=>{
    await db.exec('reset role')
    // Cadastros sintéticos de tutor e pet; profissionais criados pelo novo RPC.
    for(let n=1;n<=4;n++){
      await q('insert into public.erp_tutors(id,company_id,unit_id,name) values($1,$2,$3,$4)',[id(200+n),id(10),id(11),'Tutor '+n])
      await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,$5,'canino')",[id(300+n),id(10),id(11),id(200+n),'Pet '+n])
    }
    await login(1)
    const staff=[]
    for(let n=1;n<=4;n++){
      const result=await q('select public.erp_register_staff_v1($1,$2,$3,$4::uuid[],$5) r',[id(10),id(11),'Profissional '+n,[service],randomUUID()])
      staff.push(result.rows[0].r.staffId)
    }
    const reserve=async n=> (await q("select public.erp_agenda_create_v1($1,$2,$3,$4,'consulta','2026-12-28','08:00',40,'', $5) r",[id(11),id(200+n),id(300+n),staff[n-1],randomUUID()])).rows[0].r
    for(let n=1;n<=3;n++) assert.equal((await reserve(n)).success,true)
    await assert.rejects(reserve(4),{code:'23P01'})
    assert.equal((await q('select count(*)::int n from public.erp_appointments')).rows[0].n,3)
  })
  console.log(`${passed}/6 verificações aprovadas (${native?'PostgreSQL nativo':'PGlite'}).`)
} finally { await db.close() }
