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
  dir = await mkdtemp(join(tmpdir(), 'meu-bichu-clinical-pg-'));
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
let passed=0;
const check = async (label, fn) => { await fn(); console.log('PASS '+label); passed++; };
try {
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key); create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`);
  for (const file of ['20261221131332_erp_foundation.sql','20261221131340_erp_authorization.sql','20261221131346_erp_agenda_kernel.sql','20261221131354_erp_agenda_api_v1.sql','20261222134001_erp_agenda_registration.sql','20261222135254_ciclo_018_agenda_edits.sql','20261222182835_ciclo_019_registry.sql','20261222210906_ciclo_020_clinical.sql']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
  }
  // 1 vet A; 2 assistant A; 3 reception A; 4 finance A; 5 bather A; 6 vet B;
  // 7 vet unit 12; 8 owner A; 9 vet revoked.
  for (let n=1;n<=9;n++) { await q('insert into auth.users values($1)',[id(n)]); await q('insert into auth.sessions(id,user_id) values($1,$2)',[id(n+100),id(n)]); }
  for (const c of [10,20]) await q("insert into public.erp_companies(id,name,kind) values($1,'Empresa fictícia','clinic')",[id(c)]);
  for (const [u,c] of [[11,10],[12,10],[21,20]]) await q("insert into public.erp_units(id,company_id,name) values($1,$2,'Unidade fictícia')",[id(u),id(c)]);
  for (const [n,c,u,role] of [[1,10,11,'vet'],[2,10,11,'vet_assistant'],[3,10,11,'reception'],[4,10,11,'finance'],[5,10,11,'bather'],[6,20,21,'vet'],[7,10,12,'vet'],[8,10,null,'owner'],[9,10,11,'vet']]) await q('insert into public.erp_memberships(user_id,company_id,unit_id,role) values($1,$2,$3,$4)',[id(n),id(c),u===null?null:id(u),role]);
  for (const [p,t,c,u,name] of [[41,31,10,11,'Fictício Alfa'],[42,32,10,11,'Fictício Beta'],[43,33,10,12,'Outra unidade'],[44,34,20,21,'Outra empresa']]) {
    await q("insert into public.erp_tutors(id,company_id,unit_id,name,phone) values($1,$2,$3,$4,'11900000000')",[id(t),id(c),id(u),'Tutor '+name]);
    await q("insert into public.erp_pets(id,company_id,unit_id,tutor_id,name,species) values($1,$2,$3,$4,$5,'canino')",[id(p),id(c),id(u),id(t),name]);
  }
  await q('insert into erp_private.revoked_sessions(session_id,reason) values($1,$2)',[id(109),'revogada QA']);
  const search=async(term='',company=10,unit=11)=>(await q('select public.erp_clinical_search_v1($1,$2,$3) r',[id(company),id(unit),term])).rows[0].r;
  const hist=async(pet=41,company=10,unit=11)=>(await q('select public.erp_clinical_history_v1($1,$2,$3) r',[id(company),id(unit),id(pet)])).rows[0].r;
  const append=async({kind='note',stay=null,pet=41,company=10,unit=11,payload,command=201})=>(await q('select public.erp_clinical_append_v1($1,$2,$3,$4,$5,$6,$7) r',[id(company),id(unit),id(pet),kind,stay,payload,id(command)])).rows[0].r;
  const note={category:'prescricao',title:'Prescrição de QA',body:'Texto fictício sem orientação terapêutica',occurredAt:'2025-01-02T12:00:00Z'};
  const admission={reason:'Motivo QA',therapeuticPlan:'Plano fictício',admittedAt:'2025-01-02T12:00:00Z'};
  const medication={medication:'Medicamento fictício',dose:'Dose QA registrada',route:'Via QA registrada',administeredAt:'2025-01-03T06:00:00Z',notes:'Não é prescrição'};
  const evolution={shiftDate:'2025-01-02',shift:'noite',observation:'Observação QA',appetite:true,hydration:false};
  let stay,n,m,e;
  await login(1);
  await check('Busca clínica por animal, tutor, literal e escopo',async()=>{
    assert.equal((await search('fictício')).length,2); assert.equal((await search('tutor fictício alfa'))[0].id,id(41));
    assert.equal((await search('%')).length,0);assert.equal((await search('outra')).length,0);
    assert.equal((await hist()).patient.tutorId,id(31)); await assert.rejects(search('x'.repeat(121)),{code:'22023'});
  });
  await check('Nota registrada, auditável e idempotente; prescrição não é aplicação',async()=>{
    n=await append({payload:note}); assert.equal(n.kind,'note'); assert.deepEqual(await append({payload:note}),n);
    const r=await hist();assert.equal(r.notes[0].actorId,id(1));assert.equal(r.notes[0].category,'prescricao');assert.deepEqual(r.stays,[]);
    await assert.rejects(append({payload:{...note,title:'Divergente'}}),{code:'23505'});
  });
  await check('Internação e exclusão de internação aberta/duplicada',async()=>{
    stay=(await append({kind:'admission',payload:admission,command:202})).id;
    assert.equal((await hist()).stays[0].status,'internado');
    await assert.rejects(append({kind:'admission',payload:admission,command:203}),{code:'23505'});
  });
  await check('Auxiliar registra medicação real com autor e turno noturno anterior após meia-noite',async()=>{
    await login(2);m=await append({kind:'medication',stay,payload:medication,command:204});
    const r=(await hist()).stays[0];assert.equal(r.medications[0].shift,'noite');assert.equal(r.medications[0].shiftDate,'2025-01-02');
    assert.equal(r.medications[0].actorId,id(2));assert.equal(r.medications[0].dose,medication.dose);assert.equal(r.evolutions.length,0);
    assert.deepEqual(await append({kind:'medication',stay,payload:medication,command:204}),m);
  });
  await check('Evolução do mesmo turno liga medicamento sem duplicar a dose',async()=>{
    e=await append({kind:'evolution',stay,payload:evolution,command:205});
    const r=(await hist()).stays[0];const ev=r.evolutions[0],med=r.medications[0];
    assert.equal(ev.shiftDate,med.shiftDate);assert.equal(ev.shift,med.shift);assert.equal(ev.appetite,true);assert.equal(ev.hydration,false);
    assert.equal(ev.actorId,id(2));assert.equal(r.medications.length,1);
    assert.deepEqual(await append({kind:'evolution',stay,payload:evolution,command:205}),e);
  });
  await check('Limites de turno 06:00, 12:00 e 18:00 em São Paulo',async()=>{
    for(const [index,stamp,shift] of [[1,'2025-01-03T09:00:00Z','manha'],[2,'2025-01-03T15:00:00Z','tarde'],[3,'2025-01-03T21:00:00Z','noite']]){
      const v=await append({kind:'medication',stay,payload:{...medication,administeredAt:stamp},command:205+index});
      const row=(await hist()).stays[0].medications.find(x=>x.id===v.id);assert.equal(row.shift,shift);assert.equal(row.shiftDate,'2025-01-03');
    }
  });
  await check('Auxiliar não prescreve, interna ou dá alta; replay de outro ator negado',async()=>{
    await assert.rejects(append({payload:note,command:209}),{code:'42501'});
    await assert.rejects(append({kind:'admission',payload:admission,command:210}),{code:'42501'});
    await assert.rejects(append({kind:'discharge',stay,payload:{dischargedAt:'2025-01-04T00:00:00Z'},command:211}),{code:'42501'});
    await login(1);await assert.rejects(append({kind:'medication',stay,payload:medication,command:204}),{code:'23505'});
  });
  await check('Rejeita eventos malformados, futuros, anteriores à internação e forja de autor/turno',async()=>{
    for(const payload of [
      {...medication,actorId:id(1)}, {...medication,shift:'manha'}, {...medication,dose:''}, {...medication,route:''},
      {...medication,administeredAt:'2025-01-02T11:59:59Z'}, {...medication,administeredAt:'2099-01-01T00:00:00Z'},
      {...medication,administeredAt:'2025-01-03T06:00:00'}, {...medication,administeredAt:'2025-99-99T06:00:00Z'}, {...medication,notes:null}
    ]) await assert.rejects(append({kind:'medication',stay,payload,command:212}),{code:'22023'});
    for(const payload of [{...evolution,shiftDate:'2025-01-01'},{...evolution,shiftDate:'2099-01-01'},{...evolution,appetite:'true'}, {...evolution,shift:'amanhecer'}])
      await assert.rejects(append({kind:'evolution',stay,payload,command:213}),{code:'22023'});
  });
  await check('Internação não pode ser referenciada por outro animal ou unidade',async()=>{
    await assert.rejects(append({kind:'medication',stay,pet:42,payload:medication,command:214}),{code:'42501'});
    await assert.rejects(hist(43),{code:'42501'});await assert.rejects(hist(43,10,12),{code:'42501'});
    await login(6);assert.equal((await search('',20,21)).length,1);await assert.rejects(hist(41,20,21),{code:'42501'});await assert.rejects(hist(),{code:'42501'});
    await login(7);await assert.rejects(hist(),{code:'42501'});
  });
  await check('Recepção, financeiro, banho, proprietário sem papel clínico e sessão revogada negados',async()=>{
    for(const role of [3,4,5,8,9]){
      await login(role,'aal2');await assert.rejects(search(),{code:'42501'});await assert.rejects(hist(),{code:'42501'});
      await assert.rejects(append({payload:note,command:215}),{code:'42501'});
    }
    await db.exec('reset role; set role anon');await assert.rejects(search(),{code:'42501'});await assert.rejects(hist(),{code:'42501'});await assert.rejects(append({payload:note,command:215}),{code:'42501'});
  });
  await check('Vet não lê nem modifica tabelas privadas diretamente, nem auditoria',async()=>{
    await login(1);
    for(const table of ['clinical_notes','clinical_stays','clinical_evolutions','clinical_medications','clinical_commands']){
      await assert.rejects(q('select * from erp_private.'+table),{code:'42501'});
      await assert.rejects(q('delete from erp_private.'+table),{code:'42501'});
    }
    await db.exec('reset role; set role service_role');
    for(const table of ['clinical_notes','clinical_stays','clinical_evolutions','clinical_medications'])
      await assert.rejects(q('select * from erp_private.'+table),{code:'42501'});
    assert.ok((await q('select count(*)::int n from erp_private.clinical_commands')).rows[0].n>0);
    await assert.rejects(append({payload:note,command:215}),{code:'42501'});
    await login(1);
  });
  await check('Alta anterior a medicamento rejeitada, alta válida e bloqueio após encerramento',async()=>{
    await assert.rejects(append({kind:'discharge',stay,payload:{dischargedAt:'2025-01-03T20:59:59Z'},command:216}),{code:'22023'});
    const a=await append({kind:'discharge',stay,payload:{dischargedAt:'2025-01-04T00:00:00Z'},command:217});
    assert.equal(a.id,stay); assert.deepEqual(await append({kind:'discharge',stay,payload:{dischargedAt:'2025-01-04T00:00:00Z'},command:217}),a);
    const r=(await hist()).stays[0];assert.equal(r.status,'alta_concedida');assert.equal(r.dischargedBy,id(1));
    await assert.rejects(append({kind:'medication',stay,payload:medication,command:218}),{code:'22023'});
    await assert.rejects(append({kind:'evolution',stay,payload:evolution,command:219}),{code:'22023'});
    assert.deepEqual(await append({kind:'medication',stay,payload:medication,command:204}).catch(err=>err.code),'23505');
    await assert.rejects(append({kind:'admission',payload:{...admission,admittedAt:'2025-01-03T21:00:00Z'},command:220}),{code:'23505'});
    const next=await append({kind:'admission',payload:{...admission,admittedAt:'2025-01-04T01:00:00Z'},command:221}); assert.notEqual(next.id,stay);
  });
  await check('Auditoria contém comandos de sucesso apenas, sem payload clínico nem retentativas duplicadas',async()=>{
    await db.exec('reset role');
    assert.equal((await q('select count(*)::int n from erp_private.clinical_commands')).rows[0].n,9);
    assert.equal((await q('select count(*)::int n from erp_private.clinical_medications')).rows[0].n,4);
    assert.equal((await q('select count(*)::int n from erp_private.clinical_evolutions')).rows[0].n,1);
  });
  if(native){
    await check('Concorrência real PostgreSQL: mesma chave não duplica administração, alta espera e bloqueia posterior',async()=>{
      const c1=cluster.getPgClient(),c2=cluster.getPgClient();
      await c1.connect();await c2.connect();
      const setup=async(c)=>{await c.query("set statement_timeout='8s'; set role authenticated");await c.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id(1),session_id:id(101),aal:'aal1'})]);};
      await setup(c1);await setup(c2);await login(1);
      const fresh=(await append({kind:'admission',pet:42,payload:admission,command:301})).id;
      const medOn=(c,command)=>c.query('select public.erp_clinical_append_v1($1,$2,$3,$4,$5,$6,$7) r',[id(10),id(11),id(42),'medication',fresh,medication,id(command)]);
      const dischargeOn=(c)=>c.query('select public.erp_clinical_append_v1($1,$2,$3,$4,$5,$6,$7) r',[id(10),id(11),id(42),'discharge',fresh,{dischargedAt:'2025-01-04T00:00:00Z'},id(302)]);
      let pending;
      const waitBlocked=async(c)=>{
        for(let i=0;i<60;i++){
          if(Number((await q('select cardinality(pg_blocking_pids($1)) n',[c.processID])).rows[0].n)>0)return;
          await new Promise(r=>setTimeout(r,30));
        }
        throw Error('Comando concorrente deveria aguardar trava');
      };
      try{
        await c1.query('begin');await c2.query('begin');
        const first=await medOn(c1,303);pending=medOn(c2,303).then(r=>({r}),error=>({error}));
        await waitBlocked(c2);
        await c1.query('commit');const second=await pending;if(second.error)throw second.error;assert.deepEqual(second.r.rows[0].r,first.rows[0].r);await c2.query('commit');
        await c1.query('begin');await c2.query('begin');await dischargeOn(c1);
        pending=medOn(c2,304).then(r=>({r}),error=>({error}));await waitBlocked(c2);
        await c1.query('commit');assert.equal((await pending).error?.code,'22023');await c2.query('rollback');
        assert.equal((await hist(42)).stays[0].medications.length,1);
      } finally {await c1.query('rollback').catch(()=>{});if(pending)await pending;await c2.query('rollback').catch(()=>{});await c1.end();await c2.end();}
    });
  }
  console.log(`${passed}/${native?14:13} verificações clínicas aprovadas.`);
} finally {await db.close();}
