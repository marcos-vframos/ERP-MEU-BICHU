// Browser QA for the explicit local/demo mode. Does not touch Supabase or real bookings.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM,headless:true,args:['--no-sandbox']});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:960}});page.setDefaultTimeout(10000);
  await page.goto(process.env.ERP_QA_DEMO_URL||'http://localhost:5173/demo');
  await page.getByRole('button',{name:'Agenda',exact:true}).click();
  const card=page.getByRole('button',{name:/Abrir atendimento de Pipoca/});await card.waitFor();
  const height=(await page.locator('[data-agenda-hour]').first().boundingBox()).height;
  assert.ok(Math.abs((await card.boundingBox()).height-height*40/60)<2);console.log('PASS 40 min proporcional');
  await page.getByRole('button',{name:'Consulta Clínica',exact:true}).click();
  assert.match(await card.getAttribute('class'),/ring-2/);assert.equal(await card.locator('.motion-safe\\:animate-pulse').count(),1);console.log('PASS destaque/pulso');
  await page.getByRole('button',{name:'Limpar destaque'}).click();
  await card.click(); await page.getByLabel('Duração prevista (min)').fill('600');
  const day=(await page.locator('#edit-date').inputValue());
  const days=await page.locator('[data-agenda-day]').evaluateAll(els=>els.map(e=>e.dataset.agendaDay));
  const free=days.find(d=>d!==day && d!==days[days.length-2]);
  await page.locator('#edit-date').fill(free);await page.getByLabel('Horário',{exact:true}).fill('08:00');
  await page.getByRole('button',{name:'Salvar alterações'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  await card.waitFor();assert.match(await card.getAttribute('aria-label'),/600 minutos/);assert.ok(Math.abs((await card.boundingBox()).height-height*10)<2);console.log('PASS editar 600 min / dez horas');
  const targetDay=days[days.length-1];const target=page.locator(`[data-agenda-day="${targetDay}"]`);
  await card.dragTo(target,{sourcePosition:{x:20,y:30},targetPosition:{x:30,y:30}});
  await target.locator('[data-agenda-appointment]').filter({hasText:'Pipoca'}).waitFor();console.log('PASS drag mantém registro integral');
  const booking=page.getByRole('button',{name:/Encaixar atendimento em .* às 08:00/}).first();await booking.click();
  await page.getByRole('button',{name:'Novo tutor + pet'}).click();
  const form=page.locator('section[aria-label="Cadastro rápido demo"] form');
  for(const [name,value] of Object.entries({tutorName:'Tutor QA fictício',tutorPhone:'19999990099',petName:'Pet QA fictício',breed:'SRD',birthDate:'2020-01-01',weightKg:'10',bcs:'5',coatDescription:'Castanho'}))await form.locator(`[name="${name}"]`).fill(value);
  await form.locator('[name="species"]').selectOption('canino');await form.locator('[name="gender"]').selectOption('macho');
  await page.getByRole('button',{name:'Cadastrar e selecionar'}).click();
  assert.match(await page.locator('#booking-tutor').innerText(),/Tutor QA fictício/);assert.match(await page.locator('#booking-pet').innerText(),/Pet QA fictício/);console.log('PASS cadastro demo e seleção imediata');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
