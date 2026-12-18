// Browser and desktop share the same library record format.
NDT.library = function(editor,vi){
  const {state,selected,recipeProps,openAsset,sanitizeLayer,report,setLayers,attach}=editor;
  const $=id=>document.getElementById(id);
  const t=(en,vn)=>vi?vn:en;
  let db;
  async function storage(op,key='',value=''){
    const ns=NDT.demo?'demo':'studio';
    if(NDT.invoke)return NDT.invoke('library',{op,key,value,ns});
    db??=new Promise((ok,no)=>{
      const r=indexedDB.open('ndt-library',1);
      r.onupgradeneeded=()=>{r.result.createObjectStore('studio');r.result.createObjectStore('demo');};
      r.onerror=()=>no(r.error);r.onsuccess=()=>ok(r.result);
    });
    const conn=await db;
    return new Promise((ok,no)=>{
      const tx=conn.transaction(ns,op==='list'||op==='get'?'readonly':'readwrite');
      const store=tx.objectStore(ns);
      const req=op==='list'?store.getAllKeys():op==='save'?store.put(value,key):op==='get'?store.get(key):store.delete(key);
      tx.oncomplete=()=>ok(req.result);tx.onabort=()=>no(tx.error);
    });
  }
  const dialog=document.createElement('dialog');
  dialog.id='library';
  dialog.innerHTML='<form method="dialog"><button class="close" aria-label="Close">×</button></form><h2>'+t('Studio library','Thư viện')+'</h2>'+
    '<label>'+t('Save as','Lưu dưới dạng')+'<select id="recordType"><option value="Project">'+t('Project · layers, assets & export name','Dự án · lớp, tài nguyên và tên xuất')+'</option><option value="Brand">'+t('Brand kit · logo and text stack','Bộ thương hiệu · logo và chữ')+'</option><option value="Preset">'+t('Preset · layer stack','Mẫu · các lớp')+'</option><option value="Asset">'+t('Asset · selected layer','Tài nguyên · lớp đang chọn')+'</option></select></label>'+
    '<div class="line"><input id="recordName" maxlength="70" placeholder="'+t('Name','Tên')+'"><button class="primary" id="saveRecord">'+t('Save','Lưu')+'</button></div><p id="libStatus" role="status"></p><div id="records"></div>';
  document.body.append(dialog);
  $('records').insertAdjacentHTML('beforebegin','<button id="openProject">'+t('Open .ndtwm','Mở .ndtwm')+'</button><input id="projectFile" type="file" hidden accept=".ndtwm">');
  $('openProject').onclick=()=>$('projectFile').click();
  $('projectFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{
      if(file.size>36*1024*1024)throw Error('36 MiB limit');
      const record=JSON.parse(await file.text());
      if(record.schema!=='ndt/1')throw Error('Unknown format');
      await load(file.name,record);
    }catch(e){error(e);}
  };
  const error=e=>$('libStatus').textContent=String(e.message||e);
  const toURL=file=>new Promise((ok,no)=>{
    const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(file);
  });
  async function load(key,imported){
    if(state.busy)return;
    const rec=imported||JSON.parse(await storage('get',key));
    if(!['Project','Brand','Preset','Asset'].includes(rec.type)||!Array.isArray(rec.layers)||!rec.layers.length)throw Error('Invalid record');
    const asset=rec.type==='Asset';
    if(rec.layers.length+(asset?state.layers.length:0)>NDT.limits.layers)throw Error('Layer limit');
    const next=[];
    try{
      for(const raw of rec.layers){
        const layer=sanitizeLayer(raw);
        if(raw.data){
          if(!['image','video'].includes(layer.kind)||!raw.data.startsWith('data:'+layer.kind+'/'))throw Error('Invalid media');
          const bin=atob(raw.data.split(',')[1]);
          const file=new File([Uint8Array.from(bin,c=>c.charCodeAt(0))],layer.mediaName,{type:raw.data.slice(5,raw.data.indexOf(';'))});
          const media=await openAsset(file,layer.kind);
          Object.assign(layer,{asset:media,source:media.el,file});
        }
        next.push(layer);
      }
    }catch(e){next.forEach(l=>l.asset?.close());throw e;}
    if(asset){
      state.layers.push(...next);state.selected=next[0].id;
      editor.refreshLayers();editor.refreshInspector();editor.paint();
    }else{
      if(rec.type==='Project'){
        for(const id of ['client','project','filename'])$(id).value=String(rec[id]||'').slice(0,256);
        for(const id of ['format','edge','quality']){
          const el=$(id);
          if(typeof rec[id]!=='string'||(el.options&&![...el.options].some(o=>o.value===rec[id])))continue;
          el.value=rec[id];el.dispatchEvent(new Event(id==='quality'?'input':'change'));
        }
      }
      setLayers(next);
    }
    dialog.close();report(key);
  }
  const favorites=new Set(NDT.read('stars',[]));
  const tools=document.createElement('section');tools.id='assetTools';
  $('records').before(tools);
  tools.innerHTML='<input id="assetSearch" type="search" placeholder="'+t('Search library','Tìm trong thư viện')+'"><div class="line"><button id="imagesIn">+ '+t('Images','Ảnh')+'</button><button id="albumIn">+ '+t('Folder','Thư mục')+'</button><button id="stars">★</button><button id="repair"></button></div><input type="file" hidden multiple accept="image/*" id="assetsIn"><input type="file" multiple hidden webkitdirectory id="assetFolder">';
  const missing=()=>state.layers.filter(l=>l.kind!=='text'&&!l.source);
  let onlyStars=false,repair=false,version=0;
  function count(){
    $('repair').textContent=t('Relink','Liên kết lại')+' ('+missing().length+')';
    $('repair').disabled=!missing().length||state.busy;
  }
  $('imagesIn').onclick=()=>{repair=false;$('assetsIn').click();};
  $('albumIn').onclick=()=>{repair=false;$('assetFolder').click();};
  $('repair').onclick=()=>{repair=true;$('assetFolder').click();};
  $('stars').title=t('Favorites','Yêu thích');
  $('stars').onclick=()=>{onlyStars=!onlyStars;$('stars').setAttribute('aria-pressed',String(onlyStars));list().catch(error);};
  $('assetSearch').oninput=()=>list().catch(error);
  $('assetsIn').onchange=$('assetFolder').onchange=async e=>{
    const files=Array.from(e.target.files);e.target.value='';
    if(!files.length||state.busy)return;
    const fixing=repair;
    try{
      let n=0;
      if(fixing){
        for(const layer of missing()){
          const found=files.filter(f=>f.name===layer.mediaName);
          if(found.length!==1)continue;
          await attach(found[0],{kind:layer.kind,id:layer.id});n++;
        }
        $('libStatus').textContent=n+t(' relinked · ',' đã nối · ')+missing().length+t(' missing or ambiguous',' thiếu hoặc trùng tên');
      }else{
        const keys=new Set(await storage('list'));
        for(const f of files){
          const key='Asset / '+f.name;
          if(!f.type.startsWith('image/')||keys.has(key)||f.size>24*1024*1024)continue;
          try{(await openAsset(f,'image')).close();}catch{continue;}
          const raw={kind:'image',name:f.name.slice(0,60),mediaName:f.name,data:await toURL(f)};
          await storage('save',key,JSON.stringify({type:'Asset',layers:[raw]}));
          keys.add(key);n++;$('libStatus').textContent=n+' / '+files.length;
        }
        $('libStatus').textContent=n+t(' added · ',' đã thêm · ')+(files.length-n)+t(' skipped',' bỏ qua');
      }
    }catch(e){error(e);}
    finally{list().catch(error);}
  };
  async function list(){
    const id=++version;count();
    const keys=await storage('list');
    if(id!==version)return;
    const term=$('assetSearch').value.toLowerCase();
    $('records').replaceChildren();
    for(const key of keys){
      if(!key.toLowerCase().includes(term)||(onlyStars&&!favorites.has(key)))continue;
      const row=document.createElement('div');row.className='line';
      const open=document.createElement('button');open.textContent=key;
      open.onclick=()=>load(key).catch(error);
      const remove=document.createElement('button');remove.textContent='×';remove.className='danger';remove.title=t('Delete','Xóa');
      remove.onclick=async()=>{if(confirm(t('Delete ','Xóa ')+key+'?')){await storage('delete',key);await list();}};
      const save=document.createElement('button');save.textContent='↓ .ndtwm';
      save.title=t('Download with layer media','Tải kèm tư liệu trên lớp');
      save.onclick=async()=>{
        try{
          const rec=JSON.parse(await storage('get',key));
          const file=new Blob([JSON.stringify({...rec,schema:'ndt/1'})],{type:'application/octet-stream'});
          editor.download(file,key.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.ndtwm');
        }catch(e){error(e);}
      };
      const star=document.createElement('button');star.className='favorite';star.textContent='★';star.title=t('Favorite','Yêu thích');
      star.setAttribute('aria-pressed',String(favorites.has(key)));
      star.onclick=()=>{if(favorites.has(key))favorites.delete(key);else favorites.add(key);NDT.save('stars',[...favorites]);list().catch(error);};
      if(key.startsWith('Asset / ')){
        const img=document.createElement('img');img.className='assetPreview';img.alt='';img.loading='lazy';
        row.append(img);open.className='assetName';
        const observer=new IntersectionObserver(async entries=>{
          if(!entries[0].isIntersecting)return;
          observer.disconnect();
          try{
            const raw=JSON.parse(await storage('get',key)).layers[0];
            if(raw.data?.startsWith('data:image/')){
              img.src=raw.data;
              if(selected()?.kind==='image'){
                const replace=document.createElement('button');replace.textContent='↺';replace.title=t('Replace selected logo','Thay logo đang chọn');
                replace.onclick=async()=>{
                  try{
                    const file=new File([Uint8Array.from(atob(raw.data.split(',')[1]),c=>c.charCodeAt(0))],raw.mediaName,{type:raw.data.slice(5,raw.data.indexOf(';'))});
                    await attach(file,{kind:'image',id:selected().id});dialog.close();
                  }catch(e){error(e);}
                };
                row.insertBefore(replace,save);
              }
            }else img.remove();
          }catch{img.remove();}
        });
        observer.observe(img);
      }
      row.append(open,save,star,remove);$('records').append(row);
    }
  }
  $('saveRecord').onclick=async()=>{
    try{
      const type=$('recordType').value,name=$('recordName').value.trim();
      if(!name)throw Error(t('Enter a name.','Nhập tên để lưu.'));
      const key=type+' / '+name;
      const layers=type==='Asset'?[selected()].filter(Boolean):state.layers;
      if(!layers.length)throw Error(t('Add a layer first.','Hãy thêm lớp trước.'));
      if(layers.reduce((n,l)=>n+(l.file?.size||0),0)>24*1024*1024)throw Error('24 MiB media limit');
      if((await storage('list')).includes(key)&&!confirm(t('Replace ','Thay thế ')+key+'?'))return;
      const rec={type,layers:[]};
      if(type==='Project')for(const id of ['client','project','filename','format','edge','quality'])rec[id]=$(id).value;
      for(const l of layers){
        const raw=Object.fromEntries(recipeProps.map(k=>[k,l[k]]));
        if(l.file)raw.data=await toURL(l.file);
        rec.layers.push(raw);
      }
      await storage('save',key,JSON.stringify(rec));await list();$('libStatus').textContent=t('Saved locally','Đã lưu trên máy');
    }catch(e){error(e);}
  };
  return ()=>{dialog.showModal();$('libStatus').textContent=t('Original photos and videos stay outside the library.','Không lưu ảnh và video nguồn vào thư viện.');list().catch(error);};
};
