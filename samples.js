// Original landscapes generated locally for the demo. No network requests.
window.samplePhoto = async function samplePhoto(index) {
  const palettes = [
    ['#292d63','#b2789a','#ffad82','#ffdc99','#45305a','#111932'],
    ['#0c2442','#24708d','#83d6c8','#fff1b6','#0d5667','#061d2f'],
    ['#71596e','#de7c62','#f9b263','#ffefa4','#934343','#27172e'],
    ['#1d2141','#494687','#ad82c2','#fabfb2','#393967','#101127'],
    ['#33556c','#8296a0','#e8c2ac','#ffe8b2','#47596e','#182737']
  ];
  let seed = 392+index*853;
  function rand() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1600; c.height = 1000;
  const p = palettes[index], x = [1020,570,830,1180,420][index], y = [388,320,410,280,370][index];
  function gradient(from,to,colors,h) {
    const grad = g.createLinearGradient(0,from,0,to);
    colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v));
    g.fillStyle=grad; g.fillRect(0,from,1600,h);
  }
  gradient(0,560,p.slice(0,4),1000);
  for(let i=0;i<650;i++){
    g.fillStyle='rgba(255,245,222,'+rand()*.6+')';
    const r=rand()*2;g.fillRect(rand()*1600,rand()*305,r,r);
  }
  for(let i=0;i<180;i++){
    g.fillStyle='#ffdfa012';g.beginPath();
    g.ellipse(rand()*1600,200+rand()*300,rand()*240,rand()*3,-.045,0,7);g.fill();
  }
  const sun=g.createRadialGradient(x,y,65,x,y,390);
  sun.addColorStop(0,'#ffe59c99');sun.addColorStop(1,'#ffd88100');
  g.fillStyle=sun;g.fillRect(0,0,1600,700);
  g.fillStyle='#fff4cf';g.beginPath();g.arc(x,y,72,0,7);g.fill();
  function ridge(k,base,amp,color,trees) {
    const phase=rand()*8, pts=[];
    let jitter=0;
    for(let a=0;a<=1600;a++){
      jitter=jitter*.95+(rand()-.5)*4;
      let b=base+amp*(Math.sin(a/163+phase)*.28+Math.sin(a/75+phase)*.09+
        Math.sin(a/28+phase)*.032-Math.abs(a-x)/1180)+jitter;
      pts.push(b);
    }
    g.fillStyle=color;g.beginPath();g.moveTo(0,1000);
    pts.forEach((b,a)=>g.lineTo(a,b));g.lineTo(1600,1000);g.fill();
    if(trees) for(let a=0;a<1600;a+=2) pine(a,pts[a]+3,rand()*trees);
  }
  function pine(a,b,h) {
    g.fillRect(a-h*.012,b-h,h*.024,h);
    for(let j=1;j<=8;j++){
      const w=h*j*.022;
      g.beginPath();g.moveTo(a,b-h+j*h*.098-h*.12);
      g.lineTo(a-w*(.6+rand()*.5),b-h+j*h*.12);
      g.lineTo(a+w*(.6+rand()*.5),b-h+j*h*.12);g.fill();
    }
  }
  for(let k=0;k<5;k++){
    ridge(k,462+k*36,205-k*10,k<3?p[4]:p[5],k>1?6+k*3:0);
    gradient(280,638,['#ffbc9000',p[2]+'78'],360);
  }
  gradient(628,1000,[p[3],p[1],p[0],p[5]],372);
  for(let a=0;a<372;a++){
    const w=rand()*14;
    g.globalAlpha=.57;g.drawImage(c,0,627-a,1600,1,w-7,628+a,1600,1);
    g.globalAlpha=1;
    for(let t=0;t<12;t++){
      g.fillStyle=t===0?'#fff3bc9c':'#fff3bc1a';
      g.fillRect(t===0?x-70+rand()*120:rand()*1600,628+a,rand()*55+2,rand()*2);
    }
  }
  g.fillStyle=p[5];
  for(const side of [0,1]){
    g.save();if(side){g.translate(1600,0);g.scale(-1,1);}
    const edge=side?360:590;
    for(let a=0;a<edge;a++){
      const b=700+(edge-a)*.19+Math.sin(a*.022)*10+330*(a/edge)**4;
      g.fillRect(a,b,1,1000-b);
      if(a%5===0)pine(a,b+12,(edge-a)*(.08+rand()*.48));
    }
    g.restore();
  }
  g.strokeStyle=p[5];g.lineWidth=3;
  for(let i=0;i<8;i++){
    const a=x-210-rand()*200,b=y-70+rand()*80,s=5+rand()*11;
    g.beginPath();g.moveTo(a-s,b-s*.45);g.quadraticCurveTo(a-2,b-4,a,b);
    g.quadraticCurveTo(a+4,b-7,a+s,b-s*.65);g.stroke();
  }
  const pixels=g.getImageData(0,0,1600,1000);
  for(let i=0;i<pixels.data.length;i+=4){
    const n=(rand()-.5)*10;
    for(let j=0;j<3;j++)pixels.data[i+j]+=n;
  }
  g.putImageData(pixels,0,0);
  const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.94));
  return new File([blob],['Afterglow','Lagoon','Solstice','Blue hour','Mist'][index]+'.jpg',{type:blob.type});
};
