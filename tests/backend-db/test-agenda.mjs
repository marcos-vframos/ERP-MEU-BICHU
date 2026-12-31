import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';

const native=process.argv.includes('--native');
let cluster,db,dir;
if(native){
 const {default:EmbeddedPostgres}=await import('embedded-postgres');
 const listener=createServer();await new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(0,'127.0.0.1',resolve);});const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));
 dir=await mkdtemp(join(tmpdir(),'meu-bichu-pg-'));
 cluster=new EmbeddedPostgres({databaseDir:join(dir,'data'),user:'postgres',password:randomBytes(24).toString('hex'),port,persistent:false,autoRehydrateSymlinks:true,postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories='],onLog:(m)=>{if(process.env.ERP_DEBUG_NATIVE)console.error(m)},onError:(e)=>console.error(e)});
 try{await cluster.initialise();await cluster.start();const c=cluster.getPgClient();await c.connect();db={query:(...args)=>c.query(...args),exec:(s)=>c.query(s),close:async()=>{await c.end();await cluster.stop();await rm(dir,{recursive:true,force:true});}};}
 catch(e){try{await cluster.stop();}catch{}await rm(dir,{recursive:true,force:true});throw e;}
}else db=new PGlite({extensions:{btree_gist}});
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const q=(s,p=[])=>db.query(s,p);
const at=(h,m=0)=>`2027-01-05T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00-03:00`;
const login=async (n,aal='aal1',session=n+100)=>{await db.exec('reset role; set role authenticated');await q("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(n),session_id:id(session),aal})]);};
const bookings=async()=> (await q('select id::text from public.erp_appointments order by id')).rows.map(r=>r.id);
const reserve=async ({company=10,unit=11,tutor=301,pet=401,staff=201,service=501,resource=null,start=at(8),duration=120,command,notes=''}={})=>
 (await q('select * from public.erp_reserve_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[id(company),id(unit),id(tutor),id(pet),id(staff),id(service),resource===null?null:id(resource),start,duration,id(command),notes])).rows[0];
const move=async (appointment,start,command,company=10,unit=11)=> (await q('select * from public.erp_reschedule_v1($1,$2,$3,$4,$5)',[id(company),id(unit),appointment,start,id(command)])).rows[0];
let passed=0;const check=async(label,fn)=>{await fn();console.log('PASS '+label);passed++;};
try{
 console.log((await q('select version()')).rows[0].version);
 await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
 for(const f of ['../../supabase/migrations/20261221131332_erp_foundation.sql','../../supabase/migrations/20261221131340_erp_authorization.sql','../../supabase/migrations/20261221131346_erp_agenda_kernel.sql'])await db.exec(await readFile(new URL(f,import.meta.url),'utf8'));
 for(let n=1;n<=10;n++){await q('insert into auth.users values($1)',[id(n)]);await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]);}
 for(const [c,name] of [[10,'Empresa A'],[20,'Empresa B']])await q("insert into public.erp_companies(id,name,kind) values($1,$2,'clinic')",[id(c),name]);
 for(const [u,c] of [[11,10],[12,10],[21,20]])await q("insert into public.erp_units(id,company_id,name) values($1,$2,$3)",[id(u),id(c),'Unidade '+u]);
 for(const [u,c,unit,role] of [[1,10,null,'owner'],[2,10,null,'admin'],[3,10,11,'manager'],[4,10,11,'reception'],[5,10,11,'vet'],[6,10,11,'finance'],[7,20,21,'reception'],[8,10,11,'vet'],[9,10,11,'reception']])await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(u),id(c),unit===null?null:id(unit),role]);
 for(const [c,u,t,p] of [[10,11,301,401],[10,12,302,402],[20,21,303,403]]){await q('insert into public.erp_tutors(id,company_id,unit_id,name) values($1,$2,$3,$4)',[id(t),id(c),id(u),'Tutor '+t]);await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,$5,'canino')",[id(p),id(c),id(u),id(t),'Pet '+p]);}
 for(const [staff,c,user,units] of [[201,10,5,[11,12]],[202,10,8,[11]],[203,10,null,[11]],[211,20,null,[21]]]){await q('insert into public.erp_staff(id,company_id,user_id,name) values($1,$2,$3,$4)',[id(staff),id(c),user===null?null:id(user),'Profissional '+staff]);for(const u of units)await q('insert into public.erp_staff_units(company_id,unit_id,staff_id) values($1,$2,$3)',[id(c),id(u),id(staff)]);}
 for(const [s,c,u,capacity,need,staff] of [[501,10,11,2,false,[201,202,203]],[502,10,11,2,true,[201,203]],[503,10,12,1,false,[201]],[504,20,21,1,false,[211]]]){await q("insert into public.erp_services(id,company_id,unit_id,service_type,name,duration_minutes,max_duration_minutes,price_cents,requires_resource) values($1,$2,$3,$4,'Consulta',60,240,15000,$5)",[id(s),id(c),id(u),s===502?'cirurgia':'consulta',need]);for(let lane=1;lane<=capacity;lane++)await q('insert into public.erp_service_lanes(company_id,unit_id,service_id,lane_no) values($1,$2,$3,$4)',[id(c),id(u),id(s),lane]);for(const st of staff)await q('insert into public.erp_staff_services values($1,$2,$3,$4)',[id(c),id(u),id(s),id(st)]);}
 for(const r of [601,602]){await q("insert into public.erp_resources(id,company_id,unit_id,name) values($1,$2,$3,'Sala')",[id(r),id(10),id(11)]);for(const s of [501,502])await q('insert into public.erp_service_resources values($1,$2,$3,$4)',[id(10),id(11),id(s),id(r)]);}
 await check('MFA obrigatório para proprietário/admin/gerente/financeiro',async()=>{for(const n of [1,2,3,6]){await login(n);assert.equal((await q('select count(*)::int n from public.erp_companies')).rows[0].n,0);await login(n,'aal2');assert.equal((await q('select count(*)::int n from public.erp_companies')).rows[0].n,1);}});
 await check('token com sessão de outro usuário é negado',async()=>{await login(4,'aal1',105);assert.equal((await q('select count(*)::int n from public.erp_companies')).rows[0].n,0);});
 await check('sessão não existente falha fechada',async()=>{await login(4,'aal1',999);assert.equal((await q('select count(*)::int n from public.erp_units')).rows[0].n,0);});
 await check('sessão revogada deixa de acessar com o mesmo token',async()=>{await login(9);assert.equal((await q('select count(*)::int n from public.erp_units')).rows[0].n,1);await db.exec('reset role; set role service_role');await q("insert into erp_private.revoked_sessions(session_id,reason) values($1,'teste fictício')",[id(109)]);await login(9);assert.equal((await q('select count(*)::int n from public.erp_units')).rows[0].n,0);await assert.rejects(reserve({command:900}),{code:'42501'});});
 await check('sessão expirada negada',async()=>{await db.exec('reset role');await q("update auth.sessions set not_after=now()-interval '1 hour' where id=$1",[id(110)]);await login(10);assert.equal((await q('select erp_private.session_is_active() ok')).rows[0].ok,false);});
 await check('financeiro, veterinário e usuário sem vínculo não reservam por padrão',async()=>{for(const n of [5,6,10]){await login(n,'aal2');await assert.rejects(reserve({command:901}),{code:'42501'});}});
 await check('anônimo não executa RPC',async()=>{await db.exec('reset role; set role anon');await assert.rejects(reserve({command:902}),{code:'42501'});});
 await check('recepção não reserva em outra unidade ou empresa',async()=>{await login(4);await assert.rejects(reserve({unit:12,tutor:302,pet:402,service:503,command:903}),{code:'42501'});await assert.rejects(reserve({company:20,unit:21,tutor:303,pet:403,staff:211,service:504,command:904}),{code:'42501'});});
 await login(4);let a,b,c;
 await check('reserva 08h + 120 minutos = 10h, preço do catálogo',async()=>{a=await reserve({resource:601,command:1001});assert.equal(a.duration_minutes,120);assert.equal(new Date(a.end_at).toISOString(),'2027-01-05T13:00:00.000Z');assert.equal(Number(a.price_cents),15000);});
 await check('repetição idempotente retorna mesma reserva e não duplica',async()=>{const retry=await reserve({resource:601,command:1001});assert.equal(retry.id,a.id);assert.equal((await bookings()).length,1);await assert.rejects(reserve({resource:601,duration:60,command:1001}),{code:'23505'});});
 await check('mesmo profissional não ocupa intervalo sobreposto',async()=>{await assert.rejects(reserve({start:at(9),command:1002}),{code:'23P01'});});
 await check('segundo profissional ocupa segunda vaga do serviço',async()=>{b=await reserve({staff:202,start:at(9),duration:60,resource:602,command:1003});assert.notEqual(b.lane_no,a.lane_no);});
 await check('terceiro profissional não ultrapassa capacidade de duas vagas',async()=>{await assert.rejects(reserve({staff:203,start:at(9),duration:30,command:1004}),{code:'23P01'});});
 await check('recurso compartilhado não pode duplicar nem em serviço diferente',async()=>{await assert.rejects(reserve({staff:203,service:502,resource:601,start:at(9),duration:30,command:1005}),{code:'23P01'});});
 await check('recurso obrigatório não pode ser omitido',async()=>{await assert.rejects(reserve({staff:203,service:502,start:at(11),command:1006}),{code:'22023'});});
 await check('intervalos adjacentes são aceitos',async()=>{c=await reserve({start:at(10),duration:60,command:1007});assert.equal(c.staff_id,id(201));});
 await check('vínculo de pet de outra unidade é rejeitado pelo servidor',async()=>{await assert.rejects(reserve({pet:402,start:at(13),command:1008}),{code:'22023'});});
 await check('duração inválida é rejeitada',async()=>{await assert.rejects(reserve({duration:0,command:1009}),{code:'22023'});});
 await check('limite de duração configurado pelo serviço',async()=>{await assert.rejects(reserve({duration:241,command:1020}),{code:'22023'});});
 await check('profissional não habilitado para o serviço é rejeitado',async()=>{await assert.rejects(reserve({staff:202,service:502,resource:602,start:at(15),command:1021}),{code:'22023'});});
 await check('mesmo profissional não pode atender em duas unidades',async()=>{await login(1,'aal2');await assert.rejects(reserve({unit:12,tutor:302,pet:402,service:503,start:at(8,30),duration:30,command:1010}),{code:'23P01'});});
 await check('reagendamento conflituoso é atômico e preserva registro anterior',async()=>{await login(4);await assert.rejects(move(a.id,at(10),1011),{code:'23P01'});const rows=(await q('select start_at from public.erp_appointments where id=$1',[a.id])).rows;assert.equal(new Date(rows[0].start_at).toISOString(),'2027-01-05T11:00:00.000Z');});
 await check('reagendamento válido mantém duração/preço e auditabilidade',async()=>{const r=await move(a.id,at(12),1012);assert.equal(r.status,'rescheduled');assert.equal(r.duration_minutes,120);assert.equal(Number(r.price_cents),15000);const rr=await move(a.id,at(12),1012);assert.equal(rr.id,a.id);await db.exec('reset role');assert.equal((await q("select count(*)::int n from erp_private.appointment_commands where action='reschedule'")).rows[0].n,1);});
 await check('profissional lê apenas seus agendamentos, não os de colega',async()=>{await login(5);const rows=(await q('select staff_id from public.erp_appointments')).rows;assert.ok(rows.length>=2);assert.ok(rows.every(r=>r.staff_id===id(201)));});
 await check('empresa B não consegue ler agenda A',async()=>{await login(7);assert.deepEqual(await bookings(),[]);});
 await check('escrita direta no agendamento é negada',async()=>{await login(4);await assert.rejects(q("update public.erp_appointments set price_cents=0"),{code:'42501'});await assert.rejects(q('delete from public.erp_appointments'),{code:'42501'});});
 await check('auditoria de comando não visível para navegador',async()=>{await assert.rejects(q('select * from erp_private.appointment_commands'),{code:'42501'});});
 await check('todas as tabelas ERP usam RLS',async()=>{await db.exec('reset role');const rows=(await q("select relname,relrowsecurity from pg_class where relname like 'erp_%' and relkind='r' and relnamespace='public'::regnamespace")).rows;assert.equal(rows.length,13);assert.ok(rows.every(x=>x.relrowsecurity));});
 if(native){
   const pause=ms=>new Promise(r=>setTimeout(r,ms));
   const open=async()=>{const c=cluster.getPgClient();await c.connect();await c.query("set statement_timeout='8s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(1),session_id:id(101),aal:'aal2'})]);return c;};
   const on=async(c,{unit=11,tutor=301,pet=401,staff=201,service=501,resource=null,start,command})=>(await c.query('select * from public.erp_reserve_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[id(10),id(unit),id(tutor),id(pet),id(staff),id(service),resource===null?null:id(resource),start,60,id(command),''])).rows[0];
   const waitBlocked=async pid=>{for(let i=0;i<60;i++){const r=await q('select cardinality(pg_blocking_pids($1)) n',[pid]);if(Number(r.rows[0].n)>0)return;await pause(30);}throw new Error('A transação concorrente não foi observada aguardando lock');};
   const race=async(first,second,{expectConflict=true}={})=>{const x=await open(),y=await open();let result;try{await x.query('begin');await y.query('begin');const a=await first(x);result=second(y).then(value=>({value}),error=>({error}));await waitBlocked(y.processID);await x.query('commit');const b=await result;if(expectConflict){assert.equal(b.error?.code,'23P01');await y.query('rollback');}else{if(b.error)throw b.error;assert.equal(b.value.id,a.id);await y.query('commit');}return a;}finally{try{await x.query('rollback');}catch{}try{if(result)await result;await y.query('rollback');}catch{}await x.end();await y.end();}};
   await check('concorrência nativa em duas unidades: mesmo profissional, uma reserva',async()=>{const start='2027-01-06T08:00:00-03:00';await race(c=>on(c,{start,command:2001}),c=>on(c,{unit:12,tutor:302,pet:402,service:503,start,command:2002}));const r=await q('select count(*)::int n from public.erp_appointments where staff_id=$1 and start_at=$2',[id(201),start]);assert.equal(r.rows[0].n,1);});
   await check('concorrência nativa de capacidade: somente a segunda vaga é ocupada',async()=>{const start='2027-01-06T10:00:00-03:00';const p=await open();try{await on(p,{start,command:2003});}finally{await p.end();}await race(c=>on(c,{staff:202,start,command:2004}),c=>on(c,{staff:203,start,command:2005}));const r=await q('select count(*)::int n from public.erp_appointments where service_id=$1 and start_at=$2',[id(501),start]);assert.equal(r.rows[0].n,2);});
   await check('concorrência nativa com mesmo comando: resposta única e idempotente',async()=>{const start='2027-01-06T12:00:00-03:00';await race(c=>on(c,{start,command:2006}),c=>on(c,{start,command:2006}),{expectConflict:false});const r=await q('select count(*)::int n from public.erp_appointments where staff_id=$1 and start_at=$2',[id(201),start]);assert.equal(r.rows[0].n,1);});
   await check('concorrência nativa: recurso compartilhado entre serviços tem somente uma reserva',async()=>{const start='2027-01-06T14:00:00-03:00';await race(c=>on(c,{start,resource:601,command:2007}),c=>on(c,{staff:203,service:502,resource:601,start,command:2008}));const r=await q('select count(*)::int n from public.erp_appointments where resource_id=$1 and start_at=$2',[id(601),start]);assert.equal(r.rows[0].n,1);});
   await check('concorrência nativa no reagendamento mantém a reserva original',async()=>{const start='2027-01-06T16:00:00-03:00';const initial='2027-01-06T18:00:00-03:00';const p=await open();let original;try{original=await on(p,{unit:12,tutor:302,pet:402,service:503,start:initial,command:2009});}finally{await p.end();}await race(c=>on(c,{start,command:2010}),async c=>(await c.query('select * from public.erp_reschedule_v1($1,$2,$3,$4,$5)',[id(10),id(12),original.id,start,id(2011)])).rows[0]);const r=await q('select start_at,status from public.erp_appointments where id=$1',[original.id]);assert.equal(new Date(r.rows[0].start_at).toISOString(),new Date(initial).toISOString());assert.equal(r.rows[0].status,'confirmed');});
 }
 console.log(`${passed}/${native?33:28} verificações aprovadas.`);
 if(process.argv.includes('--contract')){
   const before=passed;await db.exec('reset role');await db.exec(await readFile(new URL('../../supabase/migrations/20261221131354_erp_agenda_api_v1.sql',import.meta.url),'utf8'));
   const onCreate=async (client,{unit=11,tutor=301,pet=401,staff=201,service='consulta',date='2027-01-07',time='08:00',duration=120,key='contract-1',notes=''}={})=>(await client.query('select public.erp_agenda_create_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) r',[id(unit),id(tutor),id(pet),id(staff),service,date,time,duration,notes,key])).rows[0].r;
   const create=p=>onCreate(db,p);
   const list=async({co=null,unit=null,date=null,staff=null}={})=>(await q('select public.erp_agenda_list_v1($1,$2,$3,$4) r',[co===null?null:id(co),unit===null?null:id(unit),date,staff===null?null:id(staff)])).rows[0].r;
   const available=async({unit=11,staff=201,date='2027-01-07',duration=60,opens='08:00',closes='12:00'}={})=>(await q('select public.erp_agenda_availability_v1($1,$2,$3,$4,$5,$6) r',[id(unit),id(staff),date,duration,opens,closes])).rows[0].r;
   const conflicts=async({co=10,unit=11,staff=201,date='2027-01-07',start='09:00',duration=60}={})=>(await q('select public.erp_agenda_conflicts_v1($1,$2,$3,$4,$5,$6) r',[id(co),id(unit),id(staff),date,start,duration])).rows[0].r;
   const status=async(appointment,action,dt=null,time=null,reason=null)=>(await q('select public.erp_agenda_update_status_v1($1,$2,$3,$4,$5) r',[appointment,action,dt,time,reason])).rows[0].r;
   const message='Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.';
   let booking,second,third;
   await login(4);
   await check('Contrato create retorna os campos exatos de AppointmentRecord e preço em reais',async()=>{const r=await create({notes:'fixture'});assert.equal(r.success,true);booking=r.data;assert.deepEqual(Object.keys(booking).sort(),['id','companyId','unitId','tutorId','tutorName','tutorPhone','petId','petName','service','serviceLabel','staffId','staffName','date','timeSlot','durationMinutes','status','notes','price','historyLog'].sort());assert.equal(booking.date,'2027-01-07');assert.equal(booking.timeSlot,'08:00');assert.equal(booking.price,150);assert.equal(booking.durationMinutes,120);assert.equal(booking.status,'confirmed');});
   await check('IdempotencyKey textual permite retry e proíbe payload divergente',async()=>{assert.equal((await create({notes:'fixture'})).data.id,booking.id);await assert.rejects(create({duration:60}),{code:'23505'});});
   await check('IdempotencyKey ausente segue contrato e gera comando',async()=>{third=(await create({staff:203,date:'2027-01-08',duration:60,key:null})).data;assert.ok(third.id);});
   await check('Mensagem de conflito é exatamente a do adapter Skip',async()=>{await assert.rejects(create({time:'09:00',key:'contract-conflict'}),e=>e.code==='23P01'&&e.message===message);});
   await check('Listagem filtra empresa/unidade/data/profissional e informa sucesso',async()=>{const r=await list({co:10,unit:11,date:'2027-01-07',staff:201});assert.equal(r.success,true);assert.deepEqual(r.data.map(a=>a.id),[booking.id]);});
   await check('Disponibilidade 120 minutos bloqueia dois slots de 60, libera 10h',async()=>{const r=await available();assert.deepEqual(r.data.slots.map(x=>[x.startTime,x.status]),[['08:00','ocupado'],['09:00','ocupado'],['10:00','livre'],['11:00','livre']]);});
   await check('Conflito retorna AppointmentRecord e janela em minutos',async()=>{const r=await conflicts();assert.equal(r.success,true);assert.equal(r.data[0].agendamento.id,booking.id);assert.deepEqual(r.data[0].janela,{inicioMin:540,fimMin:600});});
   await check('Disponibilidade rejeita duração zero e janela invertida',async()=>{await assert.rejects(available({duration:0}),{code:'22023'});await assert.rejects(available({opens:'12:00',closes:'08:00'}),{code:'22023'});});
   await check('Serviço com recurso obrigatório recebe recurso automaticamente',async()=>{second=(await create({staff:203,service:'cirurgia',date:'2027-01-07',time:'10:00',duration:60,key:'contract-2'})).data;assert.equal(second.service,'cirurgia');await db.exec('reset role');const rs=await q('select resource_id from public.erp_appointments where id=$1',[second.id]);assert.ok(rs.rows[0].resource_id);await login(4);});
   await check('Reagendamento valida conflito e mantém o agendamento original',async()=>{const other=(await create({staff:201,time:'11:00',duration:60,key:'contract-3'})).data;await assert.rejects(status(booking.id,'reschedule','2027-01-07','11:00'),e=>e.code==='23P01'&&e.message===message);assert.equal((await list({date:'2027-01-07',staff:201})).data.find(x=>x.id===booking.id).timeSlot,'08:00');assert.equal((await status(other.id,'cancel',null,null,'fixture cancel')).success,true);});
   await check('Reagendamento válido mantém duração e aceita início',async()=>{await status(booking.id,'reschedule','2027-01-07','12:00','fixture');await status(booking.id,'start');let r=await list({date:'2027-01-07',staff:201});assert.equal(r.data.find(x=>x.id===booking.id).status,'in_progress');assert.equal(r.data.find(x=>x.id===booking.id).durationMinutes,120);});
   await check('Conclusão e retry são idempotentes; terminal não pode cancelar',async()=>{await login(5);assert.equal((await status(booking.id,'complete')).success,true);assert.equal((await status(booking.id,'complete')).success,true);await login(4);await assert.rejects(status(booking.id,'cancel'),{code:'22023'});await db.exec('reset role');assert.equal((await q("select count(*)::int n from erp_private.appointment_commands where appointment_id=$1 and action='complete'",[booking.id])).rows[0].n,1);await login(4);});
   await check('No-show libera capacidade e não pode iniciar depois',async()=>{await status(second.id,'no_show');await assert.rejects(status(second.id,'start'),{code:'22023'});assert.equal((await available({staff:203})).data.slots.find(x=>x.startTime==='10:00').status,'livre');});
   await check('Profissional não altera status de colega',async()=>{await login(5);await assert.rejects(status(third.id,'complete'),{code:'42501'});});
   await check('Tenant e unidade: leitura cruzada não revela dados',async()=>{await login(7);assert.deepEqual((await list({co:10,unit:11,date:'2027-01-07'})).data,[]);await assert.rejects(available(),{code:'42501'});await assert.rejects(conflicts(),{code:'42501'});await assert.rejects(status(booking.id,'complete'),{code:'42501'});});
   await check('Conflito de unidade sem acesso não revela agendamento de terceiros',async()=>{await login(1,'aal2');await create({unit:12,tutor:302,pet:402,date:'2027-01-09',time:'08:00',key:'hidden-unit'});await login(4);const r=await conflicts({date:'2027-01-09',start:'08:00'});assert.deepEqual(r,{success:false,message});assert.equal((await available({date:'2027-01-09'})).data.slots[0].status,'ocupado');});
   await check('RPCs de kernel não são mais acessíveis ao cliente',async()=>{await login(4);await assert.rejects(reserve({command:9999}),{code:'42501'});});
   await check('Horário por unidade, não por timezone da conexão',async()=>{await db.exec("reset role; set timezone='UTC'");await login(4);const r=await list({date:'2027-01-07',staff:201});assert.equal(r.data.find(x=>x.id===booking.id).timeSlot,'12:00');});
   await check('Anônimo não consegue executar contrato RPC',async()=>{await db.exec('reset role; set role anon');await assert.rejects(list(),{code:'42501'});await db.exec('reset role');});
   if(native){
    await check('Contrato v1 em duas conexões: mesma chave textual confirma uma única reserva',async()=>{const open=async()=>{const c=cluster.getPgClient();await c.connect();await c.query("set statement_timeout='8s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(4),session_id:id(104),aal:'aal1'})]);return c;};const x=await open(),y=await open();let waiting;
     try{await x.query('begin');await y.query('begin');const payload={date:'2027-01-10',time:'08:00',key:'same-command-concurrent'};const r=await onCreate(x,payload);waiting=onCreate(y,payload).then(value=>({value}),error=>({error}));let observed=false;for(let i=0;i<60;i++){const k=await q('select cardinality(pg_blocking_pids($1)) n',[y.processID]);if(Number(k.rows[0].n)>0){observed=true;break;}await new Promise(z=>setTimeout(z,30));}assert.ok(observed);await x.query('commit');const r2=await waiting;if(r2.error)throw r2.error;assert.equal(r2.value.data.id,r.data.id);await y.query('commit');}
     finally{await x.query('rollback').catch(()=>{});if(waiting)await waiting;await y.query('rollback').catch(()=>{});await x.end();await y.end();}});
   }
   console.log(`Contrato: ${passed-before}/${native?20:19} verificações aprovadas.`);
   const cycle018Before=passed;
   await db.exec('reset role');
   await db.exec(await readFile(new URL('../../supabase/migrations/20261222135254_ciclo_018_agenda_edits.sql',import.meta.url),'utf8'));
   const edit=(appointment,{date='2027-01-15',time='08:00',reason=null,service=null,staff=null,duration=null,action='reschedule'}={})=>q('select public.erp_agenda_update_status_v1($1,$2,$3,$4,$5,$6,$7,$8) r',[appointment,action,date,time,reason,service,staff===null?null:id(staff),duration]).then(r=>r.rows[0].r);
   const read=async appointment => (await list({unit:11})).data.find(x=>x.id===appointment);
   let long,parallel;
   await login(4);
   await check('C018: duração de 600 aceita; 601 rejeitada na criação/consulta',async()=>{
     long=(await create({date:'2027-01-14',duration:600,key:'c018-long',notes:'original'})).data;
     assert.equal(long.durationMinutes,600);
     assert.equal((await available({date:'2027-01-14',duration:600,closes:'18:00'})).data.slots[0].status,'ocupado');
     await assert.rejects(create({date:'2027-01-14',duration:601,key:'c018-too-long'}),{code:'22023'});
     await assert.rejects(available({duration:601}),{code:'22023'});
     await assert.rejects(conflicts({duration:601}),{code:'22023'});
   });
   await check('C018: atendimento simultâneo de profissionais distintos e limite exato de intervalo',async()=>{
     parallel=(await create({staff:202,date:'2027-01-14',duration:40,key:'c018-parallel'})).data;
     const next=(await create({staff:202,date:'2027-01-14',time:'08:40',duration:20,key:'c018-adjacent'})).data;
     assert.equal(next.timeSlot,'08:40');
     await assert.rejects(create({staff:202,date:'2027-01-14',time:'08:39',duration:1,key:'c018-overlap'}),{code:'23P01'});
     assert.equal(parallel.durationMinutes,40);
   });
   await check('C018: edição integral mantém UUID, tutor, animal e notas; ajusta recurso e preço',async()=>{
     await db.exec('reset role');
     await q('update public.erp_services set price_cents=45000 where id=$1',[id(502)]);
     await login(4);
     assert.equal((await edit(long.id,{service:'cirurgia',staff:203,duration:40,reason:'ajuste'})).success,true);
     const r=await read(long.id);
     assert.equal(r.id,long.id);assert.equal(r.tutorId,long.tutorId);assert.equal(r.petId,long.petId);
     assert.equal(r.notes,'original');assert.equal(r.service,'cirurgia');assert.equal(r.staffId,id(203));
     assert.equal(r.durationMinutes,40);assert.equal(r.date,'2027-01-15');assert.equal(r.timeSlot,'08:00');assert.equal(r.status,'rescheduled');assert.equal(r.price,450);
     await db.exec('reset role');const dbRow=(await q('select resource_id,end_at from public.erp_appointments where id=$1',[long.id])).rows[0];assert.ok(dbRow.resource_id);assert.equal(new Date(dbRow.end_at).toISOString(),'2027-01-15T11:40:00.000Z');await login(4);
   });
   await check('C018: editar duração na mesma posição não é confundido com retry; repetições auditam uma vez',async()=>{
     await edit(long.id,{duration:600});
     await edit(long.id,{duration:600});
     assert.equal((await read(long.id)).durationMinutes,600);
     await db.exec('reset role');
     const commands=(await q("select before_state,after_state,payload from erp_private.appointment_commands where appointment_id=$1 and action='reschedule' order by recorded_at",[long.id])).rows;
     assert.equal(commands.length,2);assert.ok(commands.some(x=>x.before_state.duration_minutes===40&&x.after_state.duration_minutes===600));
     await login(4);
   });
   await check('C018: conflitos e alterações inválidas preservam integralmente a reserva e seu histórico',async()=>{
     const before=await read(long.id);
     await create({staff:203,date:'2027-01-16',time:'09:00',duration:60,key:'c018-conflicting'});
     await assert.rejects(edit(long.id,{date:'2027-01-16'}),{code:'23P01'});
     await assert.rejects(edit(long.id,{staff:202}),{code:'22023'});
     await assert.rejects(edit(long.id,{service:'unknown'}),{code:'22023'});
     await assert.rejects(edit(long.id,{duration:601}),{code:'22023'});
     await assert.rejects(edit(long.id,{action:'cancel',duration:30}),{code:'22023'});
     assert.deepEqual(await read(long.id),before);
   });
   await check('C018: assinatura antiga preserva todos os dados e não expõe função privada obsoleta',async()=>{
     await status(long.id,'reschedule','2027-01-17','08:00');
     const r=await read(long.id);assert.equal(r.date,'2027-01-17');assert.equal(r.durationMinutes,600);assert.equal(r.price,450);assert.equal(r.staffId,id(203));assert.equal(r.service,'cirurgia');
     await assert.rejects(q('select erp_private.agenda_status($1,$2,$3,$4,$5)',[long.id,'reschedule','2027-01-17','09:00',null]),{code:'42501'});
   });
   await check('C018: empresa, profissional sem permissão e anônimo não editam reserva',async()=>{
     for (const actor of [7,5]) { await login(actor);await assert.rejects(edit(long.id),{code:'42501'}); }
     await db.exec('reset role; set role anon');await assert.rejects(edit(long.id),{code:'42501'});await login(4);
   });
   await check('C018: status terminal impede editar e finalização antiga permanece válida',async()=>{
     await status(long.id,'complete');
     await assert.rejects(edit(long.id),{code:'22023'});
     assert.equal((await read(long.id)).status,'completed');
   });
   await check('C018: servidor limita criação, edição e consulta a 08:00–22:00 com fronteira inclusiva',async()=>{
     const date='2027-01-18';
     for(const [time,duration] of [['07:59',1],['21:01',60],['12:01',600]]){
       await assert.rejects(create({date,time,duration,key:'c018-outside-'+time}),{code:'22023'});
       await assert.rejects(conflicts({date,start:time,duration}),{code:'22023'});
     }
     const endBoundary=(await create({date,time:'12:00',duration:600,key:'c018-end-boundary'})).data;
     assert.equal(endBoundary.durationMinutes,600);assert.equal(endBoundary.timeSlot,'12:00');
     const before=await read(endBoundary.id);
     for(const [time,duration] of [['07:59',1],['21:01',60],['12:01',600]])
       await assert.rejects(edit(endBoundary.id,{date,time,duration}),{code:'22023'});
     assert.deepEqual(await read(endBoundary.id),before);
     assert.equal((await edit(endBoundary.id,{date:'2027-01-19',time:'21:59',duration:1})).success,true);
     await assert.rejects(available({date,opens:'07:59',closes:'22:00'}),{code:'22023'});
     await assert.rejects(available({date,opens:'08:00',closes:'22:01'}),{code:'22023'});
     assert.equal((await available({date:'2027-01-19',opens:'21:59',closes:'22:00',duration:1})).data.slots[0].status,'ocupado');
   });
   if(native){
     const openActor=async actor=>{const c=cluster.getPgClient();await c.connect();await c.query("set statement_timeout='8s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(actor),session_id:id(actor+100),aal:'aal1'})]);return c;};
     const blocked=async c=>{for(let i=0;i<100;i++){const n=(await q('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n;if(Number(n)>0)return true;await new Promise(r=>setTimeout(r,20));}return false;};
     const attempt=(client,appointment,action,date,time,staff)=>client.query('select public.erp_agenda_update_status_v1($1,$2,$3,$4,null,null,$5,null) r',[appointment,action,date,time,staff===null?null:id(staff)]).then(value=>({value}),error=>({error}));
     await check('C018: concorrência nativa de edição e status revalida permissão após reatribuição',async()=>{
       const apt=(await create({date:'2027-01-20',time:'08:00',duration:60,key:'c018-reassign-race'})).data;
       const reception=await openActor(4), previousVet=await openActor(5);let wait;
       try{
         await reception.query('begin');await previousVet.query('begin');
         const moved=await attempt(reception,apt.id,'reschedule','2027-01-20','08:00',202);assert.equal(moved.value.rows[0].r.success,true);
         wait=attempt(previousVet,apt.id,'complete',null,null,null);assert.ok(await blocked(previousVet));
         await reception.query('commit');
         const denied=await wait;assert.equal(denied.error?.code,'42501');
         await previousVet.query('rollback');
         assert.equal((await read(apt.id)).status,'rescheduled');assert.equal((await read(apt.id)).staffId,id(202));
       }finally{await reception.query('rollback').catch(()=>{});if(wait)await wait;await previousVet.query('rollback').catch(()=>{});await reception.end();await previousVet.end();}
       await login(8);assert.equal((await status(apt.id,'complete')).success,true);await login(4);
     });
     await check('C018: concorrência nativa de duas edições não duplica reserva nem altera perdedor',async()=>{
       const date='2027-01-21';
       const a=(await create({date,time:'08:00',duration:60,key:'c018-edit-race-a'})).data;
       const b=(await create({date,time:'09:00',duration:60,key:'c018-edit-race-b'})).data;
       const x=await openActor(4),y=await openActor(4);let wait;
       try{
         await x.query('begin');await y.query('begin');
         const moved=await attempt(x,a.id,'reschedule',date,'11:00',null);assert.equal(moved.value.rows[0].r.success,true);
         wait=attempt(y,b.id,'reschedule',date,'11:00',null);assert.ok(await blocked(y));
         await x.query('commit');const conflict=await wait;assert.equal(conflict.error?.code,'23P01');await y.query('rollback');
         assert.equal((await read(a.id)).timeSlot,'11:00');assert.deepEqual(await read(b.id),b);
       }finally{await x.query('rollback').catch(()=>{});if(wait)await wait;await y.query('rollback').catch(()=>{});await x.end();await y.end();}
     });
   }
   await db.exec('reset role');
   await db.exec(await readFile(new URL('../../supabase/migrations/20261231140000_agenda_procedimento_individual.sql',import.meta.url),'utf8'));
   await q("insert into public.erp_services(id,company_id,unit_id,service_type,name,duration_minutes,max_duration_minutes,price_cents) values($1,$2,$3,'consulta','Consulta especializada',40,600,19000)",[id(599),id(10),id(11)]);
   await q('insert into public.erp_service_lanes values($1,$2,$3,1)',[id(10),id(11),id(599)]);
   await q('insert into public.erp_staff_services values($1,$2,$3,$4)',[id(10),id(11),id(599),id(201)]);
   await login(4);
   await check('Procedimentos do mesmo tipo são reservados e editados pelo identificador',async()=>{
     const input={date:'2027-02-04',duration:40,key:'hospital-exact',service:id(599)};
     const apt=(await create(input)).data;
     assert.equal(apt.serviceLabel,'Consulta especializada');
     assert.equal(apt.price,190);
     assert.equal((await create(input)).data.id,apt.id);
     await assert.rejects(create({...input,key:'hospital-ambiguous',service:'consulta'}),{code:'22023'});
     await edit(apt.id,{date:'2027-02-05',service:id(501)});
     assert.notEqual((await read(apt.id)).serviceLabel,'Consulta especializada');
   });
   console.log(`Ciclo 018: ${passed-cycle018Before}/${native?11:9} verificações aprovadas.`);

 }
}finally{await db.close();}
