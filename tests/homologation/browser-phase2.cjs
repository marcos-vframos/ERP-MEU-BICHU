// Demo-only browser checks. No real customer records or external writes.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.ERP_QA_CHROMIUM,headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1366,height:900}});page.setDefaultTimeout(10000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.ERP_QA_DEMO_URL||'http://localhost:5173/demo');
 const nav=page.getByRole('navigation',{name:'Navegação principal'});
 await nav.getByRole('button',{name:'Financeiro',exact:true}).click();
 await page.getByRole('heading',{name:'Financeiro',exact:true}).waitFor();
 await page.getByText('Contas a Receber',{exact:true}).first().waitFor();
 await page.getByRole('button',{name:/Hospital Veterinário/}).click();
 await page.getByRole('menuitem',{name:/Casa de Ração/}).hover();
 await page.getByRole('menuitem',{name:/Sede Pompeia/}).click();
 await nav.getByRole('button',{name:'Financeiro',exact:true}).click();
 await page.getByRole('heading',{name:'Financeiro',exact:true}).waitFor();
 await nav.getByRole('button',{name:'Estoque',exact:true}).waitFor();
 console.log('PASS Financeiro e Estoque no varejo e Financeiro na clínica');
 await nav.getByRole('button',{name:/Tutores e Pets|Tutores & Pets/}).click();
 await page.getByRole('button',{name:'Novo tutor e pet'}).click();
 await page.locator('#form-tutor-name').fill('Tutor Fictício Fase Dois');
 await page.locator('#form-tutor-phone').fill('19999990991');
 async function pet(name){
 await page.locator('#form-pet-name').fill(name);
 await page.locator('#form-pet-breed').fill('SRD');
 await page.locator('#form-pet-birth').fill('2021-01-01');
 await page.locator('#form-pet-weight').fill('10');
 await page.getByRole('button',{name:'Salvar cadastro'}).click();
 await page.getByRole('dialog').waitFor({state:'hidden'});
 await page.getByRole('img',{name:'Foto de '+name,exact:true}).waitFor();
 }
 await pet('Animal Fictício Um');
 await page.getByRole('button',{name:'Novo animal'}).click();
 await pet('Animal Fictício Dois');
 await page.getByRole('img',{name:'Foto de Animal Fictício Um',exact:true}).waitFor();
 await page.getByRole('textbox',{name:'Buscar tutor por nome, telefone ou pet'}).fill('Animal Fictício Dois');
 await page.getByText('Tutor Fictício Fase Dois',{exact:true}).first().waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS tutor, dois animais, busca pelo pet e ausência de erros JS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
