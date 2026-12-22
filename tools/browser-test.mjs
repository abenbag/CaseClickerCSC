import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createServer, preview } from 'vite';
const production=process.env.TEST_PRODUCTION==='1';
const server=process.env.TEST_URL?null:production?await preview({preview:{host:'127.0.0.1',port:5174,strictPort:true}}):
  await createServer({server:{host:'127.0.0.1',port:5174,strictPort:true}});
if(server&&!production)await server.listen();
await fs.mkdir('.tools',{recursive:true});
const dir=await fs.mkdtemp(path.resolve('.tools/browser-test-'));
await fs.mkdir(dir,{recursive:true});
const temp=path.resolve('.tools/temp');await fs.mkdir(temp,{recursive:true});
const browser=await chromium.launchPersistentContext(dir,{
  executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  downloadsPath:path.join(dir,'downloads'),
  headless:true,viewport:{width:1440,height:900},
  env:{...process.env,TEMP:temp,TMP:temp,LOCALAPPDATA:path.resolve('.tools/browser-local'),APPDATA:path.resolve('.tools/browser-roaming')},
  args:['--disable-background-networking','--disable-crash-reporter','--no-first-run']
});
try {
  const page=browser.pages()[0]||await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.TEST_URL||'http://127.0.0.1:5174/');
  await page.locator('.hero').waitFor();
  await page.screenshot({path:'.tools/terminal.png',fullPage:true});
  await page.locator('[data-action="click"]').click();
  await page.waitForFunction(()=>document.querySelector('#balance')?.textContent==='$0.01');
  await page.evaluate(()=>{const b=document.querySelector('[data-action="click"]');for(let i=0;i<139;i++)b.click();});
  await page.waitForFunction(()=>document.querySelector('#balance')?.textContent==='$1.40',{},{timeout:60000});
  await page.evaluate(()=>{const b=document.querySelector('[data-action="search"]');for(let i=0;i<100;i++)b.click();});
  await page.waitForFunction(()=>document.querySelector('#foundCount')?.textContent==='1',{},{timeout:60000});
  await page.locator('[data-action="navigate"][data-id="inventory"]').first().click();
  await page.locator('[data-action="case"]').first().click();
  await page.locator('[data-action="openCase"]').click();
  await page.locator('[data-action="skip"]').click();
  await page.locator('[data-action="inspect"]').last().click();
  await page.locator('[data-action="lock"]').click();
  await page.locator('[data-action="close"]').click();
  const second=await browser.newPage();
  await second.goto(process.env.TEST_URL||'http://127.0.0.1:5174/');
  await second.locator('[data-action="click"]').click();
  await page.waitForFunction(()=>document.querySelector('#balance')?.textContent==='$0.21');
  await second.locator('[data-action="navigate"][data-id="inventory"]').first().click();
  await second.locator('[data-action="inspect"]').first().click();
  await second.locator('[data-action="lock"]').click();
  await second.locator('[data-action="close"]').click();
  await page.locator('[data-action="inspect"]').first().click();
  assert.equal(await page.locator('[data-action="lock"]').textContent(),'Lock');
  await page.locator('[data-action="close"]').click();await second.close();
  await page.locator('[data-action="navigate"][data-id="settings"]').first().click();
  const downloadPromise=page.waitForEvent('download');
  await page.locator('[data-action="export"]').click();
  const download=await downloadPromise,savePath=path.join(dir,'export.json');
  await download.saveAs(savePath);
  await page.locator('#importFile').setInputFiles(savePath);
  await page.locator('[data-action="importConfirm"]').click();
  await page.locator('.dialog').waitFor({state:'hidden'});
  assert.equal(await page.locator('#balance').textContent(),'$0.21');
  await page.locator('[data-action="navigate"][data-id="terminal"]').first().click();
  await page.reload();await page.locator('.hero').waitFor();
  await page.locator('[data-action="navigate"][data-id="inventory"]').first().click();
  assert.equal(await page.locator('.item-card').count(),1);
  await page.locator('[data-action="inspect"]').first().click();
  assert.ok(await page.locator('[data-action="lock"]').count());
  await page.locator('[data-action="close"]').click();
  if(production) {
    await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await browser.setOffline(true);await page.reload();await page.locator('.hero').waitFor();
    await browser.setOffline(false);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('[data-action="menu"]').click();
  await page.locator('[data-action="navigate"][data-id="settings"]').first().click();
  await page.locator('#language').selectOption('ru');
  await page.locator('h1').filter({hasText:'Настройки'}).waitFor();
  if(!production) {
    await page.setViewportSize({width:1440,height:900});
    await page.goto((process.env.TEST_URL||'http://127.0.0.1:5174/')+'?dev=1');
    await page.locator('.dev-tools summary').click();
    await page.locator('[data-dev="money"]').click();
    await page.waitForFunction(()=>document.querySelector('#balance')?.textContent==='$100.00');
    if(process.env.TEST_LOAD==='1') {
      for(const n of [10000,50000,100000]) {
        await page.locator('[data-dev="reset"]').click();
        await page.waitForFunction(()=>document.querySelector('#devOutput')?.value==='Dev save reset');
        await page.locator('#devCount').fill(String(n));
        const start=Date.now();
        await page.locator('[data-dev="inventory"]').click();
        await page.waitForFunction(n=>document.querySelector('#devOutput')?.value.startsWith(n+' items'),n,{timeout:120000});
        await page.locator('[data-action="navigate"][data-id="inventory"]').first().click();
        assert.equal(await page.locator('.item-card').count(),48);
        await page.reload();await page.locator('.dev-tools').waitFor();
        await page.locator('.dev-tools summary').click();
        await page.locator('[data-action="navigate"][data-id="inventory"]').first().click();
        assert.equal(await page.locator('.item-card').count(),48);
        const loadTime=Date.now()-start;
        await page.locator('[data-action="navigate"][data-id="terminal"]').first().click();
        const clickStart=Date.now();
        await page.locator('[data-action="click"]').click();
        await page.waitForFunction(()=>document.querySelector('#balance')?.textContent==='$0.01',null,{timeout:120000});
        console.log('Browser inventory '+n+': generate, save, reload, display '+loadTime+' ms; click '+(Date.now()-clickStart)+' ms');
      }
      await page.locator('[data-dev="reset"]').click();
      await page.waitForFunction(()=>document.querySelector('#devOutput')?.value==='Dev save reset');
    }
    await page.goto(process.env.TEST_URL||'http://127.0.0.1:5174/');
    await page.locator('.hero').waitFor();
    assert.notEqual(await page.locator('#balance').textContent(),'$100.00');
  } else assert.equal(await page.locator('.dev-tools').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Browser flow passed: clicks, search, opening, inspection, lock, reload, mobile navigation, language'+(production?', offline':'')+'. No page errors.');
} finally {
  await browser.close();
  await fs.rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});
  if(server) {if(production)await new Promise(resolve=>server.httpServer.close(resolve));else await server.close();}
}
