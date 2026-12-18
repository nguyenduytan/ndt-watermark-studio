const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-gpu']});
 try{
 const p=await browser.newPage();
 await p.goto(pathToFileURL('index.html').href);
 const result=await p.evaluate(async()=>{
   const api=WatermarkStudio;await api.ready;
   let calls=0,renderer='';
   if(window.WebGL2RenderingContext){
     const proto=WebGL2RenderingContext.prototype,draw=proto.drawArrays;
     proto.drawArrays=function(...args){
       calls++;
       const ext=this.getExtension('WEBGL_debug_renderer_info');
       if(ext)renderer=this.getParameter(ext.UNMASKED_RENDERER_WEBGL);
       return draw.apply(this,args);
     };
   }
   const c=document.createElement('canvas');c.width=400;c.height=200;
   await api.load(await new Promise(ok=>c.toBlob(ok)));
   api.setLayers([{kind:'text',text:'NDT',gradient:true,size:25,alphaStroke:1,opacity:100,fill:'#ff0000',endColor:'#00ff00',outline:'#0000ff'}]);
   const counts=[];
   for(const gpu of [true,false]){
     NDT.save('gpu',gpu);
     const image=await createImageBitmap((await api.exportImage()).blob);
     const ctx=c.getContext('2d');ctx.clearRect(0,0,400,200);ctx.drawImage(image,0,0);
     const d=ctx.getImageData(0,0,400,200).data;
     let color=0,edge=0;
     for(let i=0;i<d.length;i+=4)if(d[i+3]>180){if(d[i+2]>200)edge++;else if(d[i]+d[i+1]>150)color++;}
     counts.push({color,edge});
   }
   return {calls,renderer,counts};
 });
 console.log(result);
 for(const pass of result.counts)assert(pass.color>0&&pass.edge>0);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
