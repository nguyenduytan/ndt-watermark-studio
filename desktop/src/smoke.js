(async()=>{
  const wait=async fn=>{while(!fn())await new Promise(r=>setTimeout(r,100));};
  const el=id=>document.getElementById(id);
  await WatermarkStudio.ready;
  const test={ns:'demo',key:'Temporary',value:'NDT'};
  await NDT.invoke('library',{...test,op:'save'});
  if(await NDT.invoke('library',{...test,op:'get'})!=='NDT')throw Error('SQLite');
  await NDT.invoke('library',{...test,op:'delete'});
  WatermarkStudio.setLayers([{kind:'text',text:'NDT',size:18,opacity:100}]);
  el('addFolder').click();
  await wait(()=>el('sourceSelect').length===501 && !el('exportOne').disabled);
  el('exportBtn').click();
  el('format').value='image/jpeg';
  el('destination').value='folder';
  await NDT.pickFolder();
  const field=el('folderName');
  if(!field.readOnly||field.value!==field.title||field.offsetHeight!==36)throw Error('Folder field');
  el('filename').value='{filename}-proof';
  el('exportBatch').click();
  await wait(()=>!el('exportBatch').disabled);
  const notice=document.querySelector('.notice');
  if(!notice?.querySelector('.primary') || notice.querySelector('input').value!==field.value)throw Error('Missing output action');
  const rejected=await NDT.invoke('open_output',{batch:false,expected:field.value+'-wrong'}).then(()=>false,e=>String(e).includes('changed'));
  if(!rejected)throw Error('Stale folder check');
  notice.querySelector('.line button:last-child').click();
  if(el('exportDialog').open)throw Error('Back to editor');
  el('exportBtn').click();
  const canvas=document.createElement('canvas');
  for (const [width,height,format,name] of [[640,360,'png','alpha'],[6000,4000,'jpeg','large']]) {
    canvas.width=width;
    canvas.height=height;
    if (format==='jpeg') canvas.getContext('2d').fillRect(0,0,width,height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/'+format));
    await WatermarkStudio.load(new File([blob],name+'.'+format,{type:blob.type}));
    el('format').value='image/'+format;
    el('exportOne').click();
    await wait(()=>!el('exportOne').disabled);
  }
})();
