import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createAgendaServer,AGENDA_CONFLICT_MESSAGE} from './agenda-server.mjs';
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const p={tutorId:id(3),petId:id(4),service:'consulta',staffId:id(5),unitId:id(2),date:'2027-01-05',timeSlot:'08:00',durationMinutes:120,notes:'',idempotencyKey:'book:text:key'};
const record={id:id(10),companyId:id(1),unitId:p.unitId,tutorId:p.tutorId,tutorName:'Tutor fictício',tutorPhone:'',petId:p.petId,petName:'Pet fictício',service:p.service,serviceLabel:'Consulta',staffId:p.staffId,staffName:'Equipe fictícia',date:p.date,timeSlot:p.timeSlot,durationMinutes:120,status:'confirmed',notes:'',price:150,historyLog:[]};
const avail={staffId:p.staffId,unitId:p.unitId,date:p.date,durationMinutes:60,opensAt:'08:00',closesAt:'12:00'};
const conflict={companyId:id(1),unitId:p.unitId,staffId:p.staffId,date:p.date,timeSlot:p.timeSlot,durationMinutes:120};
const good=(data)=>({status:200,body:{success:true,message:'ok',...(data!==undefined?{data}:{})}});
test('AgendaApiV1 — HTTP real local, PostgREST fixture',async t=>{
 let result,seen,calls=0;
 const server=createAgendaServer({supabaseUrl:'https://fixture.example',publishableKey:'sb_publishable_fixture',allowedOrigins:['https://erp.example'],fetchImpl:async(url,opts)=>{calls++;seen={url,opts,body:JSON.parse(opts.body)};if(result instanceof Error)throw result;return new Response(JSON.stringify(result.body),{status:result.status,headers:{'content-type':'application/json'}});}});
 server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${server.address().port}`,route='/v1/agenda/appointments';
 const request=(path=route,input=p,headers={})=>fetch(base+path,{method:'POST',headers:{Authorization:'Bearer fixture-token','Content-Type':'application/json',...headers},body:JSON.stringify(input)});
 const get=(path=route)=>fetch(base+path,{headers:{Authorization:'Bearer fixture-token'}});
 try{
  await t.test('health indica somente processo',async()=>{assert.equal((await(await fetch(base+'/health')).json()).databaseVerified,false);});
  await t.test('sem token, 401 e nenhuma chamada',async()=>{assert.equal((await request(route,p,{Authorization:''})).status,401);assert.equal(calls,0);});
  await t.test('origem não prevista é bloqueada',async()=>{assert.equal((await request(route,p,{Origin:'https://unknown.example'})).status,403);assert.equal(calls,0);});
  await t.test('payload incorreto, preço injetado, data inválida e duração zero falham',async()=>{for(const body of [{...p,price:0},{...p,date:'2027-02-30'},{...p,durationMinutes:0},{...p,idempotencyKey:''}])assert.equal((await request(route,body)).status,400);assert.equal(calls,0);});
  await t.test('cria com contrato exato e chave textual, não envia preço ou empresa inventada',async()=>{result=good(record);const r=await request();assert.equal(r.status,200);assert.deepEqual((await r.json()).data,record);assert.ok(seen.url.endsWith('/erp_agenda_create_v1'));assert.equal(seen.body.p_key,p.idempotencyKey);assert.equal(seen.body.p_duration,120);assert.equal(seen.body.p_service_type,'consulta');assert.equal(seen.body.p_company,undefined);assert.equal(seen.opts.headers.Authorization,'Bearer fixture-token');assert.equal(seen.opts.headers.apikey,'sb_publishable_fixture');});
  await t.test('chave opcional ausente é repassada como null',async()=>{let {idempotencyKey,...body}=p;assert.equal((await request(route,body)).status,200);assert.equal(seen.body.p_key,null);});
  await t.test('consulta filtros e formato array de AppointmentRecord',async()=>{result=good([record]);const r=await get(`${route}?companyId=${id(1)}&unitId=${id(2)}&date=${p.date}`);assert.equal(r.status,200);assert.ok(seen.url.endsWith('/erp_agenda_list_v1'));assert.equal(seen.body.p_date,p.date);assert.deepEqual((await r.json()).data,[record]);});
  await t.test('filtros não previstos ou repetidos não chegam ao banco',async()=>{const n=calls;assert.equal((await get(`${route}?price=0`)).status,400);assert.equal((await get(`${route}?date=${p.date}&date=${p.date}`)).status,400);assert.equal(calls,n);});
  await t.test('disponibilidade mapeia janela e slots, sem inventar reserva',async()=>{result=good({staffId:p.staffId,unitId:p.unitId,date:p.date,slots:[{staffId:p.staffId,unitId:p.unitId,date:p.date,startTime:'08:00',durationMinutes:60,status:'ocupado'}]});const r=await request('/v1/agenda/availability',avail);assert.equal(r.status,200);assert.ok(seen.url.endsWith('/erp_agenda_availability_v1'));assert.equal(seen.body.p_opens,'08:00');assert.equal((await r.json()).data.slots[0].status,'ocupado');});
  await t.test('check de conflito devolve janela e AppointmentRecord',async()=>{result=good([{agendamento:record,janela:{inicioMin:480,fimMin:600}}]);const r=await request('/v1/agenda/conflicts',conflict);assert.equal(r.status,200);assert.ok(seen.url.endsWith('/erp_agenda_conflicts_v1'));assert.deepEqual((await r.json()).data[0].janela,{inicioMin:480,fimMin:600});});
  await t.test('status/reagendamento seguem assinatura atual e não simulam conclusão',async()=>{result=good();const r=await request(route+'/status',{appointmentId:record.id,action:'reschedule',params:{newDate:p.date,newTime:'11:00',reason:'fixture'}});assert.equal(r.status,200);assert.ok(seen.url.endsWith('/erp_agenda_update_status_v1'));assert.equal(seen.body.p_time,'11:00');assert.equal((await r.json()).data,undefined);assert.equal((await request(route+'/status',{appointmentId:record.id,action:'reschedule'})).status,400);});
  await t.test('23P01 preserva mensagem exata de conflito',async()=>{result={status:400,body:{code:'23P01',detail:'interno'}};const r=await request();assert.equal(r.status,409);assert.deepEqual(await r.json(),{success:false,message:AGENDA_CONFLICT_MESSAGE});});
  await t.test('conflito oculto em outra unidade não vaza dados',async()=>{result={status:200,body:{success:false,message:AGENDA_CONFLICT_MESSAGE}};const r=await request('/v1/agenda/conflicts',conflict);assert.equal(r.status,409);assert.deepEqual(await r.json(),{success:false,message:AGENDA_CONFLICT_MESSAGE});});
  await t.test('23505 é colisão de idempotência explícita',async()=>{result={status:409,body:{code:'23505'}};const r=await request();assert.equal(r.status,409);assert.match((await r.json()).message,/idempotência/);});
  await t.test('limite de listagem mantém instrução de filtrar',async()=>{result={status:200,body:{success:false,message:'Mais de 500 agendamentos. Restrinja por unidade, data ou profissional.'}};const r=await get();assert.equal(r.status,400);assert.match((await r.json()).message,/Restrinja/);});
  await t.test('RLS, token inválido e erro de validação preservam status',async()=>{for(const [up,code,out] of [[400,'42501',403],[401,'PGRST301',401],[400,'22023',400]]){result={status:up,body:{code}};assert.equal((await request()).status,out);}});
  await t.test('falha de rede não confirma operação',async()=>{result=Error('timeout');const r=await request();assert.equal(r.status,503);assert.match((await r.json()).message,/mesma idempotencyKey/);});
  await t.test('resposta de unidade incorreta ou formato incompleto não confirma',async()=>{for(const bad of [{...record,unitId:id(99)},{id:record.id}]){result=good(bad);assert.equal((await request()).status,503);}});
  await t.test('resposta de listagem fora do filtro é rejeitada',async()=>{result=good([record]);assert.equal((await get(`${route}?unitId=${id(99)}`)).status,503);});
  await t.test('chave privilegiada não permitida',()=>{assert.throws(()=>createAgendaServer({supabaseUrl:'https://fixture.example',publishableKey:'sb_secret_fixture'}));});
 }finally{await new Promise(resolve=>server.close(resolve));}
});
