/* Reads a downloaded patch backup. The file is untrusted: only known fields are rebuilt, and nothing here touches the DOM. */
const patchChoices={bank:bassBanks,wave:['sine','saw','square','triangle','metal','hollow'],waveB:['sine','saw','square','triangle','metal','hollow'],subWave:['sine','triangle'],filterType:['lowpass','bandpass','highpass','notch'],distortion:['saturate','clip','asymmetric','fold','phase'],solo:['mix','sub','character'],quality:[1,2,4],bendRange:[2,12,24],subOctave:[0,-1,-2],delayBeats:[.25,.5,.75,1,1.5],division:[2,3,4,6],captureBars:[1,2]};
const patchLimits={root:[0,127],subLevel:[0,1],charLevel:[0,1],sequenceGate:[.05,1]};
const stepLimits={note:[-24,24],velocity:[.05,1],gate:[.05,1],repeats:[1,8],fm:[-1,12],cutoff:[-1,16000]};
function readPatchFile(text){
  const damaged=part=>{throw Error('This backup is damaged: '+part+'.')};
  const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const number=(v,min,max,part)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):damaged(part);
  const flag=(v,part)=>typeof v==='boolean'?v:damaged(part);
  const plain=(v,max)=>typeof v==='string'?v.replace(/[<>&"'`]/g,'').trim().slice(0,max):'';
  let raw;try{raw=JSON.parse(text)}catch{throw Error('This is not a JSON file, or it is cut off.')}
  if(!isObject(raw)||!Array.isArray(raw.gens)||!Array.isArray(raw.macros)||!Array.isArray(raw.routes))throw Error('This file is not an intergr8 patch.');
  if(raw.gens.length<1||raw.gens.length>8)damaged('generator count');
  const gens=raw.gens.map((g,i)=>{const part='generator '+(i+1);if(!isObject(g)||!types.includes(g.type)||!Array.isArray(g.params)||g.params.length!==4)damaged(part);const algorithm=g.algorithm??'Lorenz';if(!['Lorenz','Rössler','Logistic','Hénon'].includes(algorithm))damaged(part);return{type:g.type,name:plain(g.name,60)||g.type,params:g.params.map(v=>number(v,0,100,part)),muted:flag(g.muted??false,part),algorithm}});
  if(raw.macros.length!==6)damaged('macro count');
  const macros=raw.macros.map((v,i)=>number(v,0,100,'macro '+(i+1)));
  const routes=raw.routes.map((r,i)=>{const part='connection '+(i+1);if(!isObject(r)||!gens[r.from]||!gens[r.to]||!Number.isInteger(r.from)||!Number.isInteger(r.to))damaged(part);const route={from:r.from,to:r.to,depth:number(r.depth,-100,100,part),lag:number(r.lag,0,100,part),bipolar:flag(r.bipolar,part)};
    if(r.target!==undefined)route.target=typeof r.target==='string'&&/^(gen:[0-7]:[0-3]|[a-zA-Z]+)$/.test(r.target)?r.target:damaged(part);
    if(r.curve!==undefined)route.curve=['linear','exponential','stepped'].includes(r.curve)?r.curve:damaged(part);
    if(r.invert!==undefined)route.invert=flag(r.invert,part);return route});
  const preset=raw.preset??0;if(!patchDefs[preset]||!Number.isInteger(preset))damaged('preset');
  const patch={selected:gens[raw.selected]?+raw.selected:0,preset,macros,gens,routes,bpm:number(raw.bpm??120,30,240,'tempo'),sync:flag(raw.sync??true,'sync'),volume:number(raw.volume??45,0,100,'level'),softclip:flag(raw.softclip??true,'soft clip')};
  // Backups from before the bass engine have no bass settings; render() supplies the bank defaults.
  if(raw.bass!==undefined)patch.bass=isObject(raw.bass)?readBass(raw.bass,bankSettings(preset)):damaged('bass settings');
  return{patch,name:typeof raw.patchTitle==='string'?raw.patchTitle.trim().slice(0,60):'',id:typeof raw.savedId==='string'?raw.savedId.slice(0,60):''};

  function readBass(source,fallback){
    const bass={};
    for(const [key,initial] of Object.entries(fallback)){
      const v=source[key];
      if(v===undefined)bass[key]=initial;
      else if(key==='steps')bass.steps=readSteps(v);
      else if(key==='sample')bass.sample=v===null?null:readSample(v);
      else if(key==='fxOrder')bass.fxOrder=Array.isArray(v)&&v.length===initial.length&&initial.every(name=>v.includes(name))?[...v]:damaged(key);
      else if(patchChoices[key])bass[key]=patchChoices[key].includes(v)?v:damaged(key);
      else if(typeof initial==='boolean')bass[key]=flag(v,key);
      else{const [min,max]=patchLimits[key]||rangeSpec[key].slice(1,3);bass[key]=number(v,min,max,key)}
    }
    return bass;
  }
  function readSteps(steps){
    if(!Array.isArray(steps)||steps.length!==16)damaged('step count');
    return steps.map((s,i)=>{const part='step '+(i+1);if(!isObject(s))damaged(part);const step={on:flag(s.on,part)};for(const [key,[min,max]] of Object.entries(stepLimits))step[key]=number(s[key],min,max,part);return step});
  }
  function readSample(s){
    const part='captured audio';if(!isObject(s)||typeof s.data!=='string'||!s.data)damaged(part);
    let bytes;try{bytes=atob(s.data).length}catch{damaged(part)}
    const rate=number(s.rate,8000,192000,part);if(!bytes||bytes%2||bytes>rate*2*8+2)damaged(part);
    return{id:plain(s.id,60)||'audio-'+Date.now(),data:s.data,rate,root:number(s.root,0,127,part),length:bytes/2};
  }
}
