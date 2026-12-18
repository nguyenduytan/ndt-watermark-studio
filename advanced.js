// Shared editor tools. Media stays in the current page or the local library.
NDT.advanced = (editor,vi)=>{
  const {state,schedule,download,report}=editor;
  const $=id=>document.getElementById(id),t=(en,vn)=>vi?vn:en;
  const fail=e=>report(e.message||String(e),true);
  function section(parent,id,html){
    const el=document.createElement('section');el.id=id;el.innerHTML=html;parent.append(el);return el;
  }
  const panel=$('exportPanel'), settings=$('exportSettings');
  const presets=section(settings,'profiles',
    '<div class="line"><select aria-label="Preset" id="profile"></select><button id="saveProfile">+ '+t('Save','Lưu')+'</button><button id="deleteProfile">−</button></div>'+
    '<details id="variants"><summary>'+t('Extra photo outputs','Thêm bản xuất ảnh')+'</summary><div id="extras"></div></details>');
  settings.prepend(presets);
  const builtins=[
    {name:'Original JPEG',mime:'image/jpeg',edge:0,quality:98},
    {name:'Web 1920',mime:'image/webp',edge:1920,quality:85},
    {name:'Proof 1280',mime:'image/jpeg',edge:1280,quality:80},
    {name:'PNG',mime:'image/png',edge:0,quality:100}];
  let custom=NDT.read('profiles',[]);
  if(!Array.isArray(custom))custom=[];
  function profiles(){
    const all=[...builtins,...custom];
    $('profile').replaceChildren(new Option(t('Photo preset','Mẫu xuất ảnh'),''));
    $('extras').replaceChildren();
    all.forEach((item,i)=>{
      if(!editor.imageFormats.some(f=>f.mime===item?.mime))return;
      $('profile').add(new Option(item.name,String(i)));
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.value=i;label.className='check';label.append(box,item.name);$('extras').append(label);
    });
    $('deleteProfile').disabled=true;
    $('exportOne').hidden=false;
  }
  profiles();
  $('profile').onchange=()=>{
    const index=$('profile').value;
    $('deleteProfile').disabled=!index||+index<builtins.length;
    if(!index)return;
    const p=[...builtins,...custom][+index];
    $('format').value=p.mime;$('edge').value=p.edge;$('quality').value=p.quality;
    if(p.pattern)$('filename').value=p.pattern;
    $('format').dispatchEvent(new Event('input',{bubbles:true}));
  };
  $('saveProfile').onclick=()=>{
    const name=prompt(t('New photo preset','Tên mẫu xuất ảnh'))?.trim().slice(0,48);
    if(!name)return;
    if([...builtins,...custom].some(p=>p.name===name))return fail(t('Name already used','Tên đã tồn tại'));
    custom.push({name,mime:$('format').value,edge:+$('edge').value,quality:+$('quality').value,pattern:$('filename').value});
    NDT.save('profiles',custom);profiles();
  };
  $('deleteProfile').title=t('Delete saved preset','Xóa mẫu đã lưu');
  $('deleteProfile').onclick=()=>{
    if(confirm(t('Delete this preset?','Xóa mẫu này?'))){custom.splice(+$('profile').value-builtins.length,1);NDT.save('profiles',custom);profiles();}
  };
  function variants(){
    return [...$('extras').querySelectorAll(':checked')].map(box=>{
      const p=[...builtins,...custom][+box.value];
      return {folder:(+box.value+1)+'-'+p.name.replace(/[^\p{L}\p{N} _-]/gu,'_').trim()+'/',format:editor.imageFormats.find(f=>f.mime===p.mime),quality:p.quality/100,edge:p.edge,pattern:p.pattern};
    });
  }
  $('extras').onchange=()=>{ $('exportOne').hidden=!!variants().length; };
  $('exportBtn').addEventListener('click',()=>{
    presets.hidden=editor.isVideo();$('exportOne').hidden=!presets.hidden&&!!variants().length;
    $('csvLoad').hidden=presets.hidden;
  });
  const center=section(panel,'center',
    '<strong>'+t('Export center','Trung tâm xuất')+'</strong><p id="stats"></p><div class="line"><button id="hold">'+t('Pause','Tạm dừng')+'</button><button id="retry">'+t('Retry failed','Thử lại file lỗi')+'</button><button id="csvSave">CSV ↓</button></div><div id="issues"></div>');
  center.hidden=true;
  let rows=[],started,paused=false,history=[];
  NDT.clearReport=()=>{if(!state.busy){rows=[];history=[];center.hidden=true;}};
  function pause(value){paused=value;$('hold').textContent=value?t('Resume','Tiếp tục'):t('Pause','Tạm dừng');}
  $('hold').onclick=()=>pause(!paused);
  $('retry').onclick=()=>editor.exportBatch(rows.filter(r=>r.error)).catch(fail);
  function update(done){
    const errors=rows.filter(r=>r.error),count=rows.reduce((n,r)=>n+Number(!!r.finished),0);
    const elapsed=(performance.now()-started)/1000,speed=count/Math.max(.1,elapsed);
    $('stats').textContent=(count-errors.length)+' / '+rows.length+t(' ready',' đã tạo')+' · '+errors.length+t(' failed',' lỗi')+' · '+speed.toFixed(1)+'/s · '+Math.round(elapsed)+'s'+(speed&&!done?' · ETA '+Math.ceil((rows.length-count)/speed)+'s':'');
    $('issues').textContent=errors.slice(-5).map(r=>r.entry.file.name+' — '+r.error).join('\n');
    $('hold').hidden=done;$('csvSave').hidden=!done;$('retry').hidden=!done||!errors.length;
    return errors.length;
  }
  function csvCell(v){
    let s=String(v??'');if(/^\s*[=+\-@]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  $('csvSave').title=t('Download report','Tải báo cáo');
  $('csvSave').onclick=()=>{
    const records=history.map(r=>[r.entry.file.name,r.recipient,r.path,r.error?'error':r.finished?'created':'pending',r.error].map(csvCell).join(','));
    download(new Blob(['\uFEFFsource,recipient,output,status,error\r\n'+records.join('\r\n')],{type:'text/csv'}),'NDT-report.csv');
  };
  function csv(text){
    const result=[];let row=[],value='',quote=false;
    text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'){
        if(quote&&text[i+1]==='"'){value+='"';i++;}
        else quote=!quote;
      }else if(!quote&&(',;\n'.includes(c))){
        row.push(value.trim());value='';
        if(c==='\n'){if(row.some(Boolean))result.push(row);row=[];}
      }else value+=c;
    }
    if(quote||!result.length)throw Error('Invalid CSV');
    const col=result[0].findIndex(v=>/^(client|recipient|name|khách hàng)$/i.test(v));
    if(col>=0)result.shift();
    const list=[...new Set(result.map(r=>r[Math.max(col,0)]).filter(Boolean))];
    if(!list.length||list.length>NDT.limits.outputs||list.some(n=>n.length>100||n.includes('\n')))throw Error('Invalid recipient list');
    return list.join('\n');
  }
  const load=section(settings,'csvLoad','<button id="readCSV">'+t('Import recipients','Nhập khách hàng')+' · CSV</button><input hidden type="file" id="csvInput" accept=".csv"><small></small><button id="clearCSV" hidden>×</button>');
  $('readCSV').onclick=()=>$('csvInput').click();
  $('csvInput').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      if(file.size>2*1024*1024)throw Error('2 MiB limit');
      const names=csv(await file.text());$('recipients').value=names;
      $('recipients').oninput();
    }catch(err){fail(err);}
  };
  $('clearCSV').title=t('Clear recipients','Xóa danh sách khách');
  $('clearCSV').onclick=()=>{$('recipients').value='';$('recipients').oninput();};
  $('recipients').oninput=()=>{
    const count=$('recipients').value.split(/\r?\n/).filter(v=>v.trim()).length;
    load.querySelector('small').textContent=count?count+t(' recipients',' người nhận'):'';
    $('clearCSV').hidden=!count;
  };
  $('exportBtn').addEventListener('click',()=>$('recipients').oninput());
  NDT.center={variants,begin(tasks,retry){
    if(!retry)history=tasks;
    else for(let i=0;i<retry.length;i++)history[retry[i].slot]=tasks[i];
    rows=tasks;started=performance.now();pause(false);center.hidden=false;update(false);
  },async wait(signal){
    while(paused&&!signal.aborted)await new Promise(res=>setTimeout(res,100));
  },update};

  const vp=$('viewport'),canvas=$('preview');
  const view=section(vp,'viewTools','<button id="smaller">−</button><button id="fit">Fit</button><button id="larger">+</button><button id="guides">'+t('Guides','Lưới')+'</button>');
  const guides=section(vp,'crosshair','');
  let zoom=1,dx=0,dy=0,space=false,drag=null;
  function transform(){
    if(canvas.hidden){guides.hidden=true;return;}
    const w=canvas.offsetWidth*zoom,h=canvas.offsetHeight*zoom;
    const limit=(v,l)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,l));
    dx=limit(dx,(w-vp.clientWidth+16)/2);dy=limit(dy,(h-vp.clientHeight+16)/2);
    canvas.style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')';
    $('fit').textContent=zoom===1?'Fit':Math.round(zoom*100)+'%';
    guides.hidden=!NDT.read('guides',false)||canvas.hidden;
    $('guides').setAttribute('aria-pressed',String(!guides.hidden));
    if(!guides.hidden){
      const a=canvas.getBoundingClientRect(),b=vp.getBoundingClientRect();
      Object.assign(guides.style,{left:a.left-b.left+'px',top:a.top-b.top+'px',width:a.width+'px',height:a.height+'px'});
    }
  }
  NDT.view={transform,reset(){zoom=1;dx=dy=0;transform();}};
  function scale(z,x=0,y=0){
    const next=Math.max(1,Math.min(8,z));
    dx=x+(dx-x)*next/zoom;dy=y+(dy-y)*next/zoom;zoom=next;transform();schedule();
  }
  $('fit').onclick=()=>scale(1);$('larger').onclick=()=>scale(zoom*1.25);$('smaller').onclick=()=>scale(zoom/1.25);
  $('guides').onclick=()=>{NDT.save('guides',guides.hidden);transform();};
  vp.addEventListener('wheel',e=>{
    if(canvas.hidden||e.ctrlKey)return;
    e.preventDefault();
    const r=vp.getBoundingClientRect();
    scale(zoom*(e.deltaY>0?.8:1.25),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  },{passive:false});
  vp.addEventListener('pointerdown',e=>{
    if(!(space||e.button===1)||e.target.closest('button'))return;
    e.stopPropagation();e.preventDefault();vp.setPointerCapture(e.pointerId);
    drag=[e.clientX-dx,e.clientY-dy];
  },true);
  vp.addEventListener('pointermove',e=>{
    if(!drag||!vp.hasPointerCapture(e.pointerId))return;
    dx=e.clientX-drag[0];dy=e.clientY-drag[1];transform();schedule();
  });
  vp.onlostpointercapture=()=>drag=null;
  window.addEventListener('blur',()=>{space=false;drag=null;});
  document.addEventListener('keyup',e=>{if(e.code==='Space')space=false;});
  document.addEventListener('keydown',e=>{
    if(state.busy||e.target.closest('input,select,textarea,[contenteditable]')||document.querySelector('dialog[open]'))return;
    if(e.code==='Space'&&!e.target.closest('button')){space=true;e.preventDefault();return;}
    if(!e.ctrlKey&&!e.metaKey)return;
    const id={KeyO:e.shiftKey?'addFolder':'sourceInput',KeyE:'exportBtn',KeyD:'duplicate',KeyS:'libraryBtn',Digit0:'fit',Equal:'larger',Minus:'smaller'}[e.code];
    if(id){e.preventDefault();if(!e.repeat)$(id).click();}
  });
  const prefs=section($('preferences'),'preferencesExtra','<h3>'+t('Studio preferences','Cài đặt Studio')+'</h3>');
  $('preferences').prepend(prefs);
  for(const [key,label,initial] of [['guides',t('Show guides','Hiện lưới'),false],['gpu',t('GPU effects · WebGL 2','Hiệu ứng GPU · WebGL 2'),true],['recursive',t('Include subfolders','Quét thư mục con'),false],['preserveTree',t('Preserve folder structure','Giữ cấu trúc thư mục'),true],['cacheLogos',t('Remember image marks','Nhớ logo ảnh'),true]]){
    const field=document.createElement('label'),box=document.createElement('input');
    field.className='check';box.type='checkbox';box.checked=NDT.read(key,initial);field.append(box,label);prefs.append(field);
    if($(key)&&key!=='guides')$(key).checked=box.checked;
    $('preferences').addEventListener('submit',()=>NDT.save(key,box.checked),true);
    $('settingsBtn').addEventListener('click',()=>box.checked=NDT.read(key,initial));
  }
  const naming=document.createElement('label');
  naming.textContent=t('Default filename','Mẫu tên mặc định');
  const pattern=document.createElement('input');pattern.maxLength=120;
  pattern.value=$('filename').value;naming.append(pattern);prefs.append(naming);
  $('settingsBtn').addEventListener('click',()=>pattern.value=$('filename').value);
  $('preferences').addEventListener('submit',()=>NDT.save('pattern',pattern.value||NDT_CONFIG.filename),true);
  const tips=document.createElement('p');
  tips.textContent=t('Wheel to zoom · Space + drag to pan · Ctrl+0 fit · Ctrl+E export · Ctrl+S library','Cuộn để phóng · Space + kéo để di chuyển · Ctrl+0 vừa khung · Ctrl+E xuất · Ctrl+S thư viện');
  prefs.append(tips);
  if(NDT.invoke){
    const tracks=section($('batchDialog'),'tracks','<button id="pickMarks">'+t('PNG layers & timeline','Lớp PNG và thời gian')+'</button><div id="trackList"></div>');
    $('saveStamp').before(tracks);
    $('pickMarks').onclick=async()=>{
      try{
        const names=await NDT.invoke('pick_marks');
        $('trackList').replaceChildren();
        names.forEach((name,i)=>{
          const row=document.createElement('fieldset'),title=document.createElement('legend');
          title.textContent=(i+1)+' · '+name;row.append(title);
          for(const [key,label,max,initial,min] of [['width',t('Width %','Rộng %'),95,+$('stampWidth').value,1],['opacity',t('Opacity %','Đậm %'),100,100,1],['x','X %',100,i%2?3:97,0],['y','Y %',100,i%4>=2?3:97,0],['start',t('In (s)','Từ (s)'),86400,0,0],['end',t('Out (0 = ∞)','Đến (0 = ∞)'),86400,0,0]]){
            const field=document.createElement('label'),el=document.createElement('input');
            Object.assign(el,{type:'number',min,max,step:max===86400?.01:1,value:initial,required:true,name:key});
            if(max===86400)field.className='videoTime';
            field.append(label,el);row.append(field);
          }
          $('trackList').append(row);
        });
        $('jobKind').onchange();timeline();
      }catch(e){if(String(e)!=='Canceled')fail(e);}
    };
    function timeline(){
      const list=$('trackList');
      const layers=NDT.tracks();
      const max=Math.max(1,...layers.map(l=>l.end||l.start+5));
      layers.forEach((l,i)=>{
        const row=list.children[i];
        let range=row.querySelector('.timeRange');
        if(!range){
          range=document.createElement('div');range.className='timeRange videoTime';row.append(range);
        }
        range.hidden=$('jobKind').value!=='video';
        range.style.setProperty('--start',100*l.start/max+'%');
        range.style.setProperty('--stop',100*(l.end||max)/max+'%');
        range.title=l.start+'s – '+(l.end?l.end+'s':'∞');
      });
    }
    $('trackList').oninput=timeline;
    $('jobKind').addEventListener('change',timeline);
    NDT.tracks=()=>[...$('trackList').children].map(row=>Object.fromEntries([...row.querySelectorAll('input')].map(el=>[el.name,+el.value])));
  }
};
