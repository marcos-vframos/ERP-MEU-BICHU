import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Ambiente efêmero; emula exclusivamente auth.users/auth.uid e os papéis Supabase.
// Nenhum dado real, token ou conexão externa. Não valida PostgREST/Supabase Auth real.
const db = new PGlite();
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
let passed = 0;
const check = async (label, fn) => { await fn(); passed++; console.log(`PASS ${label}`); };
const query = (s, p=[]) => db.query(s,p);
const login = async (user) => { await db.exec('reset role; set role authenticated'); await query("select set_config('request.jwt.claim.sub',$1,false)",[id(user)]); };
const ids = async (table) => (await query(`select id::text from public.${table} order by id`)).rows.map(r=>r.id);
try {
  console.log((await query('select version()')).rows[0].version);
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated, anon, service_role; grant execute on function auth.uid() to authenticated, anon, service_role;`);
  await db.exec(await readFile(new URL('../../supabase/migrations/20261221131332_erp_foundation.sql',import.meta.url),'utf8'));
  for (const n of [1,2,3,4,5,6,7]) await query('insert into auth.users values($1)',[id(n)]);
  await query("insert into public.erp_companies(id,name,kind,active) values ($1,'Empresa A','clinic',true),($2,'Empresa B','petshop',true),($3,'Inativa','clinic',false)",[id(10),id(20),id(30)]);
  await query("insert into public.erp_units(id,company_id,name,active) values ($1,$2,'A1',true),($3,$2,'A2',true),($4,$2,'A3 (inativa)',false),($5,$6,'B1',true),($7,$8,'C1',true)",[id(11),id(10),id(12),id(13),id(21),id(20),id(31),id(30)]);
  const membership = async (uid,co,unit,role,active=true) => query('insert into public.erp_memberships(company_id,unit_id,user_id,role,active) values($1,$2,$3,$4,$5)',[id(co),unit===null?null:id(unit),id(uid),role,active]);
  await membership(1,10,null,'owner'); await membership(2,10,11,'manager');
  await membership(2,10,11,'reception'); await membership(3,20,21,'vet');
  await membership(4,10,11,'vet',false); await membership(5,30,null,'owner');
  await membership(6,10,13,'finance');

  await check('RLS habilitada nas três tabelas',async()=>{const r=await query("select relname,relrowsecurity from pg_class where relname in ('erp_companies','erp_units','erp_memberships')");assert.equal(r.rows.length,3);assert.ok(r.rows.every(x=>x.relrowsecurity));});
  await check('usuário anônimo sem acesso',async()=>{await db.exec('set role anon'); await assert.rejects(ids('erp_companies'),{code:'42501'});await db.exec('reset role');});
  await check('proprietário enxerga só sua empresa e suas unidades ativas',async()=>{await login(1);assert.deepEqual(await ids('erp_companies'),[id(10)]);assert.deepEqual(await ids('erp_units'),[id(11),id(12)]);});
  await check('gerente restrito a uma unidade; duas funções não duplicam unidade',async()=>{await login(2);assert.deepEqual(await ids('erp_units'),[id(11)]);assert.deepEqual(await ids('erp_companies'),[id(10)]);assert.equal((await query('select count(*)::int n from public.erp_memberships')).rows[0].n,2);});
  await check('empresa B completamente isolada',async()=>{await login(3);assert.deepEqual(await ids('erp_companies'),[id(20)]);assert.deepEqual(await ids('erp_units'),[id(21)]);});
  await check('revogação elimina acesso',async()=>{await login(4);assert.deepEqual(await ids('erp_companies'),[]);assert.deepEqual(await ids('erp_units'),[]);assert.deepEqual(await ids('erp_memberships'),[]);});
  await check('empresa inativa indisponível',async()=>{await login(5);assert.deepEqual(await ids('erp_companies'),[]);assert.deepEqual(await ids('erp_units'),[]);});
  await check('unidade desativada indisponível',async()=>{await login(6);assert.deepEqual(await ids('erp_units'),[]);});
  await check('autenticado sem vínculo não lê empresas/unidades',async()=>{await login(7);assert.deepEqual(await ids('erp_companies'),[]);assert.deepEqual(await ids('erp_units'),[]);});
  await check('usuário não pode promover a si próprio',async()=>{await login(2);await assert.rejects(query("update public.erp_memberships set role='owner',unit_id=null"),{code:'42501'});});
  await check('usuário não pode criar vínculo ou empresa',async()=>{await login(2);await assert.rejects(membership(2,20,21,'manager'),{code:'42501'});await assert.rejects(query("insert into public.erp_companies(name,kind) values ('Proibida','clinic')"),{code:'42501'});});
  await check('usuário não pode alterar unidade',async()=>{await login(1);await assert.rejects(query("update public.erp_units set name='Proibido'"),{code:'42501'});});
  await check('FK composta impede vínculo entre empresas',async()=>{await db.exec('reset role');await assert.rejects(membership(7,10,21,'vet'),{code:'23503'});});
  await check('gerente sem unidade e proprietário com unidade inválidos',async()=>{await assert.rejects(membership(7,10,null,'manager'),{code:'23514'});await assert.rejects(membership(7,10,11,'owner'),{code:'23514'});});
  await check('vínculo duplicado de proprietário rejeitado',async()=>{await assert.rejects(membership(1,10,null,'owner'),{code:'23505'});});
  await check('backend privilegiado pode provisionar e revogar acesso',async()=>{await db.exec('set role service_role');await membership(7,20,21,'reception');await query('update public.erp_memberships set active=false where user_id=$1',[id(7)]);await login(7);assert.deepEqual(await ids('erp_companies'),[]);});
  console.log(`${passed}/16 verificações aprovadas.`);
} finally { await db.close(); }
