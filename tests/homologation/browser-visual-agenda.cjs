// Regression for empty service catalog, booking visibility and shared UI, demo only.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
 const browser = await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM,headless:true,args:['--no-sandbox']});
 try {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  await page.goto(process.env.ERP_QA_DEMO_URL||'http://localhost:8080/demo');
  const nav=page.getByRole('navigation',{name:'Navegação principal'});
  await nav.getByRole('button',{name:'Configurações',exact:true}).click();
  await page.getByRole('heading',{name:'Configurações',exact:true}).waitFor();
  await page.waitForTimeout(350);await page.screenshot({path:'/tmp/erp-settings-dark.png'});
  const dark=await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor);
  assert.equal(dark,'rgb(23, 27, 25)');
  await page.getByRole('button',{name:'Modo claro'}).click();
  const light=await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor);
  assert.equal(light,'rgb(247, 247, 244)');
  await page.waitForTimeout(350);await page.screenshot({path:'/tmp/erp-settings-light.png'});
  await page.getByRole('button',{name:'Aparência Tema e contraste da interface'}).click();
  await page.getByRole('button',{name:'Escuro',exact:true}).click();
  await page.getByRole('button',{name:'Voltar às configurações'}).click();
  await page.getByRole('button',{name:'Recolher menu'}).click();
  await page.waitForTimeout(250);assert.equal(Math.round((await page.locator('aside').boundingBox()).width),68);
  await page.getByRole('button',{name:'Expandir menu'}).click();
  await nav.getByRole('button',{name:'Clínica',exact:true}).click();
  assert.equal(await nav.getByRole('button',{name:'Clínica',exact:true}).getAttribute('aria-expanded'),'true');
  await nav.getByRole('button',{name:'Agenda',exact:true}).click();
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  await page.getByRole('heading',{name:'Configurações',exact:true}).waitFor();
  console.log('PASS temas, menu recolhível, grupo, navegação e voltar');
  await page.getByRole('button',{name:/Hospital Veterinário/}).click();
  await page.getByRole('menuitem',{name:/Casa de Ração/}).hover();
  await page.getByRole('menuitem',{name:/Sede Pompeia/}).click();
  await nav.getByRole('button',{name:'Agenda',exact:true}).click();
  await page.getByText('Nenhum serviço habilitado nesta unidade').waitFor();
  assert.equal(await page.getByRole('button',{name:/Encaixar atendimento em .* às 08:00/}).first().isDisabled(),true);
  await page.getByRole('button',{name:'Configurar serviços'}).click();
  await page.getByRole('button',{name:/Módulos e integrações/}).click();
  await page.getByRole('button',{name:/Ativar segmento Banho/}).click();
  await nav.getByRole('button',{name:'Agenda',exact:true}).click();
  await page.getByRole('button',{name:/Encaixar atendimento em .* às 08:00/}).first().click();
  await page.getByRole('button',{name:'Marcar',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  const card=page.locator('[data-agenda-appointment]').first();await card.waitFor();
  assert.equal(await page.locator('[data-agenda-appointment]').count(),1);
  await page.waitForTimeout(350);await page.screenshot({path:'/tmp/erp-agenda-dark.png'});
  console.log('PASS Sede Pompeia sem falsa confirmação; habilitar serviço e marcar mostra registro imediatamente');
  await nav.getByRole('button',{name:'Configurações',exact:true}).click();
  await page.getByRole('button',{name:/Módulos e integrações/}).click();
  await page.getByRole('button',{name:/Desativar segmento Banho/}).click();
  await nav.getByRole('button',{name:'Agenda',exact:true}).click();
  await card.waitFor();assert.equal(await page.locator('[data-agenda-appointment]').count(),1);
  console.log('PASS registro existente permanece visível quando segmento é desativado');
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Abrir menu de navegação'}).click();
  await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Configurações',exact:true}).click();
  await page.getByRole('heading',{name:'Configurações',exact:true}).waitFor();
  await page.waitForTimeout(350);await page.screenshot({path:'/tmp/erp-mobile-dark.png'});
  for (const width of [390, 320, 768, 1366]) {
   await page.setViewportSize({width,height:844});await page.waitForTimeout(350);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Overflow width '+width);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS mobile sem transbordamento nem erros JS');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
