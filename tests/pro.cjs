const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try {
 const p=await browser.newPage();
 p.setDefaultTimeout(5500);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
 for (const [theme,locale,width,height] of [['dark','en',1440,900],['light','vi',1360,860],['dark','vi',940,660],['light','en',390,844]]){
 await p.setViewportSize({width,height});
 await p.goto(pathToFileURL('index.html').href+'?demo');
 await p.evaluate(([theme,locale])=>{NDT.save('theme',theme);NDT.save('locale',locale);},[theme,locale]);
 await p.reload();
 await p.waitForSelector('#strip img');
 await p.waitForTimeout(500);
 const name=width+'-'+theme;
 await p.screenshot({path:'dist/'+name+'.png'});
 for(const id of ['tab0','tab1','tab2','tab3','exportBtn']){
 await p.click('#'+id);
 if(id==='exportBtn'){
   const path=String.raw`C:\Users\Example\AppData\Local\Temp\ndt-smoke-49328\out\NDT Watermarked`;
   await p.evaluate(value=>{window.showDirectoryPicker=async()=>({name:value})},path);
   await p.selectOption('#destination','folder');
   await p.click('#chooseFolder');
   assert.equal(await p.inputValue('#folderName'),path);
   assert(await p.evaluate(()=>{
     const input=document.getElementById('folderName'),button=document.getElementById('chooseFolder');
     const a=input.getBoundingClientRect(),b=button.getBoundingClientRect();
     return input.readOnly && a.right<=b.left && a.height===36 && Math.abs(a.y-b.y)<1 && input.title===input.value;
   }));
 }
 const issues=await p.evaluate(()=>[...document.querySelectorAll('button,label,.top,.stack,.stage,.tabs,footer,.pair,.fieldGrid,.stagebar,.queueBar')].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2 && !e.matches('.pick,.sr')).map(e=>[e.id||e.className||e.textContent.slice(0,15),e.clientWidth,e.scrollWidth]));
 if(issues.length)console.log(name,id,issues.slice(0,6));
 if(width===1440&&id==='tab2')await p.screenshot({path:'dist/effects.png'});
 if(width===1360&&id==='exportBtn')await p.screenshot({path:'dist/export.png'});
 }
 await p.keyboard.press('Escape');
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
 }
 await p.setViewportSize({width:1440,height:900});
 await p.click('#tab2');
 await p.check('#fx-gradient');
 await p.check('#fx-glow2');await p.check('#shadow');
 await p.fill('#fx-alphaStroke','0.3');
 await p.click('#libraryBtn');await p.fill('#recordName','Test');await p.click('#saveRecord');
 await p.waitForSelector('#records button');await p.click('#records button');
 await p.click('.qr summary');await p.fill('#qrText','NDT Studio');await p.click('#addQR');
 await p.waitForFunction(()=>WatermarkStudio.getState().layers.length===3);
 await p.click('#proofGrid');await p.waitForSelector('.contact canvas');
 await p.keyboard.press('Escape');
 await p.waitForTimeout(400);await p.click('#undo');await p.waitForFunction(()=>WatermarkStudio.getState().layers.length===2);
 await p.click('#redo');await p.waitForFunction(()=>WatermarkStudio.getState().layers.length===3);
 const result=await p.evaluate(async()=>{
   const api=WatermarkStudio;
   async function photo(animation){
     api.setLayers([{kind:'text',text:'VISIBLE',size:24,animation}]);
     return (await api.exportImage()).blob.arrayBuffer();
   }
   const a=new Uint8Array(await photo('none')),b=new Uint8Array(await photo('fade'));
   document.getElementById('pin').click();
   api.setLayers([{kind:'text',text:'{client}'}]);
   let error='';
   try{await api.exportBatch({recipients:['A','B']});}catch(e){error=e.message;}
   return [a.length===b.length&&a.every((v,i)=>v===b[i]),error];
 });
 assert.equal(result[0],true);assert.match(result[1],/visible/);
 assert.deepEqual(errors,[]);console.log('pro ok');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
