/* What the screens show, as lists of glowing lines and dots. No DOM here: each function takes data and the box to fill.
   An item is {xy, color} plus: width, level (brightness), levels and widths and tints (one per point), dots, and base (light falls from the line to this height). NaN in xy lifts the pen. */
const scenes=(()=>{
  const turn=Math.PI*2,mixInk=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),linear=hex=>[1,3,5].map(i=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
  const size=box=>({w:box.right-box.left,h:box.bottom-box.top,cx:(box.left+box.right)/2,cy:(box.top+box.bottom)/2});
  const flatLine=(box,y)=>[{xy:[box.left,y,box.right,y],color:palette.faint,width:2,level:.7}];
  let orbit=null,orbitKey=null;
  function attractor(chaos){
    if(orbitKey===chaos)return orbit;orbitKey=chaos;orbit=[];let x=.1,y=0,z=0;
    for(let n=0;n<5200;n++){const step=.006;x+=10*(y-x)*step;y+=(x*(28+(chaos-50)*.12-z)-y)*step;z+=(x*y-2.667*z)*step;if(n>=200)orbit.push(x,y,z-25)}return orbit;
  }
  // Turns the attractor in space. Parts away from the focal plane spread and dim like an unfocused lens, and a bright head runs along the path.
  function chaotic(box,{params,macros,phase}){
    const {w,h,cx,cy}=size(box),points=attractor(macros[0]),count=points.length/3,angle=.35+Math.sin(phase*.17)*.55,c=Math.cos(angle),s=Math.sin(angle),scale=Math.min(w/52,h/50),xy=new Float32Array(count*2),levels=new Float32Array(count),widths=new Float32Array(count),lead=(phase*(120+params[0]*9)+count*.6)%count;
    for(let i=0;i<count;i++){
      const x=points[i*3],y=points[i*3+1],z=points[i*3+2],depth=(y*c-x*s)/28,near=1/(1+depth*.28),blur=Math.abs(depth)*1.5,behind=(lead-i+count)%count;
      xy[i*2]=cx+(x*c+y*s)*scale*near;xy[i*2+1]=cy-z*scale*.94*near;widths[i]=1.15+blur;levels[i]=(.62-.2*depth)*(1.15/widths[i])**.8*(1+14*Math.exp(-behind/45)+1.2*Math.exp(-behind/600));
    }
    return[{xy,levels,widths,color:palette.mod}];
  }
  function euclidean(box,{params,macros,phase}){
    const {w,h,cx,cy}=size(box),steps=Math.round(params[1]*.31+1),beats=Math.round(steps*(params[2]/120+macros[1]/250)),items=[];
    for(let j=0;j<3;j++){
      const radius=Math.min(w,h)*(.19+j*.13),head=phase*.7+j,ring=[],levels=[],on=[],off=[],flashes=[];
      for(let i=0;i<=180;i++){const a=i/180*turn,behind=((head-a)%turn+turn)%turn;ring.push(cx+Math.cos(a)*radius,cy+Math.sin(a)*radius);levels.push(.22+1.5*Math.exp(-behind*2.6))}
      for(let s=0;s<steps;s++){const a=s/steps*turn-Math.PI/2,behind=((head-a)%turn+turn)%turn,p=[cx+Math.cos(a)*radius,cy+Math.sin(a)*radius];if(s*beats%steps<beats){on.push(...p);flashes.push(1+4*Math.exp(-behind*5))}else off.push(...p)}
      items.push({xy:ring,levels,width:1.6,color:palette.mod},{xy:on,dots:true,width:5,levels:flashes,color:palette.mod},{xy:off,dots:true,width:2.5,color:palette.line},{xy:[cx+Math.cos(head)*radius,cy+Math.sin(head)*radius],dots:true,width:5,level:2.6,color:palette.ink});
    }
    return items;
  }
  function cycles(box,{type,params,macros,phase}){
    const {w,h,cy}=size(box),layers=type===2?4:3,points=Math.ceil(w/1.5),items=[];
    for(let j=layers-1;j>=0;j--){
      const xy=new Float32Array((points+1)*2),levels=new Float32Array(points+1);
      for(let i=0;i<=points;i++){const x=i/points*w,t=i/points*Math.PI*(4+macros[1]/20)+phase*(.5+params[0]/40);let y=Math.sin(t+j*Math.PI/2+Math.sin(t*2)*macros[0]/100)*h*.3+Math.sin(t*3)*macros[3]/100*h*.08;if(type===3)y=Math.tanh(y/h*5)*h*.36;xy[i*2]=box.left+x;xy[i*2+1]=cy+y;levels[i]=1+.7*Math.cos(t*.5-phase*1.4)}
      items.push({xy,levels,width:j?1.4:2.8,level:j?.32:1.1,color:palette.mod});
    }
    return items;
  }
  const generator=(box,g)=>g.waveform||g.type>1?cycles(box,g):g.type===1?euclidean(box,g):chaotic(box,g);

  // The output holds still because each frame starts where the low layer rises through zero.
  function output(box,data){
    const {w,h,cy}=size(box);if(!data)return flatLine(box,cy);const {time,sub}=data,span=Math.floor(time.length*.6);let start=0;for(let i=1;i<time.length-span;i++)if(sub[i-1]<=0&&sub[i]>0){start=i;break}
    const trace=(samples,color,width,level)=>{const points=Math.min(span-1,Math.ceil(w*1.5)),xy=new Float32Array((points+1)*2),levels=new Float32Array(points+1);let before=cy;for(let i=0;i<=points;i++){const at=start+i/points*(span-1),n=Math.floor(at),v=samples[n]+((samples[n+1]??samples[n])-samples[n])*(at-n),y=cy-Math.max(-1.05,Math.min(1.05,v))*h*.47;xy[i*2]=box.left+i/points*w;xy[i*2+1]=y;levels[i]=1/(1+Math.abs(y-before)*.05);before=y}return{xy,levels,color,width,level}};
    return[trace(sub,palette.sub,2,.75),trace(time,palette.ink,2.6,1.35)];
  }
  // Coral below the point where the character layer splits from the sub, yellow above it. The thin line holds recent peaks.
  const low=linear(palette.sub),high=linear(palette.char);
  function spectrum(box,data,crossover,held){
    const {w,h}=size(box);if(!data)return flatLine(box,box.bottom-1);const {bins,rate,fft}=data,points=Math.ceil(w/2),xy=new Float32Array((points+1)*2),peaks=new Float32Array((points+1)*2),tints=[];
    const level=hz=>{const at=Math.min(bins.length-2,hz/rate*fft),n=Math.floor(at),t=at-n,[a,b,c,d]=[bins[Math.max(0,n-1)],bins[n],bins[n+1],bins[Math.min(bins.length-1,n+2)]].map(v=>Math.max(-120,v)),v=b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));return Math.max(0,Math.min(1,(v+100)/90))};
    for(let i=0;i<=points;i++){const hz=20*1000**(i/points),v=level(hz),x=box.left+i/points*w;held[i]=Math.max(v,(held[i]||0)-.006);xy[i*2]=peaks[i*2]=x;xy[i*2+1]=box.bottom-v*h*.97;peaks[i*2+1]=box.bottom-held[i]*h*.97-3;tints.push(mixInk(low,high,Math.max(0,Math.min(1,Math.log2(hz/crossover)/1.4+.5))))}
    return[{xy:peaks,tints,color:palette.char,width:1.3,level:.4},{xy,tints,color:palette.char,width:2.6,level:1.25,base:box.bottom}];
  }
  // Each column shows the peak, with a hotter core at the average level.
  function recording(box,samples,from,to){
    const {w,h,cy}=size(box);if(!samples)return flatLine(box,cy);const inside=[],outside=[],cores=[],each=Math.max(1,Math.floor(samples.length*3/w/160));
    for(let x=1;x<w;x+=3){let peak=0,sum=0,n=0;for(let i=Math.floor(x/w*samples.length),end=Math.min(samples.length,Math.floor((x+3)/w*samples.length));i<end;i+=each){const v=Math.abs(samples[i]);peak=Math.max(peak,v);sum+=v*v;n++}const at=box.left+x,tall=.6+peak*h*.46,core=Math.sqrt(sum/(n||1))*h*.46;(x/w>=from&&x/w<=to?inside:outside).push(at,cy-tall,at,cy+tall,NaN,NaN);if(x/w>=from&&x/w<=to)cores.push(at,cy-core,at,cy+core,NaN,NaN)}
    const edge=v=>box.left+Math.max(.002,Math.min(.998,v))*w;return[{xy:outside,color:palette.line,width:1.8,level:.8},{xy:inside,color:palette.char,width:1.8,level:.6},{xy:cores,color:palette.char,width:1.8,level:1.1},{xy:[edge(from),box.top,edge(from),box.bottom,NaN,NaN,edge(to),box.top,edge(to),box.bottom],color:palette.ink,width:2,level:.9}];
  }

  // Turns the paths from drawings.js into points. They use only M, L, H, V, Q, and C.
  const flattened=new Map();
  function points(path){
    if(flattened.has(path))return flattened.get(path);const xy=[];let x=0,y=0;
    for(const [,command,rest]of path.matchAll(/([MLHVQC])([^MLHVQCZ]*)/g)){
      const n=rest.trim().split(/[\s,]+/).map(Number);if(command==='M'&&xy.length)xy.push(NaN,NaN);if(command==='H')n.push(y);if(command==='V')n.unshift(x);
      const curve=command==='Q'?4:command==='C'?6:0;
      if(!curve){[x,y]=n;xy.push(x,y);continue}
      for(let i=1;i<=48;i++){const t=i/48,u=1-t,k=curve===4?[u*u,2*u*t,t*t]:[u*u*u,3*u*u*t,3*u*t*t,t*t*t],p=[x,y,...n];xy.push(k.reduce((a,v,j)=>a+v*p[j*2],0),k.reduce((a,v,j)=>a+v*p[j*2+1],0))}[x,y]=n.slice(-2);
    }
    if(flattened.size>24)flattened.clear();flattened.set(path,xy);return xy;
  }
  const looks={sub:{line:palette.sub},routes:{line:palette.mod},space:{second:palette.ink}};
  // sweep runs from 0 to 1 while a sound plays, and carries a pulse of light along the lines.
  function module(box,name,art,sweep=null){
    const {w,h}=size(box),fit=path=>points(path).map((v,i)=>i%2?box.top+v/240*h:box.left+v/800*w),items=[];
    for(const [part,color,width,level]of[['guide',palette.faint,1.8,.75],['second',palette.char,2,1],['line',palette.char,3,1.15]]){
      if(!art[part])continue;const item={xy:fit(art[part]),color:looks[name]?.[part]||color,width,level};if(part==='line'&&art.fill)item.base=box.bottom;
      if(sweep!==null&&part!=='guide'){item.levels=[];for(let i=0;i<item.xy.length;i+=2){const behind=(sweep-(item.xy[i]-box.left)/w+1)%1||0;item.levels.push(1+2.6*Math.max(0,Math.min(1,behind*14))*Math.exp(-behind*9))}}
      items.push(item);
    }
    return items;
  }
  return{generator,output,spectrum,recording,module};
})();
