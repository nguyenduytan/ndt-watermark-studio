const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try {
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(5500);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await p.goto(pathToFileURL('demo.html').href);
 await p.waitForSelector('#strip img');
 await p.waitForTimeout(400);
 await p.screenshot({path:'dist/preview.png'});
 console.log(await p.evaluate(()=>[document.body.scrollWidth,document.querySelector('#preview').width,typeof showDirectoryPicker]));
 await p.click('#theme');
 await p.screenshot({path:'dist/light.png'});
 await p.setViewportSize({width:390,height:844});
 await p.screenshot({path:'dist/mobile.png'});
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),390);
 await p.setViewportSize({width:1440,height:900});
 await p.click('#tab2');
 await p.click('#swatches button:nth-child(3)');
 await p.click('#exportBtn');
 await p.screenshot({path:'dist/export.png'});
 await p.selectOption('#destination','download');
 await p.fill('#filename','NDT_{index:04}');
 for(const id of ['exportOne','exportBatch']){
 const [d]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
 console.log(d.suggestedFilename());
 assert.equal(d.suggestedFilename(),id==='exportOne'?'NDT_0001.jpg':'watermark-proofs.zip');
 }
 // OPFS is unavailable on file://. Serve the same assets in an intercepted secure origin.
 await p.route('https://studio.test/**',r=>{
   const file=new URL(r.request().url()).pathname.slice(1);
   return /^[a-z-]+\.(js|html|css)$/.test(file) ? r.fulfill({path:file}) : r.abort();
 });
 await p.goto('https://studio.test/index.html?demo');
 await p.waitForSelector('#strip img');
 await p.click('#exportBtn');
 await p.fill('#filename','NDT_{index:04}');
 await p.evaluate(async()=>{
 const root=await navigator.storage.getDirectory();
 const dir=await root.getDirectoryHandle('demo-test',{create:true});
 window.showDirectoryPicker=async()=>dir;
 await dir.getFileHandle('NDT_0001.jpg',{create:true});
 });
 await p.selectOption('#destination','folder');
 await p.click('#exportBatch');
 await p.waitForFunction(()=>document.getElementById('status').textContent.includes('Saved 5'));
 const names=await p.evaluate(async()=>Array.fromAsync((await showDirectoryPicker()).keys()));
 console.log(names);
 assert.equal(names.length,6);
 assert(names.includes('NDT_0001 (2).jpg'));
 await p.goto('https://studio.test/index.html');
 await p.evaluate(async()=>{
   await WatermarkStudio.ready;
   const pic=document.createElement('canvas');
   const blob=await new Promise(resolve=>pic.toBlob(resolve));
   await WatermarkStudio.loadMany(Array(501).fill(new File([blob],'test.png',{type:'image/png'})));
 });
 assert.equal(await p.locator('#strip button').count(),501);
 const result=await p.evaluate(async()=>{
   WatermarkStudio.setLayers([{kind:'text',text:'NDT',glow:true}]);
   const batch=await WatermarkStudio.exportBatch();
   return [batch.count,batch.blob.size];
 });
 console.log('Batch',result);
 assert.equal(result[0],501);
 assert(result[1]>0);
 await p.route('https://studio.test/config.js*',r=>r.fulfill({
   contentType:'application/javascript',
   body:require('fs').readFileSync('config.js','utf8').replace("'personal'","'public'")
 }));
 await p.evaluate(()=>localStorage.setItem('ndt.limits',JSON.stringify({sources:10})));
 await p.reload();
 await p.waitForFunction(()=>window.WatermarkStudio);
 assert(await p.locator('#settingsBtn').isHidden());
 assert.equal(await p.evaluate(()=>WatermarkStudio.getState().limits.sources),5000);
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
