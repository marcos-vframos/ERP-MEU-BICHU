import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-register-pg-'));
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
const register = async ({company=10,unit=11,tutor=null,name='Tutor Fictício',phone='(19) 99999-0000',pet='Pet Fictício',species='canino',command=1}={}) => (await q('select public.erp_register_tutor_pet_v1($1,$2,$3,$4,$5,$6,$7,$8) r',[id(company),id(unit),tutor,tutor?null:name,tutor?null:phone,pet,species,id(command)])).rows[0].r;
let passed=0;
const check = async (label, fn) => { await fn(); console.log('PASS '+label); passed++; };
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  for (const file of ['20261221131332_erp_foundation.sql','20261221131340_erp_authorization.sql','20261221131346_erp_agenda_kernel.sql','20261221131354_erp_agenda_api_v1.sql','20261222134001_erp_agenda_registration.sql','20261222135254_ciclo_018_agenda_edits.sql','20261222182835_ciclo_019_registry.sql']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
  }
  for (let n=1;n<=6;n++) { await q('insert into auth.users values($1)',[id(n)]);await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]); }
  for (const c of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa fictícia','clinic')",[id(c)]);
  for (const [u,c] of [[11,10],[12,10],[21,20]]) await q("insert into public.erp_units(id,company_id,name) values($1,$2,'Unidade fictícia')",[id(u),id(c)]);
  for (const [n,c,u,role] of [[1,10,11,'reception'],[2,10,11,'vet'],[3,10,null,'owner'],[4,20,21,'reception'],[5,10,11,'reception'],[6,10,12,'reception']]) await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  await login(1);
  let result;
  await check('Recepção registra tutor + pet e lê catálogo autorizado',async()=>{
    result=await register(); assert.ok(result.tutorId);assert.ok(result.petId);
    const rows=(await q('select t.name,t.phone,p.name pet from public.erp_tutors t join public.erp_pets p on p.tutor_id=t.id where p.id=$1',[result.petId])).rows;
    assert.deepEqual(rows,[{name:'Tutor Fictício',phone:'19999990000',pet:'Pet Fictício'}]);
  });
  await check('Retentativa idempotente e rejeição de conteúdo divergente',async()=>{assert.deepEqual(await register(),result);await assert.rejects(register({pet:'Outro'}),{code:'23505'});});
  await check('Outro usuário autorizado não reaproveita comando alheio',async()=>{await login(5);await assert.rejects(register(),{code:'23505'});await login(1);});
  await check('Bloqueia tutor duplicado com nome normalizado e prefixo +55',async()=>{await assert.rejects(register({command:2,name:'  tutor  fictício ',phone:'+55 19 99999-0000'}),{code:'23505'});assert.equal((await q('select count(*)::int n from public.erp_tutors')).rows[0].n,1);});
  await check('Mesmo telefone de outro tutor (contato familiar) é permitido',async()=>{const r=await register({command:3,name:'Outro Tutor'});assert.notEqual(r.tutorId,result.tutorId);});
  await check('Novo pet do tutor e bloqueio de duplicidade de pet',async()=>{const r=await register({command:4,tutor:result.tutorId,pet:'Segundo pet',species:'felino'});assert.equal(r.tutorId,result.tutorId);assert.notEqual(r.petId,result.petId);await assert.rejects(register({command:5,tutor:result.tutorId,pet:'segundo  pet',species:'felino'}),{code:'23505'});});
  await check('Dados inválidos não criam tutor órfão',async()=>{const count=(await q('select count(*)::int n from public.erp_tutors')).rows[0].n;await assert.rejects(register({command:6,name:'Novo tutor',species:'invalido'}),{code:'22023'});await assert.rejects(register({command:7,name:'Novo tutor',phone:'abc1234567890'}),{code:'22023'});assert.equal((await q('select count(*)::int n from public.erp_tutors')).rows[0].n,count);});
  await check('Cliente autenticado não pode escrever diretamente nem ler auditoria',async()=>{await assert.rejects(q("insert into public.erp_tutors(company_id,unit_id,name) values($1,$2,'Proibido')",[id(10),id(11)]),{code:'42501'});await assert.rejects(q('select * from erp_private.agenda_registration_commands'),{code:'42501'});});
  await check('Isolamento por unidade e empresa, inclusive referência ao tutor estrangeiro',async()=>{await assert.rejects(register({command:8,unit:12}),{code:'42501'});await login(4);assert.equal((await q('select count(*)::int n from public.erp_tutors')).rows[0].n,0);await assert.rejects(register({command:8,company:20,unit:21,tutor:result.tutorId}),{code:'42501'});await login(6);await assert.rejects(register({command:8,unit:12,tutor:result.tutorId}),{code:'42501'});});
  await check('Veterinário e proprietário sem MFA não registram',async()=>{await login(2);await assert.rejects(register({command:9}),{code:'42501'});await login(3);await assert.rejects(register({command:9}),{code:'42501'});await login(3,'aal2');await register({command:9,name:'Tutor autorizado'});});
  await check('Sessão revogada e anônimo não registram',async()=>{await db.exec('reset role');await q('delete from auth.sessions where id=$1',[id(105)]);await login(5);await assert.rejects(register({command:10}),{code:'42501'});await db.exec('reset role; set role anon');await assert.rejects(register({command:10}),{code:'42501'});});
  await check('Auditoria contém somente operações de sucesso e não duplica retries',async()=>{await db.exec('reset role');const rows=(await q('select actor_id,created_tutor,count(*)::int n from erp_private.agenda_registration_commands group by actor_id,created_tutor order by actor_id,created_tutor')).rows;assert.deepEqual(rows,[{actor_id:id(1),created_tutor:false,n:1},{actor_id:id(1),created_tutor:true,n:2},{actor_id:id(3),created_tutor:true,n:1}]);});
  await check('Tutor e pet cadastrados podem reservar imediatamente pela API real',async()=>{
    await db.exec('reset role');
    await q("insert into public.erp_staff(id,company_id,name) values($1,$2,'Equipe fictícia')",[id(201),id(10)]);
    await q('insert into public.erp_staff_units(company_id,unit_id,staff_id) values($1,$2,$3)',[id(10),id(11),id(201)]);
    await q("insert into public.erp_services(id,company_id,unit_id,service_type,name,duration_minutes,max_duration_minutes,price_cents) values($1,$2,$3,'banho','Banho',40,600,10000)",[id(301),id(10),id(11)]);
    await q('insert into public.erp_service_lanes(company_id,unit_id,service_id,lane_no) values($1,$2,$3,1)',[id(10),id(11),id(301)]);
    await q('insert into public.erp_staff_services values($1,$2,$3,$4)',[id(10),id(11),id(301),id(201)]);
    await login(1);
    const created=(await q('select public.erp_agenda_create_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) r',[id(11),result.tutorId,result.petId,id(201),'banho','2027-01-05','08:00',40,'Cadastro rápido fixture','c018-registered-booking'])).rows[0].r;
    assert.equal(created.success,true); assert.equal(created.data.tutorId,result.tutorId); assert.equal(created.data.petId,result.petId); assert.equal(created.data.durationMinutes,40);
    await db.exec('reset role');
  });
  if (native) {
    const open = async () => {
      const c = cluster.getPgClient(); await c.connect();
      await c.query("set statement_timeout='8s'; set role authenticated");
      await c.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub:id(1),session_id:id(101),aal:'aal1'})]);
      return c;
    };
    const on = async (c, name, command) => (await c.query('select public.erp_register_tutor_pet_v1($1,$2,$3,$4,$5,$6,$7,$8) r',[id(10),id(11),null,name,'(19) 98888-9999','Pet concorrente','canino',id(command)])).rows[0].r;
    const race = async (name, firstCommand, secondCommand, sameCommand) => {
      const x=await open(), y=await open(); let pending;
      try {
        await x.query('begin'); await y.query('begin');
        const first=await on(x,name,firstCommand);
        pending=on(y,name,secondCommand).then(value=>({value}),error=>({error}));
        let observed=false;
        for(let i=0;i<60;i++) {
          const blockers=await q('select cardinality(pg_blocking_pids($1)) n',[y.processID]);
          if(Number(blockers.rows[0].n)>0){observed=true;break;}
          await new Promise(resolve=>setTimeout(resolve,30));
        }
        assert.ok(observed,'Segundo cadastro deveria aguardar o lock da unidade');
        await x.query('commit'); const second=await pending;
        if(sameCommand) { if(second.error) throw second.error; assert.deepEqual(second.value,first); await y.query('commit'); }
        else { assert.equal(second.error?.code,'23505'); await y.query('rollback'); }
      } finally {
        await x.query('rollback').catch(()=>{});
        if(pending) await pending;
        await y.query('rollback').catch(()=>{});
        await x.end(); await y.end();
      }
      assert.equal((await q('select count(*)::int n from public.erp_tutors where name=$1',[name])).rows[0].n,1);
    };
    await check('Concorrência nativa com a mesma chave retorna IDs idênticos',async()=>race('Tutor concorrente A',20,20,true));
    await check('Concorrência nativa com comandos diferentes evita tutor duplicado',async()=>race('Tutor concorrente B',21,22,false));
  }
  const save=async({entity='tutor',target=null,tutor=null,name='Cadastro separado QA',phone='19988887777',species='canino',details={},revision=null,command=30,company=10,unit=11}={})=>(await q('select public.erp_registry_save_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) r',[id(company),id(unit),entity,target,tutor,name,entity==='tutor'?phone:null,entity==='pet'?species:null,JSON.stringify(details),revision,id(command)])).rows[0].r;
  const list=async(company=10,unit=11)=>(await q('select public.erp_registry_list_v1($1,$2) r',[id(company),id(unit)])).rows[0].r;
  await login(1);
  let t,p;
  await check('019: tutor independente e dados opcionais persistidos',async()=>{t=await save({details:{email:'qa@example.test'}});assert.equal(t.revision,0);const r=await list();assert.equal(r.tutors.find(x=>x.id===t.id).details.email,'qa@example.test');assert.equal(r.pets.filter(x=>x.tutorId===t.id).length,0);assert.deepEqual(await save({details:{email:'qa@example.test'}}),t)});
  await check('019: novo animal vinculado e consulta pela agenda',async()=>{p=await save({entity:'pet',tutor:t.id,name:'Animal QA',species:'felino',details:{breed:'SRD',sex:'femea',birthDate:'2024-01-01'},command:31});assert.equal((await list()).pets.find(x=>x.id===p.id).details.breed,'SRD');assert.equal((await q('select tutor_id from public.erp_pets where id=$1',[p.id])).rows[0].tutor_id,t.id);});
  await check('019: edição otimista, replay e revisão antiga rejeitada',async()=>{const input={target:t.id,name:'Cadastro atualizado QA',revision:0,command:32,details:{email:'novo@example.test'}};const r=await save(input);assert.equal(r.revision,1);assert.deepEqual(await save(input),r);await assert.rejects(save({...input,command:33}),{code:'40001'});assert.equal((await list()).tutors.find(x=>x.id===t.id).name,input.name);});
  await check('019: edição animal e proibição de reatribuição',async()=>{const input={entity:'pet',target:p.id,tutor:t.id,name:'Animal atualizado QA',species:'felino',revision:0,command:34};assert.equal((await save(input)).revision,1);await assert.rejects(save({...input,tutor:result.tutorId,revision:1,command:35}),{code:'42501'});});
  await check('019: duplicidade cruzada com cadastro rápido e validação',async()=>{await assert.rejects(save({command:36,name:'Tutor Fictício',phone:'19999990000'}),{code:'23505'});await assert.rejects(save({command:37,details:{admin:'yes'}}),{code:'22023'});await assert.rejects(save({command:38,entity:'pet',tutor:t.id,name:'Data errada',details:{birthDate:'2099-01-01'}}),{code:'22023'});await assert.rejects(register({command:39,name:'Cadastro atualizado QA',phone:'19988887777'}),{code:'23505'});});
  await check('019: isolamento unidade, empresa, papel e MFA',async()=>{await assert.rejects(list(10,12),{code:'42501'});await login(4);assert.equal((await list(20,21)).tutors.length,0);await assert.rejects(save({company:20,unit:21,entity:'pet',tutor:t.id,command:40}),{code:'42501'});await login(2);await assert.rejects(list(),{code:'42501'});await login(3);await assert.rejects(list(),{code:'42501'});await login(3,'aal2');assert.ok((await list()).tutors.length>0);});
  await check('019: anônimo, sessão revogada e detalhes privados',async()=>{await login(5);await assert.rejects(list(),{code:'42501'});await login(1);await assert.rejects(q('select * from erp_private.registry_tutor_details'),{code:'42501'});await db.exec('reset role; set role anon');await assert.rejects(list(),{code:'42501'});await db.exec('reset role');assert.equal((await q('select count(*)::int n from erp_private.registry_commands')).rows[0].n,4);});
  console.log(`${passed}/${native?22:20} verificações dos cadastros aprovadas.`);
} finally { await db.close(); }
