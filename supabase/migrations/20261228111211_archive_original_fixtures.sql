-- Only the two historical QA fixtures. Preserve relationships and audit history.
begin;
update public.erp_companies set active=false
 where active and kind='clinic' and (id,name) in (
 ('a1b2c3d4-0000-4a1b-8c2d-000000000010'::uuid,'Clínica Homologação A'),
 ('a1b2c3d4-0000-4a1b-8c2d-000000000020'::uuid,'Clínica Homologação B')
 );
commit;
