// Run from the repository root with Playwright and desktop Edge/Chrome.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  for (const channel of process.env.CHROME_PATH ? ['chromium'] : ['msedge','chrome']) {
    const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel});
    try {
      const p = await browser.newPage();
      p.setDefaultTimeout(8000);
      await p.goto(pathToFileURL('index.html').href + '?demo');
      await p.waitForSelector('#strip img');
      await p.click('#exportBtn');
      assert.equal(await p.evaluate(() => typeof window.showDirectoryPicker), 'function');
      assert(await p.isVisible('#chooseFolder'));
      console.log(channel, 'file:// picker available');
      await p.evaluate(() => {
        window.saved = [];
        window.showDirectoryPicker = async () => ({
          name:'Test folder',
          keys:async function*(){ yield 'Afterglow-proof.jpg'; },
          getFileHandle:async (name,options) => {
            if(!options?.create)throw new DOMException('New','NotFoundError');
            return {
            createWritable:async () => ({
              write:async blob => { if (!blob.size) throw Error('empty output'); },
              close:async () => window.saved.push(name)
            })
          }; }
        });
      });
      await p.click('#chooseFolder');
      assert.equal(await p.inputValue('#folderName'),'Test folder');
      await p.evaluate(() => {window.showDirectoryPicker=async()=>{throw new DOMException('Canceled','AbortError');};});
      await p.click('#chooseFolder');
      assert.equal(await p.inputValue('#folderName'),'Test folder');
      await p.click('#exportBatch');
      await p.waitForFunction(()=>window.saved.length===5);
      assert.equal(await p.evaluate(()=>saved[0]),'Afterglow-proof (2).jpg');
      await p.addInitScript(()=>{ window.showDirectoryPicker=undefined; });
      await p.reload();
      await p.click('#exportBtn');
      assert.match(await p.textContent('#folderHint'),/Start NDT.cmd/);
      assert.equal(await p.inputValue('#destination'),'download');
      console.log(channel, 'mock folder, cancel, batch, duplicate and fallback passed');
    } finally { await browser.close(); }
  }
})().catch(error=>{ console.error(error);process.exitCode=1; });
