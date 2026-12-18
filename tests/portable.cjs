const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try {
 const p=await b.newPage();
 p.setDefaultTimeout(8000);
 await p.goto(pathToFileURL('index.html').href);
 await p.evaluate(()=>WatermarkStudio.ready.then(()=>true));
 const dir=fs.mkdtempSync('dist/fixture-');
 fs.mkdirSync(path.join(dir,'Album'));
 const photo=await p.screenshot({clip:{x:0,y:0,width:200,height:100}});
 fs.writeFileSync(path.join(dir,'Album','photo.png'),photo);
 await p.check('#recursive');
 await p.setInputFiles('#webFolder',path.resolve(dir));
 await p.waitForFunction(()=>document.querySelector('#sourceSelect').length===1 && !document.querySelector('#exportOne').disabled);
 await p.evaluate(()=>WatermarkStudio.setLayers([{kind:'text',text:'NDT TEST'}]));
 await p.click('#libraryBtn');
 await p.fill('#recordName','Portable');
 await p.click('#saveRecord');
 const [record]=await Promise.all([p.waitForEvent('download'),p.click('#records button:nth-child(2)')]);
 await p.evaluate(()=>WatermarkStudio.setLayers([{kind:'text',text:'OTHER'}]));
 await p.setInputFiles('#projectFile',{name:'test.ndtwm',mimeType:'application/octet-stream',buffer:fs.readFileSync(await record.path())});
 await p.waitForFunction(()=>WatermarkStudio.getState().layers[0].text==='NDT TEST');
 await p.click('#exportBtn');
 await p.selectOption('#destination','download');
 const [zip]=await Promise.all([p.waitForEvent('download'),p.click('#exportBatch')]);
 assert(fs.readFileSync(await zip.path()).includes('Album/photo-proof.'));
 console.log('Project round trip and nested ZIP OK');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
