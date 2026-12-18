(() => {
  const $ = id => document.getElementById(id);
  const q = selector => document.querySelector(selector);
  const panel = $('exportDialog');
  panel.insertBefore($('exportPanel'), $('exportStatus'));
  q('.close').onclick = () => panel.close();
  const proof = document.createElement('details');
  proof.innerHTML = '<summary>Personalize proofs</summary>';
  proof.append(q('.proofcard'));
  q('.stack').append(proof);
  if (NDT.demo) {
    $('demoLink').href = 'index.html';
    $('demoLink').textContent = 'Exit demo';
  }
  document.documentElement.dataset.theme = NDT.read('theme','dark');
  $('theme').onclick = () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    NDT.save('theme', root.dataset.theme);
  };
  $('settingsBtn').hidden = !NDT.editable;
  $('settingsBtn').onclick = () => $('settingsDialog').showModal();
  $('cancelSettings').onclick = () => $('settingsDialog').close();
  const labels = {sources:'Source files',outputs:'Batch outputs',layers:'Layers',zipMiB:'ZIP size (MiB)'};
  for (const [key, value] of Object.entries(NDT.limits)) {
    const label = document.createElement('label');
    label.textContent = labels[key];
    const input = document.createElement('input');
    Object.assign(input,{name:key,type:'number',min:key==='layers'?2:1,max:NDT_CONFIG.limits[key],value,required:true});
    label.append(input); $('limitFields').append(label);
  }
  $('preferences').onsubmit = e => {
    e.preventDefault();
    const limits = {};
    for (const [key,value] of new FormData(e.target)) limits[key] = +value;
    if (NDT.save('limits',limits)) location.reload();
    else alert('Storage unavailable. Allow site storage and retry.');
  };
  const supportsFolder = NDT_CONFIG.folderExport && (NDT.invoke || typeof window.showDirectoryPicker === 'function');
  $('destination').options[1].disabled = !supportsFolder;
  if (!NDT_CONFIG.folderExport) $('destination').options[1].hidden = true;
  if (!supportsFolder && NDT_CONFIG.folderExport) {
    $('folderHint').hidden = false;
    $('folderHint').textContent = 'This browser cannot write directly to a folder. ' +
      (location.protocol === 'file:' ?
        'On Windows, open Start NDT.cmd from the extracted folder, or open this HTML file in desktop Edge or Chrome.' :
        'Open this page directly in desktop Edge or Chrome over HTTPS.') +
      ' To keep your current work here, download the ZIP and extract it to your destination.';
  }
  $('chooseFolder').onclick = async () => {
    $('exportStatus').textContent = '';
    NDT.dismissToast();
    try { await NDT.pickFolder(); }
    catch (err) {
      $('exportStatus').textContent = err.name === 'AbortError' ?
        'Selection canceled. Folder unchanged.' : 'Cannot access folder. Try another folder or choose Download / ZIP.';
      if(document.documentElement.lang==='vi')$('exportStatus').textContent=err.name==='AbortError'?'Đã hủy chọn. Thư mục vẫn giữ nguyên.':'Không truy cập được thư mục. Hãy chọn thư mục khác hoặc tải ZIP.';
      NDT.toast($('exportStatus').textContent,{error:err.name!=='AbortError'});
    }
  };
  $('destination').value = supportsFolder ? NDT.read('destination','folder') : 'download';
  $('filename').value = NDT.read('pattern',NDT_CONFIG.filename);
  function updateExport() {
    const folder = $('destination').value === 'folder';
    $('folderRow').hidden = !folder;
    $('exportOne').textContent = folder ? 'Save current to folder…' : 'Download current';
    $('exportBatch').textContent = folder ? 'Save all photos to folder…' : 'Download photo ZIP';
    const ext = $('format').value.split('/')[1]?.split(';')[0]?.replace('jpeg','jpg') || 'png';
    $('exampleName').textContent = NDT.filename($('filename').value || NDT_CONFIG.filename,
      $('sourceSelect').selectedOptions[0]?.text || 'Photo.jpg',ext,1,$('client').value);
  }
  $('exportBtn').onclick = () => { updateExport(); $('exportStatus').textContent=''; panel.showModal(); };
  $('exportSettings').addEventListener('input', updateExport);
  $('filename').onchange = () => NDT.save('pattern',$('filename').value || NDT_CONFIG.filename);
  $('destination').onchange = () => NDT.save('destination',$('destination').value);

  const strip = document.createElement('div');
  strip.id='strip';
  q('.stage').append(strip);
  const thumbs = new WeakMap();
  const observer = new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const file = thumbs.get(target);
      if (!file) continue;
      if (isIntersecting && !target.src && file.native) {
        const ticket = {};
        target.ticket = ticket;
        file.load().then(blob=>{
          if (target.ticket===ticket && target.isConnected) target.src=URL.createObjectURL(blob);
        }).catch(()=>{target.alt='Unavailable';});
      }
      else if (isIntersecting && !target.src) target.src=URL.createObjectURL(file);
      else if (!isIntersecting && target.src) {
        URL.revokeObjectURL(target.src); target.removeAttribute('src');
      }
      if (!isIntersecting) target.ticket = null;
    }
  },{root:strip});
  let lastFirst, lastCount;
  NDT.queue = (sources,current) => {
    if (lastFirst!==sources[0] || lastCount!==sources.length) {
      lastFirst=sources[0];lastCount=sources.length;
      observer.disconnect();
      strip.querySelectorAll('img[src]').forEach(img=>URL.revokeObjectURL(img.src));
      strip.replaceChildren();
      sources.forEach(({file,kind},i)=>{
        const btn=document.createElement('button');
        btn.title=file.name;btn.setAttribute('aria-label',file.name);
        if(kind==='image'){
          const img=new Image();img.alt='';thumbs.set(img,file);btn.append(img);observer.observe(img);
        } else btn.textContent='▶ '+(i+1);
        btn.onclick=()=>{ $('sourceSelect').value=i; $('sourceSelect').dispatchEvent(new Event('change')); };
        strip.append(btn);
      });
    }
    strip.querySelector('[aria-current]')?.removeAttribute('aria-current');
    strip.children[current]?.setAttribute('aria-current','true');
  };
  const swatches=['#ffffff','#ffc27a','#ff668b','#ac78ff','#648aff','#58e3ff','#55e3bc'];
  for(const color of swatches){
    const b=document.createElement('button'); b.style.background=color;
    b.title='Glow '+color;b.setAttribute('aria-label',b.title);
    b.onclick=()=>{
      $('glow').checked=true;$('glowColor').value=color;
      for(const id of ['glow','glowColor']) $(id).dispatchEvent(new Event('input'));
    };
    $('swatches').append(b);
  }
  for(const id of ['size','opacity','glowRadius']){
    const field=$(id), slider=document.createElement('input');
    Object.assign(slider,{type:'range',min:field.min,max:field.max,step:field.step||1});
    slider.setAttribute('aria-label',id);
    slider.oninput=()=>{ field.value=slider.value;field.dispatchEvent(new Event('input')); };
    field.oninput=()=>slider.value=field.value;
    field.parentNode.after(slider);
    slider.dataset.slider=id;
  }
  NDT.refresh = () => document.querySelectorAll('[data-slider]').forEach(s=>s.value=$(s.dataset.slider).value);
  if (NDT.demo) window.addEventListener('watermarkstudio:ready',async()=>{
    const script=document.createElement('script');
    script.src='samples.js';
    script.onload=async()=>{
      const files=[];
      for(let i=0;i<Math.min(5,NDT.limits.sources);i++) files.push(await samplePhoto(i));
      if ($('sourceSelect').options.length) return;
      await WatermarkStudio.loadMany(files);
      WatermarkStudio.setLayers([
        {kind:'text',name:'Photo credit',text:'N D T    /    P H O T O G R A P H Y',size:1.65,x:50,y:85,weight:'400',outlineWidth:0,opacity:90},
        {kind:'text',name:'Signature',text:'Tony Nguyễn',size:8,x:50,y:78,outlineWidth:0,font:'Georgia',weight:'400',glow:true,glowRadius:2.5,glowColor:'#b58aff',opacity:96}
      ].slice(-NDT.limits.layers));
      $('status').textContent=document.documentElement.lang==='vi'?'Xem thử · Ảnh mẫu được tạo trên thiết bị':'Demo  ·  Sample images generated on this device';
    };
    document.head.append(script);
  });
})();

// Keep transient feedback separate from progress updates and persistent completion actions.
(() => {
  const t=(en,vi)=>document.documentElement.lang==='vi'?vi:en;
  let dismiss;
  NDT.dismissToast=()=>dismiss?.();
  NDT.toast=(message,{error=false,complete=false,folder='',batch=false,download=false,panelId}={})=>{
    NDT.dismissToast();
    const panel=document.getElementById(panelId||(batch?'batchDialog':'exportDialog'));
    const host=panel?.open?panel:document.querySelector('dialog[open]')||document.body;
    const box=document.createElement('section');
    const controller=new AbortController();
    const remove=dismiss=()=>{
      controller.abort();box.remove();
      if(dismiss===remove)dismiss=null;
    };
    box.className='notice';
    box.dataset.error=String(error);
    box.setAttribute('role',error?'alert':'status');
    const title=document.createElement('strong'),body=document.createElement('div');
    title.textContent=error?t('Something went wrong','Có lỗi xảy ra'):download?t('Download requested','Đã yêu cầu tải xuống'):complete?t('Export complete','Xuất hoàn tất'):'NDT Watermark Studio';
    body.textContent=message;
    box.append(title,body);
    const close=document.createElement('button');
    close.textContent='×';close.className='dismiss';close.setAttribute('aria-label',t('Dismiss','Đóng'));
    close.onclick=remove;
    box.append(close);
    if(folder){
      const path=document.createElement('input');
      path.readOnly=true;path.title=path.value=folder;path.onclick=()=>path.select();
      path.setAttribute('aria-label',t('Output folder','Thư mục đích'));
      box.append(path);
      requestAnimationFrame(()=>path.scrollLeft=path.scrollWidth);
    }
    if(complete){
      const actions=document.createElement('div');actions.className='line';
      if(folder && NDT.invoke){
        const open=document.createElement('button');
        open.className='primary';open.textContent=t('Open folder','Mở thư mục đích');
        open.onclick=async()=>{
          open.disabled=true;
          try{await NDT.invoke('open_output',{batch,expected:folder});}
          catch(e){title.textContent=t('Cannot open folder','Không mở được thư mục');body.textContent=String(e);box.dataset.error='true';}
          finally{open.disabled=false;}
        };
        actions.append(open);
      }
      const back=document.createElement('button');
      back.textContent=t('Back to editor','Quay lại chỉnh sửa');
      back.onclick=()=>{remove();if(panel?.open)panel.close();};
      actions.append(back);box.append(actions);
    }
    host.append(box);
    if(box.showPopover){box.popover='manual';box.showPopover();}
    if(host!==document.body)host.addEventListener('close',remove,{once:true,signal:controller.signal});
    if(!complete||download)setTimeout(remove,error?8000:4000);
  };
})();
