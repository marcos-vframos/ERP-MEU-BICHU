import assert from 'node:assert/strict';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

const native = process.argv.includes('--native');
let cluster, db, dir;
if (native) {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const listener = createServer();
  await new Promise((resolve, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', resolve); });
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-staff-pg-'));
  cluster = new EmbeddedPostgres({ databaseDir: join(dir,'data'), user: 'postgres', password: randomBytes(24).toString('hex'), port, persistent: false, autoRehydrateSymlinks: true, postgresFlags: ['-c', 'listen_addresses=127.0.0.1','-c','unix_socket_directories='], onLog: m => { if(process.env.ERP_DEBUG_NATIVE) console.error(m); }, onError: e => console.error(e) });
  try {
    await cluster.initialise(); await cluster.start();
    const c = cluster.getPgClient(); await c.connect();
    db = { query: (...args) => c.query(...args), exec: s => c.query(s), close: async () => { await c.end(); await cluster.stop(); await rm(dir,{recursive:true,force:true}); } };
  } catch(e) { try { await cluster.stop(); } catch {} await rm(dir,{recursive:true,force:true}); throw e; }
} else db = new PGlite({ extensions: { btree_gist } });
const id = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const q = (s, p = []) => db.query(s, p);
const login = async (n, aal = 'aal1') => {
  await db.exec('reset role; set role authenticated');
  await q("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub:id(n),session_id:id(n+100),aal})]);
};
const register = async ({company=10,unit=11,name='Profissional fictício',services=[id(301)],command=id(401)}={}) =>
  (await q('select public.erp_register_staff_v1($1,$2,$3,$4,$5) r',[id(company),id(unit),name,services,command])).rows[0].r;
const rejected = async (promise,code) => assert.rejects(promise,{code});
let passed=0;
const check=async(label,fn)=>{await fn(); console.log('PASS '+label); passed++};
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  const migrations=new URL('../../supabase/migrations/',import.meta.url);
  for(const path of (await readdir(migrations)).filter(x=>x.endsWith('.sql')).sort()) await db.exec(await readFile(new URL(path,migrations),'utf8'));
  for(let n=1;n<=9;n++) {
    await q('insert into auth.users values($1)',[id(n)]);
    await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]);
  }
  for(const c of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'QA','clinic')",[id(c)]);
  for(const [c,u,active] of [[10,11,true],[10,12,true],[10,13,false],[20,21,true]]) await q("insert into public.erp_units(id,company_id,name,active) values($1,$2,'QA', $3)",[id(u),id(c),active]);
  for(const [user,c,u,role,active] of [[1,10,null,'owner',true],[2,10,null,'admin',true],[3,10,11,'manager',true],[4,10,11,'reception',true],[5,10,11,'vet',true],[6,10,12,'manager',true],[7,20,null,'owner',true],[8,10,11,'manager',false],[9,10,11,'finance',true]])
    await q('insert into public.erp_memberships(user_id,company_id,unit_id,role,active) values($1,$2,$3,$4,$5)',[id(user),id(c),u===null?null:id(u),role,active]);
  for(const [s,c,u,active,type] of [[301,10,11,true,'banho'],[302,10,11,true,'tosa'],[303,10,12,true,'banho'],[304,20,21,true,'banho'],[305,10,11,false,'consulta']]) {
    await q("insert into public.erp_services(id,company_id,unit_id,service_type,name,duration_minutes,max_duration_minutes,price_cents,active) values($1,$2,$3,$4,'Serviço QA',40,600,10000,$5)",[id(s),id(c),id(u),type,active]);
    await q('insert into public.erp_service_lanes(company_id,unit_id,service_id,lane_no) values($1,$2,$3,1)',[id(c),id(u),id(s)]);
  }
  let staffId;
  await check('owner AAL2 cria staff, unidade e associações canônicas na mesma operação',async()=>{
    await login(1,'aal2');
    const response=await register({name:'  Profissional   Fictício  ',services:[id(302),id(301),id(302)]});
    staffId=response.staffId; assert.ok(staffId);
    assert.deepEqual((await q('select name,user_id from public.erp_staff where id=$1',[staffId])).rows,[{name:'Profissional Fictício',user_id:null}]);
    assert.deepEqual((await q('select unit_id from public.erp_staff_units where staff_id=$1',[staffId])).rows,[{unit_id:id(11)}]);
    assert.deepEqual((await q('select service_id from public.erp_staff_services where staff_id=$1 order by service_id',[staffId])).rows,[{service_id:id(301)},{service_id:id(302)}]);
  });
  await check('Retry exato e payload canônico não duplicam; mudança rejeitada',async()=>{
    assert.deepEqual(await register({name:'Profissional Fictício',services:[id(301),id(302)]}),{staffId});
    await rejected(register({name:'Outro nome',services:[id(301),id(302)]}),'23505');
  });
  await check('Admin/manager AAL2 autorizados; outro ator não reutiliza comando',async()=>{
    await login(2,'aal2'); await rejected(register({name:'Profissional Fictício',services:[id(301),id(302)]}),'23505');
    assert.ok((await register({command:id(402),name:'Admin QA'})).staffId);
    await login(3,'aal2'); assert.ok((await register({command:id(403),name:'Gerente QA'})).staffId);
  });
  await check('Owner/admin/manager sem MFA não podem cadastrar',async()=>{
    for(const n of [1,2,3]) {await login(n,'aal1'); await rejected(register({command:id(404)}),'42501')}
  });
  await check('Recepção, veterinário, financeiro e vínculo inativo não podem cadastrar',async()=>{
    for(const n of [4,5,8,9]) {await login(n,'aal2'); await rejected(register({command:id(405)}),'42501')}
  });
  await check('Isolamento de tenant e gerente vinculado a outra unidade',async()=>{
    await login(6,'aal2'); await rejected(register({command:id(406)}),'42501');
    await login(7,'aal2'); await rejected(register({command:id(406)}),'42501');
    await login(1,'aal2'); await rejected(register({company:20,unit:21,services:[id(304)],command:id(406)}),'42501');
    await rejected(register({company:10,unit:21,command:id(406)}),'42501');
    await rejected(register({unit:13,command:id(406)}),'42501');
  });
  await check('Serviços ausentes, inativos, de outra unidade ou de outro tenant não geram staff parcial',async()=>{
    await login(1,'aal2');
    for(const services of [[id(301),id(303)],[id(304)],[id(305)],[id(999)],[],[null]])
      await rejected(register({services,command:id(407)}),'22023');
    await db.exec('reset role');
    assert.equal((await q('select count(*)::int n from public.erp_staff')).rows[0].n,3);
  });
  await check('Nome inválido; validações não geram comandos nem vínculos órfãos',async()=>{
    await login(1,'aal2');
    for(const name of [null,'   ','A','x'.repeat(121),'Nome\x00Invalido']) {
      if(name?.includes('\x00')) {await assert.rejects(register({name,command:id(408)}));}
      else await rejected(register({name,command:id(408)}),'22023');
    }
  });
  await check('RPC bloqueado para anon, sessão revogada e chamadas forjadas',async()=>{
    await db.exec('reset role; set role anon'); await rejected(register({command:id(409)}),'42501');
    await login(1,'aal2');
    await q("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(1),session_id:id(102),aal:'aal2'})]);
    await rejected(register({command:id(409)}),'42501');
    await db.exec('reset role');
    await q("insert into erp_private.revoked_sessions(session_id,reason) values($1,'QA')",[id(103)]);
    await login(3,'aal2'); await rejected(register({command:id(409)}),'42501');
  });
  await check('Cliente autenticado não pode escrever catálogos, vínculos auth ou ler auditoria privilegiada diretamente',async()=>{
    await login(1,'aal2');
    await rejected(q("insert into public.erp_staff(company_id,name) values($1,'forja')",[id(10)]),'42501');
    await rejected(q("update public.erp_staff set user_id=$1 where id=$2",[id(1),staffId]),'42501');
    await rejected(q("insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,'vet')",[id(1),id(10),id(11)]),'42501');
    await rejected(q('select * from erp_private.staff_registration_commands'),'42501');
  });
  await check('Profissional registrado aparece para recepção e pode reservar pelo contrato real da agenda',async()=>{
    await db.exec('reset role');
    await q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,'Tutor QA','11900000001')",[id(501),id(10),id(11)]);
    await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,'Pet QA','canino')",[id(502),id(10),id(11),id(501)]);
    await login(4);
    assert.equal((await q('select name from public.erp_staff where id=$1',[staffId])).rows[0].name,'Profissional Fictício');
    const res=(await q('select public.erp_agenda_create_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) r',[id(11),id(501),id(502),staffId,'banho','2027-01-05','08:00',40,'Fixture teste cadastro staff','staff-registration-booking'])).rows[0].r;
    assert.equal(res.success,true); assert.equal(res.data.staffId,staffId);
  });
  await check('Auditoria registra um evento por cadastro e nenhuma credencial/login foi criada',async()=>{
    await db.exec('reset role');
    assert.equal((await q('select count(*)::int n from erp_private.staff_registration_commands')).rows[0].n,3);
    assert.equal((await q('select count(*)::int n from public.erp_staff where user_id is not null')).rows[0].n,0);
    assert.equal((await q('select count(*)::int n from auth.users')).rows[0].n,9);
    assert.equal((await q('select count(*)::int n from public.erp_memberships')).rows[0].n,9);
    assert.equal((await q('select count(*)::int n from public.erp_staff_units')).rows[0].n,3);
  });
  if(native) {
    await check('Concorrência nativa: mesmo comando aguardando lock gera somente um cadastro',async()=>{
      const open=async()=>{
        const c=cluster.getPgClient();await c.connect();
        await c.query("set statement_timeout='8s'; set role authenticated");
        await c.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub:id(1),session_id:id(101),aal:'aal2'})]);
        return c;
      };
      const x=await open(),y=await open();
      let pending;
      const call=async(c)=>(await c.query('select public.erp_register_staff_v1($1,$2,$3,$4,$5) r',[id(10),id(11),'Concorrência staff QA',[id(301)],id(450)])).rows[0].r;
      try {
        await x.query('begin');await y.query('begin');
        const first=await call(x);
        pending=call(y).then(value=>({value}),error=>({error}));
        let blocked=false;
        for(let i=0;i<60;i++){
          if(Number((await q('select cardinality(pg_blocking_pids($1)) n',[y.processID])).rows[0].n)>0){blocked=true;break}
          await new Promise(r=>setTimeout(r,30));
        }
        assert.ok(blocked,'Segundo comando precisa aguardar lock');
        await x.query('commit');
        const second=await pending; if(second.error)throw second.error;
        assert.deepEqual(second.value,first);
        await y.query('commit');
      }finally{
        await x.query('rollback').catch(()=>{});
        if(pending)await pending;
        await y.query('rollback').catch(()=>{});
        await x.end();await y.end();
      }
      assert.equal((await q("select count(*)::int n from public.erp_staff where name='Concorrência staff QA'")).rows[0].n,1);
    });
  }
  console.log(passed+'/'+(native?13:12)+' verificações aprovadas ('+(native?'PostgreSQL nativo':'PGlite')+').');
} finally {await db.close()}
