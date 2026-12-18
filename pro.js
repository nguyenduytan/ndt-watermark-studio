NDT.initPro = editor => {
 const {state,source,selected,refreshLayers,refreshInspector,paint,schedule,persist,openAsset,personVars,report,setLayers,attach}=editor;
 const $=id=>document.getElementById(id),q=s=>document.querySelector(s);
 const vi=NDT.read('locale','en')==='vi',t=(en,vn)=>vi?vn:en;
 $('folderName').placeholder=t('No folder selected','Chưa chọn thư mục');
 for(const id of ['folderName','inputFolder']){
   const input=$(id);
   input.addEventListener('click',()=>input.select());
   input.onblur=()=>input.scrollLeft=input.scrollWidth;
   input.setAttribute('aria-label',id==='folderName'?t('Output folder','Thư mục đích'):t('Input folder','Thư mục nguồn'));
 }
 $('exportBtn').addEventListener('click',()=>{$('folderName').scrollLeft=$('folderName').scrollWidth;});
 document.documentElement.lang=vi?'vi':'en';
 const make=(tag,cls,parent,html='')=>{
   const el=document.createElement(tag);el.className=cls;el.innerHTML=html;parent.append(el);return el;
 };
 function button(parent,id,text,fn,cls=''){
   const b=make('button',cls,parent);b.id=id;b.textContent=text;b.type='button';b.onclick=fn;return b;
 }
 const top=q('.top'),tools=make('nav','tools',top);
 top.insertBefore(tools,top.lastElementChild.previousElementSibling);
 q('.top h1 svg rect').setAttribute('fill','#0d8386');
 const showLibrary=NDT.library(editor,vi);
 button(tools,'libraryBtn',t('Library','Thư viện'),showLibrary);
 const undo=button(tools,'undo','↶',()=>restore(-1)),redo=button(tools,'redo','↷',()=>restore(1));
 undo.title=t('Undo · Ctrl Z','Hoàn tác · Ctrl Z');redo.title=t('Redo · Ctrl Y','Làm lại · Ctrl Y');
 button(tools,'language',vi?'EN':'VI',()=>{
   if(state.busy||!confirm(t('Reload in Vietnamese? Source files will need to be reopened.','Mở lại bằng tiếng Anh? Cần chọn lại file nguồn.')))return;
   NDT.save('locale',vi?'en':'vi');location.reload();
 });
 const left=q('.stack'),stage=q('.stage'),bar=q('.stagebar');
 const caption=make('strong','caption',bar);
 bar.prepend(caption);bar.querySelector('h2').hidden=true;
 const counts=make('small','counts',bar);caption.after(counts);
 const strip=$('strip'),queue=make('div','queueBar',stage);
 strip.before(queue);
 const count=make('strong','',queue);
 const search=make('input','',queue);search.type='search';search.placeholder=t('Filter filenames','Lọc theo tên');search.setAttribute('aria-label',search.placeholder);
 function filter(){const s=search.value.toLowerCase();for(const b of strip.children)b.hidden=!b.title.toLowerCase().includes(s);}
 search.oninput=filter;
 const grid=make('dialog','contact',document.body);
 grid.innerHTML='<form method="dialog"><button class="close">×</button></form><h2>'+t('Proof preview · up to 12 photos','Xem thử · tối đa 12 ảnh')+'</h2><section></section>';
 button(queue,'proofGrid',t('Proof grid','Xem lưới'),async()=>{
   if(state.busy)return;
   const list=state.sources.filter((e,i)=>e.kind==='image'&&!strip.children[i]?.hidden).slice(0,12);
   const host=grid.querySelector('section');host.replaceChildren();grid.showModal();
   if(!list.length)host.textContent=t('Add photos first.','Hãy thêm ảnh trước.');
   for(const entry of list){
     if(!grid.open)break;
     const b=button(host,'',entry.file.name,()=>{grid.close();editor.switchSource(state.sources.indexOf(entry));});
     try{
       const m=await openAsset(entry.file,'image');
       try{
         const c=document.createElement('canvas'),s=360/Math.max(m.width,m.height);
         c.width=Math.max(1,Math.round(m.width*s));c.height=Math.max(1,Math.round(m.height*s));
         await editor.metadata(entry,m);
         WMRender.draw(c.getContext('2d'),m.el,editor.visibleLayers(entry.overrides||state.layers,false),0,personVars(entry));b.prepend(c);
       }finally{m.close();}
     }catch{b.disabled=true;}
   }
 });
 const oldQueue=NDT.queue;
 NDT.queue=(sources,current)=>{
   oldQueue(sources,current);filter();
   count.textContent=t('Media','Tư liệu')+' · '+sources.length;
   caption.textContent=caption.title=sources[current]?.file.name||t('Canvas','Khung xem');
   counts.textContent=sources.length?(current+1)+' / '+sources.length:'';
   strip.children[current]?.scrollIntoView({block:'nearest',inline:'nearest'});
 };
 const inspector=$('layerControls'),tabs=make('nav','tabs',inspector);
 inspector.prepend(tabs);
 const main=make('section','tabBody',inspector),style=make('section','tabBody',inspector),fx=make('section','tabBody',inspector),motion=make('section','tabBody',inspector);
 const panes=[main,style,fx,motion];
 function selectTab(i){panes.forEach((el,j)=>{el.hidden=i!==j;tabs.children[j].setAttribute('aria-pressed',i===j);});}
 [t('Basic','Cơ bản'),t('Style','Kiểu'),t('Effects','Hiệu ứng'),t('Motion','Chuyển động')].forEach((v,i)=>button(tabs,'tab'+i,v,()=>selectTab(i)));
 for(const el of [...inspector.children]){
   if(el===tabs||panes.includes(el))continue;
   if(el.id==='typography') {style.append(el);el.open=true;}
   else if(el.id==='timing'){motion.append(el);el.open=true;}
   else if(el.classList.contains('glow'))fx.append(el);
   else main.append(el);
 }
 selectTab(0);
 const styles=make('div','styleGrid',style);style.prepend(styles);
 const clean={...NDT.fx.defaults,outlineWidth:0,plate:false,glow:false,shadow:false,fill:'#ffffff',outline:'#000000'};
 const presets=[
 ['Clean',{}],['Ink',{fill:'#111820'}],['Neon',{glow:true,glowColor:'#03ffe0',glow2:true,halo:'#0079ff'}],
 ['Gold',{gradient:true,fill:'#fff7bd',endColor:'#cf7e09',shadow:true}],['Outline',{alphaStroke:.45}],['Label',{plate:true}],
 ['Sunset',{gradient:true,fill:'#ffcd86',endColor:'#ff5073'}],['Frost',{glow:true,glowColor:'#a6c7ff',shadow:true}]];
 function edit(values){
   const l=selected();if(!l||state.busy)return;
   Object.assign(l,values);refreshInspector();persist();schedule();
 }
 for(const [name,preset] of presets){
   const b=button(styles,'',name,()=>edit({...clean,...preset}));const sample=document.createElement('b');
   sample.textContent='Aa';sample.style.color=preset.fill||'white';
   if(preset.gradient){sample.style.background='linear-gradient(100deg,'+preset.fill+','+preset.endColor+')';sample.style.backgroundClip='text';sample.style.color='transparent';}
   sample.style.textShadow=preset.glow?'0 0 7px '+preset.glowColor:'none';
   if(preset.alphaStroke)sample.style.webkitTextStroke='1px black';
   if(preset.plate)sample.style.background='#17222a';
   if(name==='Ink')sample.style.background='#eceeee';
   b.prepend(sample);
 }
 const fields=[];
 function control(parent,key,label,type,min,max,step=.1){
   const wrap=make('label',type==='checkbox'?'check':'',parent);wrap.append(label);
   const el=make(Array.isArray(type)?'select':'input','',wrap);
   if(Array.isArray(type))for(const val of type)el.add(new Option(val,val));
   else el.type=type;
   if(type==='number')Object.assign(el,{min,max,step});
   if(type==='checkbox')wrap.prepend(el);
   el.id='fx-'+key;fields.push([el,key]);
   el.oninput=()=>{if(type==='number'&&!el.validity.valid)return;
     const l=selected();if(!l||state.busy)return;
     l[key]=type==='checkbox'?el.checked:type==='number'?el.valueAsNumber:el.value;
     persist();schedule();
   };
 }
 const group=(parent,label)=>{const el=make('section','setting',parent);make('strong','',el).textContent=label;return make('div','fieldGrid',el);};
 let g=group(main,t('Adaptive layout','Bố cục thông minh'));
 for(const [key,en,vn] of [['adaptive','Adaptive','Thích ứng'],['smart','Contrast','Tương phản'],['autoPlace','Position','Vị trí'],['corners','4 corners','4 góc'],['grid','Even tiles','Lưới đều']])control(g,key,t(en,vn),'checkbox');
 const pin=button(main,'pin',t('Pin settings to this photo','Ghim cho ảnh này'),()=>{
   const e=source();if(!e||state.busy)return;
   if(e.overrides)delete e.overrides;
   else if(state.layers.some(l=>l.visible && l.opacity>0 && l.kind!=='text' && !l.source))return report(t('Relink missing media before pinning.','Liên kết lại tư liệu còn thiếu trước khi ghim.'),true);
   else e.overrides=state.layers.map(l=>{
     if(l.kind==='text'||!l.source)return {...l};
     const src=l.asset?.poster||l.source;
     const copy=document.createElement('canvas');
     copy.width=src.naturalWidth||src.width;copy.height=src.naturalHeight||src.height;
     copy.getContext('2d').drawImage(src,0,0);
     return {...l,kind:'image',source:copy,asset:null};
   });
   refreshInspector();paint();
 });
 g=group(fx,t('Second glow','Quầng sáng thứ hai'));
 control(g,'glow2',t('Enabled','Bật'),'checkbox');control(g,'halo',t('Color','Màu'),'color');control(g,'radius2',t('Radius %','Bán kính %'),'number',0,12);
 g=group(fx,t('Drop shadow','Đổ bóng'));
 g.append($('shadow').parentElement);
 control(g,'shade',t('Color','Màu'),'color');control(g,'blur',t('Blur %','Độ mờ %'),'number',0,12);control(g,'shadeOpacity',t('Opacity %','Độ đậm %'),'number',0,100,1);
 control(g,'dx','X %','number',-10,10);control(g,'dy','Y %','number',-10,10);
 g=group(fx,t('Fill & silhouette','Màu và viền'));
 control(g,'gradient',t('Gradient','Chuyển màu'),'checkbox');control(g,'endColor',t('End color','Màu cuối'),'color');
 control(g,'alphaStroke',t('Stroke %','Viền %'),'number',0,3);
 g.append($('outline').parentElement,$('fill').parentElement);
 control(motion,'animation',t('Video animation','Chuyển động video'),['none','pulse','fade','spin','bounce','drift','keyframes']);
 control(motion,'speed',t('Period (s)','Chu kỳ (giây)'),'number',.3,12);
 const points=make('div','',motion);
 const keyList=make('div','',motion);
 button(points,'keyAdd',t('Capture keyframe','Ghi khung hình'),()=>{
   const l=selected();if(!l||!editor.isVideo())return;
   const time=+editor.state.media.el.currentTime.toFixed(2);
   const frames=(l.frames||[]).filter(f=>f.time!==time);
   if(frames.length>=60)return report('60 keyframes per layer',true);
   frames.push({time,x:l.x,y:l.y,size:l.size,angle:l.angle,opacity:l.opacity});
   edit({animation:'keyframes',frames:frames.sort((a,b)=>a.time-b.time)});
 });
 function frameRows(l){
   points.hidden=keyList.hidden=!editor.isVideo();
   keyList.replaceChildren();
   for(const f of l.frames||[]){
     const row=make('div','line',keyList);
     button(row,'',f.time+'s · '+f.x+'%, '+f.y+'%',()=>{
       state.media.el.currentTime=f.time;
       const {time,...vals}=f;edit(vals);
     });
     button(row,'','×',()=>edit({frames:l.frames.filter(v=>v!==f)}),'danger');
   }
 }
 const qr=make('details','qr',left,'<summary>QR Code</summary><input id="qrText" maxlength="1200" placeholder="URL / Text">');
 button(qr,'addQR',t('Add QR code','Thêm mã QR'),async()=>{
   try{
     const value=$('qrText').value.trim();if(!value)return;
     const code=qrcode(0,'M');code.addData(value);code.make();
     const n=code.getModuleCount(),c=document.createElement('canvas');c.width=c.height=10*(n+8);
     const b=c.getContext('2d');b.fillStyle='white';b.fillRect(0,0,c.width,c.height);b.fillStyle='black';
     for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x))b.fillRect((x+4)*10,(y+4)*10,10,10);
     const blob=await new Promise(ok=>c.toBlob(ok));await attach(new File([blob],'QR.png',{type:'image/png'}),{kind:'image',id:null});edit({opacity:100});
   }catch(e){report(String(e),true);}
 });
 left.children[1].after(qr);
 const box=make('div','transformBox',$('viewport'));
 const handle=button(box,'resize','',()=>{}),rotate=button(box,'rotate','↻',()=>{});
 handle.title=t('Resize','Đổi kích thước');rotate.title=t('Rotate','Xoay');
 for(const el of [handle,rotate])el.onpointerdown=e=>{
   const l=selected();if(!l||state.busy)return;
   const r=box.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   const initial=l.size,start=Math.max(1,Math.hypot(e.clientX-x,e.clientY-y));
   el.setPointerCapture(e.pointerId);
   el.onpointermove=p=>{
     if(!el.hasPointerCapture(p.pointerId))return;
     if(el===handle)edit({size:Math.max(.1,Math.min(100,Math.round(initial*Math.hypot(p.clientX-x,p.clientY-y)/start*10)/10))});
     else edit({angle:Math.round(((Math.atan2(p.clientY-y,p.clientX-x)*180/Math.PI+630)%360)-180)});
   };
 };
 const history=[],future=[];let restoring=false,timer;
 function capture(){
   if(restoring)return;
   const layers=state.layers.map(l=>({...Object.fromEntries(editor.recipeProps.map(k=>[k,l[k]])),file:l.file}));
   const prev=history.at(-1);
   if(prev&&JSON.stringify(prev)===JSON.stringify(layers)&&prev.every((l,i)=>l.file===layers[i].file))return;
   history.push(layers);if(history.length>40)history.shift();future.length=0;
   undo.disabled=history.length<2;redo.disabled=true;
 }
 function record(){if(!restoring){clearTimeout(timer);timer=setTimeout(capture,300);}}
 async function restore(direction){
   if(state.busy||restoring)return;
   clearTimeout(timer);capture();
   if(direction<0?history.length<2:!future.length)return;
   restoring=true;
   const next=[];
   try{
     for(const raw of direction<0?history.at(-2):future.at(-1)){
       const l=editor.sanitizeLayer(raw);
       if(raw.file){const m=await openAsset(raw.file,l.kind);Object.assign(l,{asset:m,file:raw.file,source:m.el});}
       next.push(l);
     }
     if(direction<0)future.push(history.pop());else history.push(future.pop());
     setLayers(next);
   }catch(e){next.forEach(l=>l.asset?.close());report(String(e),true);}
   finally{restoring=false;undo.disabled=history.length<2;redo.disabled=!future.length;}
 }
 document.addEventListener('keydown',e=>{
   if(e.target.closest('input,textarea,select,dialog')||state.busy)return;
   if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();restore(e.shiftKey||e.key.toLowerCase()==='y'?1:-1);}
 });
 window.addEventListener('watermarkstudio:ready',capture);
 const status=$('status');new MutationObserver(()=>status.title=status.textContent).observe(status,{childList:true});
 status.onclick=()=>NDT.toast(status.textContent,{error:status.dataset.error==='true'});
 if(NDT.invoke)NDT.nativePanel(editor,tools,vi);
 NDT.advanced(editor,vi);
 if(vi)NDT.translate();
 return {record,hideBox(){box.hidden=true;},refresh(){
   const l=selected();if(!l){box.hidden=true;return;}
   frameRows(l);
   for(const [el,k] of fields){
     const val=l[k]??NDT.fx.defaults[k];
     if(el.type==='checkbox')el.checked=val;else el.value=val;
   }
   pin.hidden=!source()||editor.isVideo();
   pin.textContent=source()?.overrides?t('Unpin to edit this photo','Bỏ ghim để sửa ảnh'):t('Pin settings to this photo','Ghim cho ảnh này');
 },paint(){
   const l=selected(),b=NDT.fx.bounds.get(l?.id),c=$('preview');
   box.hidden=!b||state.compare||!!source()?.overrides||l?.layout!=='anchor'||l?.corners||l?.autoPlace||!l?.visible||editor.isVideo();
   if(box.hidden)return;
   const r=c.getBoundingClientRect(),v=$('viewport').getBoundingClientRect();
   const sx=r.width/c.width,sy=r.height/c.height;
   Object.assign(box.style,{left:r.left-v.left+b.cx*sx+'px',top:r.top-v.top+b.cy*sy+'px',width:b.width*sx+'px',height:b.height*sy+'px',transform:'translate(-50%,-50%) rotate('+b.angleRad+'rad)'});
 }};
};
NDT.nativePanel=(editor,tools,vi)=>{
 const t=(a,b)=>vi?b:a,$=id=>document.getElementById(id);
 const dialog=document.createElement('dialog');dialog.id='batchDialog';
 dialog.innerHTML='<form method="dialog"><button class="close">×</button></form><h2>'+t('Background batch','Xử lý nền')+'</h2>'+
 '<p>'+t('Select PNG layers first for individual controls, or pick logos after the folders. X/Y span the available space. Times are in seconds.','Chọn lớp PNG trước để chỉnh từng logo, hoặc chọn sau khi chọn thư mục. X/Y theo phần trăm khoảng trống. Thời gian tính bằng giây.')+'</p>'+
 '<label>'+t('Media','Tư liệu')+'<select id="jobKind"><option value="photo">'+t('Photos · JPEG / PNG','Ảnh · JPEG / PNG')+'</option><option value="video">Video · MP4 / FFmpeg</option></select></label>'+
 '<label id="encoderRow" hidden>H.264<select id="encoder"><option value="libx264">CPU</option><option value="h264_nvenc">NVIDIA NVENC</option><option value="h264_qsv">Intel QSV</option><option value="h264_amf">AMD AMF</option></select></label>'+
 '<div class="pair"><label>'+t('Logo width %','Rộng logo %')+'<input id="stampWidth" type="number" min="1" max="95" value="20"></label><label>'+t('JPEG quality','Chất lượng JPEG')+'<input id="jobQuality" type="number" min="1" max="100" value="92"></label></div>'+
 '<div class="pair"><label>'+t('Workers','Số luồng')+'<input id="workers" type="number" min="1" max="8" value="2"></label><label>RAM (MiB)<input id="budget" type="number" min="256" max="8192" value="2048"></label></div>'+
 '<label>'+t('Filename','Tên file')+'<input id="jobPattern" maxlength="120" value="{filename}_NDT" title="{filename} · {index} · {index:04}"></label>'+
 '<label class="check"><input id="jobRecursive" type="checkbox">'+t('Include subfolders','Bao gồm thư mục con')+'</label>'+
 '<label class="check"><input id="jobResume" type="checkbox" checked>'+t('Skip completed files','Bỏ qua file đã xử lý')+'</label>'+
 '<label class="check"><input id="jobFull" type="checkbox">'+t('Stretch PNG to full frame','Kéo PNG phủ khung hình')+'</label>'+
 '<button id="saveStamp" class="wide">'+t('Save canvas layers as PNG','Lưu lớp trên canvas ra PNG')+'</button>'+
 '<div class="line"><button class="primary" id="startNative">'+t('Select folders & logo','Chọn thư mục và logo')+'</button><button id="pauseNative" disabled>'+t('Pause','Tạm dừng')+'</button><button id="stopNative" disabled>'+t('Stop','Dừng')+'</button></div><p role="status" id="jobStatus"></p>';
 document.body.append(dialog);
 const open=document.createElement('button');open.id='jobs';tools.append(open);
 const label=t('Batch','Chạy lô');open.textContent=label;open.onclick=()=>dialog.showModal();
 $('jobKind').onchange=()=>{$('encoderRow').hidden=$('jobKind').value!=='video';for(const el of dialog.querySelectorAll('.videoTime'))el.hidden=$('encoderRow').hidden;};
 const info=$('jobStatus');
 $('saveStamp').onclick=async()=>{
   try{
     const c=document.createElement('canvas'),m=editor.state.media;
     c.width=m?.width||1920;c.height=m?.height||1080;
     if(c.width*c.height>40000000)throw Error('40 MP limit');
     WMRender.draw(c.getContext('2d'),null,editor.visibleLayers(editor.source()?.overrides||editor.state.layers,false),0,editor.personVars(editor.source()));
     const blob=await new Promise(ok=>c.toBlob(ok));
     if(!blob)throw Error('PNG failed');
     await NDT.pickFolder();const write=await NDT.destination();info.textContent=await write(blob,'NDT-overlay.png');NDT.toast(info.textContent,{complete:true,folder:$('folderName').value,panelId:'batchDialog'});
   }catch(e){info.textContent=String(e);}
 };
 let paused=false;
 function status(s){
   const n=s.done+s.skipped+s.errors.length;
   open.textContent=s.running?label+' '+n+'/'+s.total:label;
   info.textContent=t('Saved ','Đã lưu ')+s.done+' / '+s.total+t(' · Skipped ',' · Bỏ qua ')+s.skipped+t(' · Errors ',' · Lỗi ')+s.errors.length+'\n'+s.errors.join('\n');
 }
 const control=action=>NDT.invoke('job_status',{action}).then(status);
 $('pauseNative').onclick=()=>{paused=!paused;$('pauseNative').textContent=paused?t('Resume','Tiếp tục'):t('Pause','Tạm dừng');control(paused?'pause':'resume');};
 $('stopNative').onclick=()=>control('stop');
 const retry=document.createElement('button');
 retry.hidden=true;retry.id='retryNative';retry.textContent=t('Retry failed','Thử lại file lỗi');
 $('stopNative').after(retry);
 $('startNative').onclick=()=>run(false);
 retry.onclick=()=>run(true);
 async function run(retrying){
   if(!retrying&&[...dialog.querySelectorAll('input[type=number]')].some(el=>!el.value||!el.reportValidity()))return;
   const tracks=NDT.tracks();
   if(!retrying&&$('jobKind').value==='video'&&tracks.some(t=>t.end&&t.end<=t.start))return NDT.toast(t('End must be after start','Thời điểm kết thúc phải sau thời điểm bắt đầu'),{error:true});
   const opts={tracks,recursive:$('jobRecursive').checked,pattern:$('jobPattern').value,workers:+$('workers').value,memory:+$('budget').value,quality:+$('jobQuality').value,width:+$('stampWidth').value,full:$('jobFull').checked,resume:$('jobResume').checked,encoder:$('encoder').value,video:$('jobKind').value==='video'};
   NDT.dismissToast();
   retry.disabled=$('startNative').disabled=true;info.textContent=retrying?t('Retrying…','Đang thử lại…'):t('Choose folders…','Chọn thư mục…');
   const timer=setInterval(async()=>{
     const s=await NDT.invoke('job_status',{action:'poll'});
     if(s.running){status(s);$('stopNative').disabled=$('pauseNative').disabled=false;}
   },400);
   try{
     const [s,folder]=await NDT.invoke('start_job',{opts,retry:retrying});
     retry.hidden=!s.errors.length;
     status(s);
     const stopped=s.done+s.skipped+s.errors.length<s.total;
     if(stopped)info.textContent=t('Stopped · ','Đã dừng · ')+info.textContent;
     NDT.toast(info.textContent.split('\n')[0],{batch:true,folder,complete:true,error:stopped||!!s.errors.length});
   }
   catch(e){info.textContent=String(e);NDT.toast(String(e),{error:String(e)!=='Canceled'});}
   finally{clearInterval(timer);open.textContent=label;retry.disabled=$('startNative').disabled=false;$('stopNative').disabled=$('pauseNative').disabled=true;paused=false;$('pauseNative').textContent=t('Pause','Tạm dừng');}
 };
};

NDT.translate=()=>{
 document.getElementById('metaHint').textContent='JPEG và PNG có thể giữ hãng, mẫu máy ảnh, tác giả và bản quyền. Không sao chép GPS và ảnh thu nhỏ gốc.';
 for(const [id,items] of Object.entries({
   preset:['Bản duyệt · lặp','Chữ ký · góc','Quỹ đạo · video','Tác giả · giữa'],
   'fx-animation':['Tĩnh','Nhịp sáng','Mờ dần','Xoay','Nảy','Trôi','Khung hình chính'],
   font:['Không chân','Có chân','Đơn cách','Tiêu đề'],
   weight:['Thường','Hơi đậm','Đậm','Rất đậm'],
   blend:['Bình thường','Nhân','Làm sáng','Phủ','Ánh sáng dịu','Chênh lệch','Né màu']
 }))items.forEach((text,i)=>{const o=document.getElementById(id).options[i];if(o)o.text=text;});
 const dict={'Include subfolders':'Bao gồm thư mục con','Preserve folder structure':'Giữ cấu trúc thư mục','Try demo':'Xem mẫu','Exit demo':'Thoát mẫu',Reset:'Đặt lại',Settings:'Thiết lập','Export ↗':'Xuất ↗','Source media':'Tư liệu nguồn','Add photos or a video':'Thêm ảnh hoặc video','Choose files or drag them here':'Chọn hoặc kéo file vào đây','Add photo folder…':'Thêm thư mục ảnh…','Current source':'File hiện tại','Clear sources':'Xóa danh sách',Layers:'Lớp','+ Text':'+ Chữ','+ Image':'+ Ảnh',Looks:'Mẫu dấu','Replace layers with look':'Áp dụng mẫu','Reusable recipes':'Cấu hình đã lưu','Personalize proofs':'Cá nhân hóa','Customize layer':'Tùy chỉnh lớp','Layer name':'Tên lớp',Text:'Nội dung',Placement:'Bố cục',Blend:'Hòa trộn',Anchor:'Cố định',Repeat:'Lặp','Size (%)':'Cỡ (%)','Opacity (%)':'Độ đậm (%)','Angle (°)':'Góc (°)','X center (%)':'Tâm X (%)','Y center (%)':'Tâm Y (%)',Duplicate:'Nhân đôi',Delete:'Xóa','Outer glow':'Quầng sáng',Color:'Màu','Radius (%)':'Bán kính (%)','Text color':'Màu chữ','Outline color':'Màu viền','Typography & effects':'Phông và hiệu ứng','Upload font':'Tải phông','Outline (% of font size)':'Viền (% cỡ chữ)','Dark backing':'Nền tối',Shadow:'Đổ bóng',Font:'Phông',Weight:'Độ đậm','Layer timing':'Thời gian lớp',Export:'Xuất file',Destination:'Nơi lưu','Save to folder':'Lưu vào thư mục','Download / ZIP':'Tải xuống / ZIP','Browse…':'Chọn…','No folder selected':'Chưa chọn thư mục',Filename:'Tên file',Format:'Định dạng','Long edge':'Cạnh dài',Original:'Gốc',Quality:'Chất lượng','Keep camera and credit tags':'Giữ thông tin máy ảnh và tác giả','Batch limits':'Giới hạn xử lý','Source files':'File nguồn','Batch outputs':'File đầu ra','ZIP size (MiB)':'Cỡ ZIP (MiB)','Save and reload':'Lưu và tải lại',Cancel:'Hủy','Cancel export':'Hủy xuất','Add a photo or video to start.':'Thêm ảnh hoặc video để bắt đầu.','Changes are applied to the export, not to the original.':'File gốc được giữ nguyên.','Changes apply when the editor reloads. Export your work first.':'Cần tải lại ứng dụng. Hãy xuất file trước.','Save current to folder…':'Lưu file hiện tại…','Save all photos to folder…':'Lưu tất cả ảnh…','Download current':'Tải file hiện tại','Download photo ZIP':'Tải ZIP ảnh','Show original':'Xem bản gốc','Show watermarked':'Xem watermark','In Anchor mode, drag on the preview to position the selected layer.':'Kéo trên ảnh để đặt vị trí lớp đang chọn.','Change…':'Thay đổi…'};
 function translate(root){
  if(root.nodeType!==1||root.closest('#sourceSelect,#layers,#strip,#status,#exportStatus,.caption,#records,#folderName,#exampleName'))return;
  for(const n of root.childNodes){
    if(n.nodeType===3 && Object.hasOwn(dict,n.textContent.trim()))n.textContent=n.textContent.replace(n.textContent.trim(),dict[n.textContent.trim()]);
    else if(n.nodeType===1)translate(n);
  }
 }
 translate(document.body);
 new MutationObserver(list=>list.forEach(m=>translate(m.target))).observe(document.body,{childList:true,subtree:true});
};
