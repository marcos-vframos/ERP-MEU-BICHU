// Restores the private logical snapshot into an ephemeral PGlite database only.
// No external DB connection, secrets, user data output, or mutation of the source file.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
const path = process.argv[2]
if (!path) throw Error('Provide the local private snapshot path.')
const backup = JSON.parse(await readFile(path, 'utf8'))
assert.equal(backup.project_ref, 'eddsdxfoassauccpzbie')
const order = [
 'public.erp_companies','public.erp_units','public.erp_memberships','public.erp_tutors',
 'public.erp_pets','public.erp_resources','public.erp_services','public.erp_service_lanes',
 'public.erp_service_resources','public.erp_staff','public.erp_staff_units','public.erp_staff_services',
 'public.erp_appointments','erp_private.appointment_commands','erp_private.appointment_command_reasons',
 'erp_private.agenda_registration_commands','erp_private.registry_tutor_details','erp_private.registry_pet_details',
 'erp_private.registry_commands','erp_private.clinical_stays','erp_private.clinical_notes',
 'erp_private.clinical_evolutions','erp_private.clinical_medications','erp_private.clinical_commands',
 'erp_private.revoked_sessions','erp_private.role_permissions'
]
order.push(...["erp_private.crm_campaigns","erp_private.crm_commands","erp_private.crm_consents","erp_private.crm_credit_settings","erp_private.crm_purchase_items","erp_private.crm_purchases","erp_private.crm_vouchers","erp_private.purchase_commands","erp_private.purchase_order_items","erp_private.purchase_orders","erp_private.purchase_payables","erp_private.purchase_products","erp_private.purchase_quotes","erp_private.purchase_receipt_items","erp_private.purchase_receipts","erp_private.purchase_stock","erp_private.purchase_suppliers","erp_private.service_registration_commands","erp_private.staff_registration_commands"])
const rows = new Map(backup.tables.map(t => [t.table_name,t.rows]))
assert.equal(backup.tables.length, order.length)
assert.deepEqual([...rows.keys()].sort(), [...order].sort())
const db = new PGlite({extensions:{btree_gist}})
try {
 await db.exec(`set timezone='UTC'; create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid(),auth.jwt() to authenticated,anon,service_role;`)
 const dir = new URL('../../supabase/migrations/',import.meta.url)
 for (const file of (await readdir(dir)).filter(x=>x.endsWith('.sql') && x<'20261228').sort()) await db.exec(await readFile(new URL(file,dir),'utf8'))
 const users = new Set([...rows.get('public.erp_memberships'),...rows.get('public.erp_staff')].map(x=>x.user_id).filter(Boolean))
 for (const id of users) await db.query('insert into auth.users values($1)',[id])
 for (const table of order) {
   if (table !== 'erp_private.role_permissions' && rows.get(table).length) {
     await db.query(`insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [JSON.stringify(rows.get(table))])
   }
   const result = await db.query(`select count(*)::int as diffs from (
      (select to_jsonb(v) from ${table} v except all select value from jsonb_array_elements($1::jsonb))
      union all
      (select value from jsonb_array_elements($1::jsonb) except all select to_jsonb(v) from ${table} v)
    ) d`, [JSON.stringify(rows.get(table))])
   assert.equal(result.rows[0].diffs,0,table)
   console.log('PASS restore exact rows '+table)
 }
 console.log('45/45 restored and compared. Auth placeholders only; no password, session or full disaster recovery.')
 for (const file of (await readdir(dir)).filter(x=>x.endsWith('.sql') && x.startsWith('20261228')).sort()) await db.exec(await readFile(new URL(file,dir),'utf8'))
 for (const table of order) {
   const expected=rows.get(table).map(row => table==='public.erp_companies' && ['Clínica Homologação A','Clínica Homologação B'].includes(row.name)?{...row,active:false}:row)
   const test=await db.query(`select count(*)::int n from (select value from jsonb_array_elements($1::jsonb) except all select to_jsonb(x) from ${table} x) d`,[JSON.stringify(expected)])
   assert.equal(test.rows[0].n,0,table)
 }
 assert.equal((await db.query('select count(*)::int n from public.erp_companies where active')).rows[0].n,1)
 console.log('PASS upgrade + archive with all original rows preserved')
} finally { await db.close() }
