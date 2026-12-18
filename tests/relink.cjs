const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
 const p=await browser.newPage({viewport:{width:1360,height:860}});
 p.setDefaultTimeout(7500);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await p.addInitScript(()=>{
   window.calls=[];
   window.__TAURI__={core:{invoke:async(cmd,args)=>{
     if(cmd==='folders')return {output:'C:\\Photos\\Output'};
     if(cmd==='open_output'){calls.push(args);return;}
     if(cmd==='write_output')return 'saved.png';
     if(cmd==='pick_marks')return ['red.png','blue.png'];
     if(cmd==='start_job')return [{done:4,skipped:1,errors:[],total:5},'D:\\Batch'];
     if(cmd==='job_status')return {running:false};
   }}};
 });
 await p.goto(pathToFileURL('index.html').href);
 const ready=()=>p.evaluate(()=>WatermarkStudio.ready.then(()=>true));
 await ready();
 const bytes=await p.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=c.height=80;
   const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,80,80);
   const blob=await new Promise(ok=>c.toBlob(ok));
   localStorage.setItem('wm-studio-v2',JSON.stringify({layers:[{kind:'image',name:'Logo',mediaName:'logo.png',size:40,opacity:100}]}));
   return Array.from(new Uint8Array(await blob.arrayBuffer()));
 });
 await p.reload();await ready();
 const upload=async id=>{
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click('#'+id)]);
   await picker.setFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from(bytes)});
   await p.waitForSelector('#mediaLabel[data-linked=true]');
 };
 await p.evaluate(async()=>{const c=document.createElement('canvas');await WatermarkStudio.load(await new Promise(ok=>c.toBlob(ok)));});
 await p.click('#exportBtn');await p.click('#exportBatch');
 await p.waitForSelector('.notice[data-error=true]');
 assert.match(await p.innerText('.notice'),/logo.png/);
 await p.keyboard.press('Escape');
 await upload('addImage');
 async function check(){
   const result=await p.evaluate(async()=>{
     const api=WatermarkStudio;
     const canvas=document.createElement('canvas');canvas.width=canvas.height=200;
     const ctx=canvas.getContext('2d');
     await api.load(await new Promise(ok=>canvas.toBlob(ok)));
     const out=await api.exportImage();
     ctx.drawImage(await createImageBitmap(out.blob),0,0);
     return [api.getState().layers.length,api.getState().layers[0].size,...ctx.getImageData(100,100,1,1).data];
   });
   assert.deepEqual(result,[1,40,255,0,0,255]);
 }
 await check();await p.evaluate(()=>NDT.save('locale','vi'));await p.waitForTimeout(500);
 await p.reload();await ready();await check();
 assert.equal(await p.innerText('#replaceMedia'),'Thay file');
 await p.click('#exportBtn');await p.click('#exportOne');
 await p.click('.notice .primary');
 assert.deepEqual(await p.evaluate(()=>calls),[{batch:false,expected:'C:\\Photos\\Output'}]);
 assert.match(await p.innerText('.notice'),/Mở thư mục đích/);
 await p.screenshot({path:'dist/complete.png'});
 await p.click('.notice .line button:last-child');
 assert.equal(await p.isVisible('#exportDialog'),false);
 await p.click('#jobs');await p.selectOption('#jobKind','video');await p.click('#pickMarks');
 assert.equal(await p.locator('.timeRange:visible').count(),2);
 await p.fill('#trackList fieldset:nth-child(2) input[name=start]','1.25');
 assert.equal(await p.evaluate(()=>NDT.tracks()[1].start),1.25);
 await p.click('#startNative');await p.click('.notice .primary');
 assert.deepEqual(await p.evaluate(()=>calls[1]),{batch:true,expected:'D:\\Batch'});
 await p.click('.notice .line button:last-child');
 assert.equal(await p.isVisible('#batchDialog'),false);
 await p.evaluate(()=>WatermarkStudio.reset());await p.reload();await ready();
 assert.equal(await p.evaluate(()=>WatermarkStudio.getState().layers.some(l=>l.kind==='image')),false);
 assert.deepEqual(errors,[]);
 console.log('Relink, restored logo pixels, editor and batch destinations, reset OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
