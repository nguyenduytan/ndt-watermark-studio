// Stamp-space compositing keeps PNG transparency and avoids a full-frame FX buffer.
(() => {
  const defaults = {glow2:false,halo:'#00ebdc',radius2:4,gradient:false,endColor:'#109b9f',
    alphaStroke:0,blur:1,dx:.3,dy:.6,shade:'#091923',shadeOpacity:75,
    adaptive:false,smart:false,autoPlace:false,corners:false,grid:false,animation:'none',speed:4,frames:[]};
  const bounds = new Map();
  // One reusable WebGL2 pass. Keep a Canvas gradient fallback for software-only devices.
  let gpu;
  function buildEffects(){
    const surface=document.createElement('canvas');
    const gl=surface.getContext('webgl2',{premultipliedAlpha:false,failIfMajorPerformanceCaveat:true});
    if(!gl)return null;
    const program=gl.createProgram();
    function shader(type,body){
      const s=gl.createShader(type);
      gl.shaderSource(s,'#version 300 es\n'+body);
      gl.compileShader(s);gl.attachShader(program,s);gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,`out vec2 uv;
      void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      uv=vec2(p.x,1.0-p.y);gl_Position=vec4(2.0*p-1.0,0.0,1.0);}`);
    shader(gl.FRAGMENT_SHADER,`precision highp float;
      in vec2 uv;uniform sampler2D src;uniform vec3 start,endColor;uniform vec2 size;uniform float stroke;uniform vec3 outline;uniform bool tint;
      out vec4 result;void main(){
        float f=dot(uv*size,size)/dot(size,size);
        vec4 original=texture(src,uv);
        vec3 rgb=tint?mix(start,endColor,f):original.rgb;
        float a=original.a;
        if(stroke>0.0 && a<1.0){
          float edge=0.0;
          for(int i=0;i<48;i++){
            float angle=float(i)*6.2831853/48.0;
            float mask=texture(src,uv+stroke*vec2(cos(angle),sin(angle))/size).a;
            edge+=mask*(1.0-edge);
          }
          float behind=(1.0-a)*edge;
          rgb=(rgb*a+outline*behind)/max(a+behind,0.00001);
          a+=behind;
        }
        result=vec4(rgb,a);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const color=(name,hex)=>gl.uniform3fv(gl.getUniformLocation(program,name),hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255));
    return (canvas,ctx,l,unit)=>{
      const {width:w,height:h}=canvas;
      if(gl.isContextLost()||Math.max(w,h)>limit)return false;
      surface.width=w;surface.height=h;gl.viewport(0,0,w,h);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
      color('start',l.fill);color('endColor',l.gradient?l.endColor:l.fill);color('outline',l.outline);
      gl.uniform1i(gl.getUniformLocation(program,'tint'),l.gradient||l.smart&&l.kind!=='text'?1:0);
      gl.uniform1f(gl.getUniformLocation(program,'stroke'),unit*l.alphaStroke);
      gl.uniform2f(gl.getUniformLocation(program,'size'),w,h);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(gl.getError()!==gl.NO_ERROR)return false;
      ctx.clearRect(0,0,w,h);ctx.drawImage(surface,0,0);return true;
    };
  }
  function sanitize(layer,raw) {
    for(const [key,base] of Object.entries(defaults)){
      const v=raw[key];
      if(typeof v!==typeof base) continue;
      if(typeof v==='number' && Number.isFinite(v)) layer[key]=Math.max(['dx','dy'].includes(key)?-10:0,Math.min(key==='shadeOpacity'?100:12,v));
      else if(key==='frames'){
        if(Array.isArray(v))layer.frames=v.slice(0,60).filter(f=>f&&['time','x','y','size','angle','opacity'].every(k=>Number.isFinite(f[k]))).sort((a,b)=>a.time-b.time);
      } else if(typeof v==='boolean' || (key==='animation'?['none','pulse','bounce','spin','fade','drift','keyframes'].includes(v):/^#[0-9a-f]{6}$/i.test(v))) layer[key]=v;
    }
  }
  const sample=document.createElement('canvas');
  sample.width=48;sample.height=36;
  const probe=sample.getContext('2d',{willReadFrequently:true});
  function prepare(ctx,input,t,w,h) {
    const l={...defaults,...input};
    if(l.adaptive){l.smart=true;l.autoPlace=true;}
    if(l.smart || l.autoPlace) {
      probe.clearRect(0,0,48,36);probe.drawImage(ctx.canvas,0,0,48,36);
      const data=probe.getImageData(0,0,48,36).data;
      const candidates=l.autoPlace?[[82,84],[18,84],[82,16],[18,16],[50,84]]:[[l.x,l.y]];
      let best=Infinity;
      for(const [x,y] of candidates){
        let sum=0,sq=0;
        for(let j=-3;j<3;j++)for(let i=-6;i<6;i++){
          const k=4*(Math.max(0,Math.min(35,Math.round(y*.36)+j))*48+Math.max(0,Math.min(47,Math.round(x*.48)+i)));
          const v=data[k]*.2126+data[k+1]*.7152+data[k+2]*.0722;
          sum+=v;sq+=v*v;
        }
        const mean=sum/72,score=sq/72-mean*mean;
        if(score<best){
          best=score;l.x=x;l.y=y;
          if(l.adaptive){
            l.opacity=Math.min(100,(input.opacity??75)*(1+Math.min(.35,Math.sqrt(Math.max(0,score))/150)));
            l.shadow=input.shadow||score>650;
            l.shade=mean>140?'#ffffff':'#000000';
          }
          if(l.smart){l.fill=mean>140?'#101718':'#ffffff';l.outline=mean>140?'#ffffff':'#111111';l.gradient=false;}
        }
      }
    }
    const phase=t*2*Math.PI/Math.max(.25,l.speed);
    if(l.animation==='keyframes' && l.frames?.length){
      const time=t+l.start;
      const a=l.frames.findLast(f=>f.time<=time)||l.frames[0],b=l.frames.find(f=>f.time>=time)||l.frames.at(-1);
      const u=a===b?0:(time-a.time)/(b.time-a.time),ease=u*u*(3-2*u);
      for(const k of ['x','y','size','angle','opacity'])l[k]=a[k]+(b[k]-a[k])*ease;
    }
    if(l.animation==='bounce'){l.x=50+36*Math.sin(phase);l.y=50+35*Math.sin(phase*.7);}
    if(l.animation==='drift')l.x+=8*Math.sin(phase);
    if(l.animation==='spin')l.angle+=phase*180/Math.PI%360;
    if(l.animation==='pulse')l.opacity*=.72+.28*Math.cos(phase);
    if(l.animation==='fade')l.opacity*=Math.max(0,Math.min(1,t*2,((l.end??Infinity)-l.start-t)*2));
    return l;
  }
  function decorate(ctx,item,l,vars,w,h,build){
    if(!(l.glow2||l.shadow||l.alphaStroke||l.gradient||l.smart&&l.kind!=='text')) return item;
    const unit=Math.min(w,h)/100;
    const pad=Math.ceil(Math.max(l.alphaStroke*unit,2));
    const W=Math.ceil(item.width)+2*pad,H=Math.ceil(item.height)+2*pad;
    if(W*H>20000000||Math.max(W,H)>16384)return item;
    const c=document.createElement('canvas');c.width=W;c.height=H;
    const b=c.getContext('2d');
    const flat=build(b,{...l,shadow:false},vars,w,h);
    if(!flat)return item;
    b.translate(W/2,H/2);flat.paint();b.resetTransform();
    let accelerated=false;
    if((l.alphaStroke||l.gradient||l.smart&&l.kind!=='text')&&NDT.read('gpu',true)){
      try{
        if(gpu===undefined)gpu=buildEffects();
        if(gpu)accelerated=gpu(c,b,l,unit);
      }catch{gpu=null;}
    }
    if(!accelerated&&(l.gradient || l.smart&&l.kind!=='text')){
      b.globalCompositeOperation='source-in';
      const g=b.createLinearGradient(0,0,W,H);
      g.addColorStop(0,l.fill);g.addColorStop(1,l.gradient?l.endColor:l.fill);
      b.fillStyle=g;b.fillRect(0,0,W,H);
    }
    if(l.alphaStroke>0&&!accelerated){
      const mask=document.createElement('canvas');mask.width=W;mask.height=H;
      const m=mask.getContext('2d');m.drawImage(c,0,0);
      m.globalCompositeOperation='source-in';m.fillStyle=l.outline;m.fillRect(0,0,W,H);
      b.globalCompositeOperation='destination-over';
      const r=l.alphaStroke*unit;
      for(let i=0;i<48;i++)b.drawImage(mask,r*Math.cos(i*Math.PI/24),r*Math.sin(i*Math.PI/24));
    }
    return {...item,decorated:true,paint(){
      ctx.save();
      function shadow(color,blur,x=0,y=0){
        ctx.shadowColor=color;ctx.shadowBlur=unit*blur;
        ctx.shadowOffsetX=x*unit;ctx.shadowOffsetY=y*unit;
        ctx.drawImage(c,-W/2,-H/2);
      }
      if(l.shadow)shadow(l.shade+Math.round(l.shadeOpacity*2.55).toString(16).padStart(2,'0'),l.blur,l.dx,l.dy);
      if(l.glow2)shadow(l.halo,l.radius2);
      if(l.glow)shadow(l.glowColor,l.glowRadius);
      if(!l.glow&&!l.glow2&&!l.shadow)ctx.drawImage(c,-W/2,-H/2);
      ctx.restore();
    }};
  }
  NDT.fx={defaults,sanitize,prepare,decorate,bounds};
})();
