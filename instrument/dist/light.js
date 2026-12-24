/* Draws scenes as light: beams in high dynamic range on the GPU, then trails, bloom, lens, and tone mapping.
   A scene is a list of items from scenes.js. Browsers without WebGL 2 get the same scene as plain canvas lines. */
const light=(()=>{
  const channel=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,inks=new Map();
  const ink=hex=>{if(!inks.has(hex))inks.set(hex,[1,3,5].map(i=>channel(parseInt(hex.slice(i,i+2),16)/255)));return inks.get(hex)};
  const still=()=>!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const head='#version 300 es\nprecision highp float;precision highp int;\n';
  // One quad per segment. The beam is a Gaussian spot integrated along the segment, so joints never brighten or break.
  const beamVertex=head+`layout(location=0)in vec4 ends;layout(location=1)in vec2 spots;layout(location=2)in vec3 from;layout(location=3)in vec3 to;uniform vec2 size;
out vec2 at;out vec3 near,far;out vec2 spot;flat out float span;
void main(){vec2 d=ends.zw-ends.xy;span=length(d);vec2 along=span>1e-4?d/span:vec2(1,0),across=vec2(-along.y,along.x);float pad=max(spots.x,spots.y)*3.5+1.;
vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);at=vec2(mix(-pad,span+pad,corner.x),mix(-pad,pad,corner.y));near=from;far=to;spot=spots;
vec2 p=(ends.xy+along*at.x+across*at.y)/size;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1);}`;
  const beamFragment=head+`in vec2 at;in vec3 near,far;in vec2 spot;flat in float span;out vec4 color;
float erf(float x){float a=abs(x),t=1.+(.278393+(.230389+.078108*a*a)*a)*a;t*=t;return sign(x)*(1.-1./(t*t));}
void main(){if(span<1e-4){float r=length(at);color=vec4(near*(1.-smoothstep(spot.x-.75,spot.x+.75,r)),1);return;}
float t=clamp(at.x/span,0.,1.),s=mix(spot.x,spot.y,t),k=.70711/s;
color=vec4(mix(near,far,t)*exp(-at.y*at.y*k*k)*.5*(erf(at.x*k)-erf((at.x-span)*k)),1);}`;
  const curtainVertex=head+`layout(location=0)in vec2 p;layout(location=1)in vec3 c;uniform vec2 size;out vec3 tint;void main(){tint=c;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0,1);}`;
  const curtainFragment=head+`in vec3 tint;out vec4 color;void main(){color=vec4(tint,1);}`;
  const screenVertex=head+`out vec2 uv;void main(){uv=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}`;
  const pass=body=>head+'in vec2 uv;out vec4 color;uniform sampler2D a,b,c;uniform vec2 texel;uniform float amount;\n'+body;
  const trailFragment=pass(`void main(){color=vec4(max(texture(a,uv).rgb,texture(b,uv).rgb*amount-.0004),1);}`);
  const downFragment=pass(`vec3 s(float x,float y){return texture(a,uv+texel*vec2(x,y)).rgb;}
void main(){color=vec4(s(0.,0.)*.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125+(s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125,1);}`);
  const upFragment=pass(`vec3 s(float x,float y){return texture(a,uv+texel*vec2(x,y)).rgb;}
void main(){color=vec4((s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))/16.*amount,1);}`);
  // a: this frame, b: trails, c: bloom. Hue is kept while brightness rolls off, and only the hottest cores turn white.
  const finishFragment=pass(`uniform vec3 ground;uniform float time;
vec3 lit(vec2 p){return texture(a,p).rgb+texture(b,p).rgb*.45+texture(c,p).rgb*amount;}
float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec2 out_=uv-.5,shift=out_*dot(out_,out_)*texel*2.5;vec3 l=vec3(lit(uv+shift).r,lit(uv).g,lit(uv-shift).b);
float peak=max(max(l.r,l.g),max(l.b,1e-5)),shown=1.-exp(-peak*1.6);vec3 beam=mix(l/peak,vec3(1),smoothstep(1.6,7.,peak)*.55)*shown;
vec3 back=ground*(1.22-dot(out_,out_)*1.15);vec3 mixed=back*(1.-shown*.85)+beam;
vec3 display=mix(mixed*12.92,1.055*pow(max(mixed,0.),vec3(1./2.4))-.055,step(.0031308,mixed));
color=vec4(display+(noise(gl_FragCoord.xy+time)-.5)/170.,1);}`);

  function gpu(canvas){
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'high-performance'});if(!gl)return null;
    const half=()=>gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float');if(!half())return {unsupported:true};
    const levels=5,beamStride=12,curtainStride=5;let programs,targets,beams,curtains,beamArray,curtainArray,empty,width=0,height=0,fresh=true;
    let beamData=new Float32Array(beamStride*4096),curtainData=new Float32Array(curtainStride*6*1024);
    const grow=(data,length)=>{if(length<=data.length)return data;const next=new Float32Array(Math.max(length,data.length*2));next.set(data);return next};
    function program(vertex,fragment){
      const p=gl.createProgram();for(const [type,source]of[[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);gl.attachShader(p,s)}
      gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw Error(gl.getProgramInfoLog(p)||gl.getAttachedShaders(p).map(s=>gl.getShaderInfoLog(s)).join());
      const at={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const {name}=gl.getActiveUniform(p,i);at[name]=gl.getUniformLocation(p,name)}return{p,at};
    }
    function start(){
      half(); // A restored context forgets its extensions.
      programs={beam:program(beamVertex,beamFragment),curtain:program(curtainVertex,curtainFragment),trail:program(screenVertex,trailFragment),down:program(screenVertex,downFragment),up:program(screenVertex,upFragment),finish:program(screenVertex,finishFragment)};
      const layout=(stride,sizes,each)=>{const array=gl.createVertexArray(),buffer=gl.createBuffer();gl.bindVertexArray(array);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);let offset=0;sizes.forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,offset*4);gl.vertexAttribDivisor(i,each);offset+=n});return[array,buffer]};
      [beamArray,beams]=layout(beamStride,[4,2,3,3],1);[curtainArray,curtains]=layout(curtainStride,[2,3],0);empty=gl.createVertexArray();targets=null;width=0;
    }
    function target(w,h){const texture=gl.createTexture(),frame=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,w,h);for(const [key,value]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,value);gl.bindFramebuffer(gl.FRAMEBUFFER,frame);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);return{texture,frame,w,h}}
    function resize(w,h){
      if(w===width&&h===height)return;for(const t of targets?[targets.scene,...targets.trail,...targets.bloom]:[]){gl.deleteTexture(t.texture);gl.deleteFramebuffer(t.frame)}
      width=canvas.width=w;height=canvas.height=h;const halve=n=>i=>Math.max(1,n>>i+1);targets={scene:target(w,h),trail:[target(w,h),target(w,h)],bloom:Array.from({length:levels},(_,i)=>target(halve(w)(i),halve(h)(i)))};fresh=true;
    }
    function run({p,at},to,inputs,values={}){
      gl.bindFramebuffer(gl.FRAMEBUFFER,to?.frame||null);gl.viewport(0,0,to?.w||width,to?.h||height);gl.useProgram(p);inputs.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t.texture);gl.uniform1i(at['abc'[i]],i)});
      if(at.texel)gl.uniform2f(at.texel,1/inputs[0].w,1/inputs[0].h);for(const key in values)Array.isArray(values[key])?gl.uniform3fv(at[key],values[key]):gl.uniform1f(at[key],values[key]);gl.drawArrays(gl.TRIANGLES,0,3);
    }
    function load(items,scale){
      let segments=0,corners=0;
      for(const item of items){
        const {xy,dots,base,width:line=2,level=1,levels:each,widths,tints}=item,count=xy.length/2,color=ink(item.color);
        const spot=i=>Math.max(dots?.8:.5,(widths?widths[i]:line)*scale*(dots?1:.36)),glow=i=>level*(each?each[i]:1),tint=i=>tints?tints[i]:color;
        beamData=grow(beamData,(segments+count)*beamStride);
        for(let i=dots?0:1;i<count;i++){
          const j=dots?i:i-1,x0=xy[j*2],x1=xy[i*2];if(x0!==x0||x1!==x1)continue;const o=segments++*beamStride,a=glow(j),b=glow(i),c=tint(j),d=tint(i);
          beamData[o]=x0*scale;beamData[o+1]=xy[j*2+1]*scale;beamData[o+2]=x1*scale;beamData[o+3]=xy[i*2+1]*scale;beamData[o+4]=spot(j);beamData[o+5]=spot(i);
          for(let k=0;k<3;k++){beamData[o+6+k]=c[k]*a;beamData[o+9+k]=d[k]*b}
        }
        if(base===undefined)continue;curtainData=grow(curtainData,(corners+count*6)*curtainStride);
        for(let i=1;i<count;i++){if(xy[i*2]!==xy[i*2]||xy[i*2-2]!==xy[i*2-2])continue;for(const [k,foot]of[[i-1,0],[i,0],[i-1,1],[i-1,1],[i,0],[i,1]]){const o=corners++*curtainStride,c=tint(k),g=foot?0:.055*glow(k);curtainData[o]=xy[k*2]*scale;curtainData[o+1]=(foot?base:Math.min(base,xy[k*2+1]))*scale;for(let n=0;n<3;n++)curtainData[o+2+n]=c[n]*g}}
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,beams);gl.bufferData(gl.ARRAY_BUFFER,beamData.subarray(0,segments*beamStride),gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,curtains);gl.bufferData(gl.ARRAY_BUFFER,curtainData.subarray(0,corners*curtainStride),gl.DYNAMIC_DRAW);return{segments,corners};
    }
    function draw(items,{w,h,scale,dt,time,bloom=1}){
      if(gl.isContextLost())return;resize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));const {segments,corners}=load(items,scale),{scene,trail,bloom:chain}=targets;
      gl.bindFramebuffer(gl.FRAMEBUFFER,scene.frame);gl.viewport(0,0,width,height);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      gl.useProgram(programs.curtain.p);gl.uniform2f(programs.curtain.at.size,width,height);gl.bindVertexArray(curtainArray);if(corners)gl.drawArrays(gl.TRIANGLES,0,corners);
      gl.useProgram(programs.beam.p);gl.uniform2f(programs.beam.at.size,width,height);gl.bindVertexArray(beamArray);if(segments)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,segments);
      gl.disable(gl.BLEND);gl.bindVertexArray(empty);const [now,before]=trail;run(programs.trail,now,[scene,before],{amount:fresh||still()?0:Math.exp(-dt/.11)});trail.reverse();fresh=false;
      chain.forEach((t,i)=>run(programs.down,t,[i?chain[i-1]:scene]));gl.enable(gl.BLEND);for(let i=levels-1;i>0;i--)run(programs.up,chain[i-1],[chain[i]],{amount:.85});gl.disable(gl.BLEND);
      run(programs.finish,null,[scene,now,chain[0]],{amount:.2*bloom,ground:ink(palette.screen),time:time%1*61});
    }
    canvas.addEventListener('webglcontextlost',e=>e.preventDefault());canvas.addEventListener('webglcontextrestored',start);start();return{draw};
  }

  function flat(canvas){
    const ctx=canvas.getContext('2d'),css=c=>`rgb(${c.map(v=>Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055))).join()})`;
    return{draw(items,{w,h,scale}){
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);ctx.setTransform(scale,0,0,scale,0,0);ctx.lineJoin=ctx.lineCap='round';
      for(const {xy,dots,base,width=2,level=1,levels,color,tints}of items){
        const count=xy.length/2,paint=i=>{ctx.fillStyle=ctx.strokeStyle=tints?css(tints[i]):color;ctx.globalAlpha=Math.min(1,level*(levels?Math.max(.15,levels[i]):1))};ctx.lineWidth=width;
        if(dots){for(let i=0;i<count;i++){paint(i);ctx.beginPath();ctx.arc(xy[i*2],xy[i*2+1],width,0,Math.PI*2);ctx.fill()}continue}
        for(let i=1,open=0;i<=count;i++){const last=i===count||xy[i*2]!==xy[i*2];if(!last&&!((tints||levels)&&i-open>=24))continue;const end=last?i-1:i;if(end>open){ctx.beginPath();for(let k=open;k<=end;k++)ctx.lineTo(xy[k*2],xy[k*2+1]);paint(end);ctx.stroke();if(base!==undefined){ctx.lineTo(xy[end*2],base);ctx.lineTo(xy[open*2],base);ctx.globalAlpha*=.14;ctx.fill()}}open=last?i+1:i;if(last)i++}
      }
      ctx.globalAlpha=1;
    }};
  }

  // show(build) draws build(box) at the canvas's size. The box is the area inside the screen's padding, so light can spill past it.
  return function screen(canvas){
    let painter=null,box=null,last=0,slow=0,quality=1,recent=null;
    function measure(){const screen=canvas.closest('.screen'),w=canvas.clientWidth,h=canvas.clientHeight;if(!screen||!w||!h)return box=null;const style=getComputedStyle(screen),side=name=>parseFloat(style['padding'+name]);box={w,h,left:side('Left'),top:side('Top'),right:w-side('Right'),bottom:h-side('Bottom')}}
    function show(build,options={}){
      recent=[build,options];if(!box)measure();if(!box)return;
      if(!painter){try{painter=gpu(canvas)}catch(error){console.warn('Light renderer unavailable: '+error.message);painter={unsupported:true}}if(painter?.unsupported){const next=canvas.cloneNode();canvas.replaceWith(next);watch.disconnect();canvas=next;watch.observe(canvas);painter=null}painter=painter||flat(canvas)}
      const now=performance.now(),dt=Math.min(.1,(now-last)/1000);
      // A machine that cannot keep up gets fewer pixels before it gets fewer frames.
      if(now-last<500){slow=dt>.026?slow+1:Math.max(0,slow-2);if(slow>45&&quality>.5){quality-=.25;slow=0}}last=now;
      painter.draw(build(box),{...options,w:box.w,h:box.h,scale:Math.min(2,Math.max(1,devicePixelRatio||1))*quality,dt,time:now/1000});
    }
    const watch=new ResizeObserver(()=>{measure();if(box&&recent)show(...recent)});watch.observe(canvas);
    return{show,get canvas(){return canvas},measure};
  };
})();
