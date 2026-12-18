const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('fs'),path=require('path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(7000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 await p.goto(pathToFileURL('index.html').href);
 await p.evaluate(()=>WatermarkStudio.ready.then(()=>true));
 const tags=await p.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=72;c.height=48;
   const jpg=await new Promise(ok=>c.toBlob(ok,'image/jpeg'));
   const app1=Uint8Array.of(255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,15,1,2,0,4,0,0,0,78,68,84,0,0,0,0,0);
   await WatermarkStudio.load(new File([jpg.slice(0,2),app1,jpg.slice(2)],'img.jpg',{type:'image/jpeg'}));
   const original=WMRender.draw;
   let result;
   WMRender.draw=(ctx,b,l,time,vars)=>{result=WMRender.expand('{camera}/{width}/{height}/{extension}',vars);original(ctx,b,l,time,vars);};
   try{await WatermarkStudio.exportImage();return result;}finally{WMRender.draw=original;}
 });
 assert.equal(tags,'NDT/72/48/jpg');
 const image=await p.screenshot({clip:{x:0,y:0,width:400,height:240}});
 const dir=fs.mkdtempSync('dist/album-');fs.writeFileSync(path.join(dir,'brand.png'),image);
 await p.evaluate(async input=>{
   const api=WatermarkStudio;
   await api.loadMany(['A.png','B.png'].map(n=>new File([Uint8Array.from(input)],n,{type:'image/png'})));
   api.setLayers([{kind:'image',mediaName:'brand.png'}]);
 },Array.from(image));
 await p.click('#libraryBtn');
 const [repair]=await Promise.all([p.waitForEvent('filechooser'),p.click('#repair')]);
 await repair.setFiles(path.resolve(dir));
 await p.waitForFunction(()=>WatermarkStudio.getState().layers[0].linked);
 const [add]=await Promise.all([p.waitForEvent('filechooser'),p.click('#imagesIn')]);
 await add.setFiles({name:'brand.png',mimeType:'image/png',buffer:image});
 await p.waitForSelector('#records img[src]');
 await p.click('#records .favorite');await p.click('#stars');
 await p.waitForSelector('#records img[src]');
 await p.keyboard.press('Escape');
 await p.click('#larger');await p.click('#guides');
 assert(await p.isVisible('#crosshair'));
 await p.keyboard.press('Control+0');
 assert.equal(await p.textContent('#fit'),'Fit');
 await p.evaluate(()=>{
   WatermarkStudio.setLayers([{kind:'text',text:'{client} {width} {height}',adaptive:true}]);
   window.writes=[];window.attempt=0;
   NDT.destination=async()=>async (blob,name)=>{
     if(!attempt++)throw Error('Test write failure');
     writes.push(name);return name.split('/').at(-1);
   };
 });
 await p.keyboard.press('Control+e');
 await p.selectOption('#profile','0');
 await p.click('#variants summary');
 await p.check('#extras input[value="3"]');
 await p.setInputFiles('#csvInput',{name:'a.csv',mimeType:'text/csv',buffer:Buffer.from('client,other\n"Tran, A",1\nBob,2\n')});
 await p.waitForFunction(()=>document.querySelector('#recipients').value==='Tran, A\nBob');
 await p.click('#exportBatch');
 await p.waitForSelector('#retry:visible');
 assert.equal(await p.evaluate(()=>writes.length),7);
 await p.click('#retry');await p.waitForFunction(()=>writes.length===8&&!WatermarkStudio.getState().busy);
 assert.equal(await p.evaluate(()=>writes.filter(n=>n.startsWith('4-PNG/')).length),4);
 assert.equal(await p.isVisible('#retry'),false);
 const [csv]=await Promise.all([p.waitForEvent('download'),p.click('#csvSave')]);
 const contents=fs.readFileSync(await csv.path(),'utf8');
 assert.equal(contents.split('\n').length,9);assert(!contents.includes('"error"'));
 console.log('Asset repair, favorites, zoom, CSV recipients, multi-output, retry and report OK');
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
