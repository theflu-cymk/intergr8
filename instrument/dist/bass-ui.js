/* intergr8 bass instrument. Audio runs in bass-worklet.js; this file owns UI/MIDI. */
const bassBanks=['Deep UK','Wobble','Brostep','Tearout'];
function bankSettings(index){
  const p=MotherBassDefaults();p.bank=bassBanks[index];
  if(index===1)Object.assign(p,{wave:'saw',waveB:'sine',fm:1.5,morph:.18,cutoff:1600,filterEnv:2.5,resonance:2.4,midDrive:.45,distortionMix:.7,subLevel:.65,charLevel:.65,division:2,swing:.04});
  if(index===2)Object.assign(p,{wave:'metal',waveB:'sine',fm:3.5,ratio:1.5,feedback:.2,warp:.35,vowel:.25,vowelMix:.7,cutoff:4500,filterEnv:.6,combMix:.2,midDrive:.6,highDrive:.4,compression:.6,dispersion:.3,width:.35,transient:.23,charLevel:.75,delayMix:.08,legato:false});
  if(index===3)Object.assign(p,{wave:'metal',waveB:'square',fm:5.5,ratio:3,feedback:.35,warp:.48,attack:.002,decay:.12,sustain:.45,release:.07,transient:.5,transientTime:.022,pitchEnv:16,pitchTime:.022,cutoff:7200,filterEnv:.3,combMix:.48,combFreq:260,combFeedback:.6,dispersion:.65,distortion:'clip',midDrive:.85,highDrive:.6,compression:.7,charLevel:.7,subLevel:.72,delayMix:.03,width:.25,legato:false,division:6});
  p.steps=p.steps.map((s,i)=>({...s,on:index===3?i%2===0:index===2?i%3===0:s.on,note:index===3&&i===12?7:s.note,repeats:index===3?2:1}));return p;
}
patchDefs.forEach((p,i)=>{p[0]=['Sub pressure','Half-time wobble','Vowel growl','Metal barrage'][i];p[2]=bassBanks[i].toUpperCase()});
const hadBass=!!state.bass;state.bass={...bankSettings(state.preset),...state.bass};
let bassContext,bassNode,bootPromise,transportOn=false,latestStatus={step:-1},selectedBassTab='osc',renderedMode=state.mode,selectedStep=0;
let sampleCache=null,sentSampleId=null,autoCaptureTransport=false,keyboardBase=36,analysisFrame=0;
const heldKeys=new Set(),midiInputs=new Map();
let analyser,analyserSub,leftAnalyser,rightAnalyser,frequencyData,timeData,subData,leftData,rightData;
let lastConfig='',syncScheduled=false;
const noteNames=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const noteName=n=>noteNames[((n%12)+12)%12]+(Math.floor(n/12)-1);
const rangeSpec={
  glide:['Glide',0,.5,.001,'s'],ratio:['FM ratio',.125,16,.125,'×'],fine:['Modulator offset',-30,30,.1,'Hz'],fm:['FM amount',0,12,.01,''],feedback:['FM feedback',0,.9,.01,''],warp:['Phase warp',0,1,.01,''],morph:['Hollow morph',0,1,.01,''],
  root:['Root note',24,60,1,''],
  attack:['Attack',.001,1,.001,'s'],decay:['Decay',.01,2,.01,'s'],sustain:['Sustain',0,1,.01,''],release:['Release',.01,2,.01,'s'],subAttack:['Sub attack',.002,.3,.001,'s'],subRelease:['Sub release',.01,1,.01,'s'],subSat:['Sub saturation',0,1,.01,''],
  transient:['Attack layer',0,1,.01,''],transientTime:['Attack length',.003,.2,.001,'s'],pitchEnv:['Pitch attack',0,36,.1,'st'],pitchTime:['Pitch decay',.003,.3,.001,'s'],
  cutoff:['Filter cutoff',30,16000,1,'Hz'],resonance:['Resonance',.5,12,.1,''],filterEnv:['Filter envelope',0,5,.01,'oct'],vowel:['Vowel position',0,1,.01,''],vowelMix:['Vowel mix',0,1,.01,''],combMix:['Comb mix',0,1,.01,''],combFreq:['Comb frequency',30,2000,1,'Hz'],combFeedback:['Comb feedback',0,.85,.01,''],
  dispersion:['Dispersion mix',0,1,.01,''],dispersionFreq:['Dispersion frequency',40,4000,1,'Hz'],dispersionPinch:['Dispersion focus',0,1,.01,''],
  lowDrive:['Low-band drive',0,1,.01,''],midDrive:['Mid-band drive',0,1,.01,''],highDrive:['High-band drive',0,1,.01,''],distortionMix:['Parallel distortion',0,1,.01,''],crossover:['Character low cut',40,240,1,'Hz'],highCross:['High crossover',600,6000,1,'Hz'],preHP:['Pre-drive high pass',20,1200,1,'Hz'],postLP:['Post-drive low pass',500,18000,1,'Hz'],compression:['Multiband dynamics',0,1,.01,''],
  delayMix:['Dub delay mix',0,.7,.01,''],delayFeedback:['Delay feedback',0,.7,.01,''],delayTone:['Delay low pass',300,6000,1,'Hz'],width:['Character width',0,1,.01,''],
  swing:['Swing',0,.45,.01,''],sampleStart:['Region start',0,.97,.01,''],sampleEnd:['Region end',.03,1,.01,''],sampleStretch:['Time stretch',.25,4,.01,'×'],sampleBlend:['Resample blend',0,1,.01,'']
};
const valueText=(key,v)=>{if(key==='root')return noteName(v);const spec=rangeSpec[key];if(!spec)return String(v);return (spec[4]==='Hz'?Math.round(v).toLocaleString():Number(v).toFixed(spec[2]>10?1:2))+(spec[4]?' '+spec[4]:'')};
function field(key){const [,min,max,step]=rangeSpec[key];return dial(key,`id="bass-${key}" data-bass="${key}"`,{min,max,step,value:state.bass[key]})}
function selectField(key,options){return chooser(key,`id="bass-${key}" data-bass-select="${key}"`,options,state.bass[key])}
function checkField(key){return toggle(key,`data-bass-check="${key}"`,state.bass[key])}
const stepSpec={note:[-24,24,1],velocity:[.05,1,.05],gate:[.05,1,.05],repeats:[1,8,1],fm:[-1,12,.1],cutoff:[-1,16000,1]};
const drawing=(name,label)=>`<div class="plot" data-drawing="${name}" role="img" aria-label="${label}"></div>`;
const bassPage=(name,screen,controls,extra='')=>`<div class="bass-page" data-page="${name}" role="tabpanel" aria-label="${guide['tab:'+name][0]}"><div class="screen">${screen}</div><div class="controls">${controls}</div>${extra}</div>`;
function renderBass(){
  state.bass={...bankSettings(state.preset),...state.bass};const p=state.bass;
  const waves=['sine','saw','square','triangle','metal','hollow'].map(x=>[x,x[0].toUpperCase()+x.slice(1)]),fields=(...keys)=>keys.map(field).join('');
  $('#bassPages').innerHTML=
    bassPage('osc',drawing('osc','Shape of the voice'),selectField('wave',waves)+selectField('waveB',waves)+fields('morph','warp','ratio','fine','fm','feedback'))+
    bassPage('env',drawing('env','Shape of each note'),fields('attack','decay','sustain','release','glide')+checkField('legato')+checkField('phaseReset')+selectField('bendRange',[[2,'±2 semitones'],[12,'±12 semitones'],[24,'±24 semitones']]))+
    bassPage('sub',drawing('sub','Sub layer and attack'),selectField('subWave',[['sine','Sine'],['triangle','Triangle']])+selectField('subOctave',[[0,'Fundamental'],[-1,'−1 octave'],[-2,'−2 octaves']])+fields('subAttack','subRelease','subSat','transient','transientTime','pitchEnv','pitchTime'))+
    bassPage('filter',drawing('filter','Filter curve'),selectField('filterType',[['lowpass','Low pass'],['bandpass','Band pass'],['highpass','High pass'],['notch','Notch']])+fields('cutoff','resonance','filterEnv'))+
    bassPage('vowel',drawing('vowel','Vowel, comb, and dispersion'),fields('vowel','vowelMix','combMix','combFreq','combFeedback','dispersion','dispersionFreq','dispersionPinch'))+
    bassPage('drive',drawing('drive','Driven sound against the clean sound'),selectField('distortion',[['saturate','Saturation'],['clip','Hard clip'],['asymmetric','Asymmetric'],['fold','Wavefold'],['phase','Phase distortion']])+fields('lowDrive','midDrive','highDrive','distortionMix','compression','crossover','highCross','preHP','postLP')+selectField('quality',[[1,'1×, lightest'],[2,'2×'],[4,'4×, cleanest']]),'<div id="fxOrder" class="fx-order" role="group" aria-label="Order of effects"></div>')+
    bassPage('space',drawing('space','Echoes and width'),selectField('delayBeats',[[.25,'1/16'],[.5,'1/8'],[.75,'Dotted 1/8'],[1,'1/4'],[1.5,'Dotted 1/4']])+fields('delayMix','delayFeedback','delayTone','width'))+
    bassPage('phrase','<div class="phrase-grid" id="phraseGrid"></div>',checkField('seqEnabled')+chooser('division','id="phraseDivision"',[[2,'1/8'],[4,'1/16'],[3,'1/8 triplet'],[6,'1/16 triplet']],p.division)+fields('root','swing')+'<span id="stepDetail"></span>'+action('phraseShift')+action('phraseVariation')+action('phraseClear'))+
    bassPage('sample',drawing('sample','Recording and selected region')+'<span class="capture-state" id="captureState"></span>',action('capturePhrase')+chooser('captureBars','id="captureBars"',[[1,'1 bar'],[2,'2 bars']],p.captureBars)+checkField('captureSub')+fields('sampleStart','sampleEnd','sampleStretch','sampleBlend')+checkField('sampleReverse')+`<label class="action char" data-tip="sampleImport">${guideIcon('sampleImport')}<input class="file-input" id="sampleImport" type="file" accept="audio/*" aria-label="Import audio"></label>`+action('exportSample'));
  $$('[data-bass]').forEach(el=>el.oninput=()=>{const key=el.dataset.bass;p[key]=+el.value;if(key==='sampleStart'&&p.sampleEnd<=p.sampleStart+.02)p.sampleEnd=Math.min(1,p.sampleStart+.03);if(key==='sampleEnd'&&p.sampleStart>=p.sampleEnd-.02)p.sampleStart=Math.max(0,p.sampleEnd-.03);if(key==='sampleStart'||key==='sampleEnd')for(const boundary of ['sampleStart','sampleEnd'])$('#bass-'+boundary).value=p[boundary];changedBass();if(key.startsWith('sample'))drawSample()});
  $$('[data-bass-select]').forEach(el=>el.onchange=()=>{const key=el.dataset.bassSelect;p[key]=['quality','bendRange','subOctave','delayBeats'].includes(key)?+el.value:el.value;changedBass()});
  $$('[data-bass-check]').forEach(el=>el.onchange=()=>{p[el.dataset.bassCheck]=el.checked;changedBass();if(el.dataset.bassCheck==='sampleReverse')drawSample()});
  $('#phraseDivision').onchange=e=>{p.division=+e.target.value;changedBass()};
  $('#phraseShift').onclick=()=>{p.steps.unshift(p.steps.pop());renderPhrase();changedBass()};$('#phraseVariation').onclick=()=>{p.steps=p.steps.map(s=>({...s,on:Math.random()<.55,repeats:Math.random()<.2?2:1}));renderPhrase();changedBass()};$('#phraseClear').onclick=()=>{p.steps.forEach(s=>s.on=false);renderPhrase();changedBass()};
  $('#captureBars').onchange=e=>{p.captureBars=+e.target.value;changedBass()};$('#capturePhrase').onclick=capturePhrase;$('#exportSample').onclick=exportSample;$('#sampleImport').onchange=importSample;
  $('#subLevel').value=p.subLevel;$('#charLevel').value=p.charLevel;$('#layerSolo').value=p.solo;$('#fxBypass').checked=p.bypass;$('#gainMatch').checked=p.gainMatch;$('#lockSub').checked=p.lockSub;$('#lockRhythm').checked=p.lockRhythm;
  if(state.mode!==renderedMode){renderedMode=state.mode;if(renderedMode==='Advanced')selectedBassTab='routes'}
  renderPhrase();renderFxOrder();showBassTab(selectedBassTab);syncAudio();
}
function changedBass(){updatePatchIdentity();syncAudio()}
function showBassTab(tab){if(tab==='routes'&&state.mode!=='Advanced')tab='osc';selectedBassTab=tab;$$('[data-page]').forEach(p=>p.hidden=p.dataset.page!==tab);$$('[data-bass-tab]').forEach(b=>{b.setAttribute('aria-selected',b.dataset.bassTab===tab);b.tabIndex=b.dataset.bassTab===tab?0:-1});if(tab==='sample')drawSample()}
$$('[data-bass-tab]').forEach(b=>b.onclick=()=>showBassTab(b.dataset.bassTab));
function renderFxOrder(){const holder=$('#fxOrder');holder.hidden=state.mode!=='Advanced';holder.innerHTML=state.bass.fxOrder.map((name,i)=>`<div>${action('fx:earlier',`data-fx-up="${i}"`,`Move ${name} earlier`,i===0)}<span class="fx-block" data-tip="fx:${name}" role="img" aria-label="${guide['fx:'+name][0]}">${guideIcon('fx:'+name)}</span>${action('fx:later',`data-fx-down="${i}"`,`Move ${name} later`,i===state.bass.fxOrder.length-1)}</div>`).join('');$$('[data-fx-up],[data-fx-down]').forEach(b=>b.onclick=()=>{const i=+(b.dataset.fxUp??b.dataset.fxDown),j=i+(b.dataset.fxUp!==undefined?-1:1);[state.bass.fxOrder[i],state.bass.fxOrder[j]]=[state.bass.fxOrder[j],state.bass.fxOrder[i]];renderFxOrder();changedBass()})}
function renderPhrase(){
  const p=state.bass;$('#phraseGrid').innerHTML=p.steps.map((s,i)=>`<div class="phrase-step" data-step-cell="${i}"><button type="button" class="step-bar" data-tip="step" data-step="${i}" aria-label="Edit step ${i+1}"><span></span></button><label class="step-switch" data-tip="step:on"><input data-step-toggle="${i}" type="checkbox" role="switch" aria-label="Step ${i+1} on" ${s.on?'checked':''}></label></div>`).join('');
  $$('[data-step]').forEach(b=>b.onclick=()=>{selectedStep=+b.dataset.step;renderStepDetail();paintSteps()});$$('[data-step-toggle]').forEach(e=>e.onchange=()=>{p.steps[+e.dataset.stepToggle].on=e.checked;paintSteps();changedBass()});
  renderStepDetail();paintSteps();
}
function paintSteps(){$$('[data-step-cell]').forEach((cell,i)=>{const s=state.bass.steps[i],bar=cell.querySelector('.step-bar span');cell.classList.toggle('on',s.on);cell.classList.toggle('selected',selectedStep===i);cell.querySelector('.step-bar').setAttribute('aria-pressed',selectedStep===i);bar.style.cssText=`--note:${s.note};--velocity:${s.velocity};--gate:${s.gate}`;bar.innerHTML='<i></i>'.repeat(s.repeats)})}
function renderStepDetail(){
  const s=state.bass.steps[selectedStep];$('#stepDetail').innerHTML=Object.entries(stepSpec).map(([key,[min,max,step]])=>dial('step:'+key,`data-step-param="${key}"`,{min,max,step,value:s[key],name:`Step ${selectedStep+1} ${guide['step:'+key][0].toLowerCase()}`})).join('');
  $$('[data-step-param]').forEach(e=>e.oninput=()=>{const key=e.dataset.stepParam;s[key]=['fm','cutoff'].includes(key)&&+e.value<0?-1:+e.value;paintSteps();changedBass()});
}
// Extend the original matrix with actual bass destinations and per-route shaping.
renderRoutes=function(){
  const sources=sel=>state.gens.map((g,i)=>`<option value="${i}" ${i===sel?'selected':''}>${g.name}</option>`).join('');
  const targets=[...state.gens.flatMap((g,i)=>definitions[types.indexOf(g.type)].map((n,j)=>[`gen:${i}:${j}`,`${g.name}: ${n}`])),...['fm','ratio','feedback','warp','cutoff','vowel','vowelMix','combFreq','combMix','dispersion','dispersionFreq','drive','distortionMix','delayMix','pitch','amp','pan'].map(k=>[k,rangeSpec[k]?.[0]||{drive:'Drive',pitch:'Pitch',amp:'Loudness',pan:'Pan'}[k]])];
  $('#routes').innerHTML=state.routes.map((r,i)=>{const hook=key=>`data-new-route="${i}" data-route-key="${key}"`,name=key=>`Route ${i+1} ${key}`,target=r.target||`gen:${r.to}:0`;return `<div class="route"><label class="chooser mod" data-tip="route:from">${guideIcon('type:'+state.gens[r.from].type)}<select ${hook('from')} aria-label="${name('source')}">${sources(r.from)}</select></label><select class="route-target" data-tip="route:target" ${hook('target')} aria-label="${name('target')}">${targets.map(([key,label])=>`<option value="${key}" ${target===key?'selected':''}>${label}</option>`).join('')}</select>${dial('route:depth',hook('depth'),{min:-100,max:100,value:r.depth,name:name('depth')})}${dial('route:lag',hook('lag'),{min:0,max:100,value:r.lag,name:name('lag')})}${chooser('route:curve',hook('curve'),[['linear','Linear'],['exponential','Exponential'],['stepped','Stepped']],r.curve||'linear',name('curve'))}${toggle('route:bipolar',hook('bipolar'),r.bipolar,name('both directions'))}${toggle('route:invert',hook('invert'),r.invert,name('invert'))}${action('route:remove',`data-delete-route="${i}"`,'Remove route '+(i+1))}</div>`}).join('');
  $$('[data-new-route]').forEach(el=>el.oninput=()=>{const r=state.routes[+el.dataset.newRoute],key=el.dataset.routeKey;r[key]=el.type==='checkbox'?el.checked:['target','curve'].includes(key)?el.value:+el.value;if(key==='from')renderRoutes();changedBass()});$$('[data-delete-route]').forEach(b=>b.onclick=()=>{state.routes.splice(+b.dataset.deleteRoute,1);renderRoutes();changedBass()});
};
const bassBaseRender=render;render=function(){state.bass={...bankSettings(state.preset),...state.bass};bassBaseRender();renderBass()};
const bassBaseLoad=loadPreset;loadPreset=function(i){state.bass=bankSettings((i+4)%4);sentSampleId=null;sampleCache=null;bassBaseLoad(i);cleanSignature=patchSignature();updatePatchIdentity();renderBass()};
const bassBaseUserLoad=loadUserPatch;loadUserPatch=function(p){sentSampleId=null;sampleCache=null;bassBaseUserLoad(p);cleanSignature=patchSignature();updatePatchIdentity()};
function syncAudio(){if(syncScheduled)return;syncScheduled=true;requestAnimationFrame(()=>{syncScheduled=false;if(!bassNode)return;const bass={...state.bass,sample:state.bass.sample?{id:state.bass.sample.id,root:state.bass.sample.root,rate:state.bass.sample.rate}:null},patch={bass,bpm:state.bpm,sync:state.sync,volume:state.volume,softclip:state.softclip,macros:state.macros,gens:state.gens,routes:state.routes};const serialized=JSON.stringify(patch);if(serialized!==lastConfig){bassNode.port.postMessage({type:'patch',patch});lastConfig=serialized;}if(state.bass.sample?.id!==sentSampleId){sentSampleId=state.bass.sample?.id;if(state.bass.sample){sampleCache=decodeSample(state.bass.sample);bassNode.port.postMessage({type:'sample',samples:sampleCache,rate:state.bass.sample.rate});drawSample()}else{sampleCache=null;bassNode.port.postMessage({type:'sample',samples:null,rate:22050})}}})}
document.addEventListener('input',syncAudio);document.addEventListener('change',syncAudio);document.addEventListener('click',syncAudio);
async function ensureAudio(){
  // Every press waits for the same startup, and resumes the context in case startup began without a user gesture (MIDI).
  bootPromise??=(async()=>{
    bassContext=new AudioContext({latencyHint:'interactive'});await bassContext.audioWorklet.addModule('bass-worklet.js');
    bassNode=new AudioWorkletNode(bassContext,'motherbox-bass',{numberOfInputs:0,numberOfOutputs:3,outputChannelCount:[2,1,2]});
    analyser=bassContext.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.7;bassNode.connect(analyser,0);analyser.connect(bassContext.destination);
    analyserSub=bassContext.createAnalyser();analyserSub.fftSize=1024;bassNode.connect(analyserSub,1);
    const splitter=bassContext.createChannelSplitter(2);bassNode.connect(splitter,0);leftAnalyser=bassContext.createAnalyser();rightAnalyser=bassContext.createAnalyser();leftAnalyser.fftSize=rightAnalyser.fftSize=1024;splitter.connect(leftAnalyser,0);splitter.connect(rightAnalyser,1);
    frequencyData=new Float32Array(analyser.frequencyBinCount);timeData=new Float32Array(analyser.fftSize);subData=new Float32Array(1024);leftData=new Float32Array(1024);rightData=new Float32Array(1024);
    bassNode.port.onmessage=({data:d})=>{if(d.type==='status'){latestStatus=d;d.outputs.forEach((v,i)=>outputs[i]=v);$$('[data-step-cell]').forEach(c=>c.classList.toggle('playing',transportOn&&+c.dataset.stepCell===d.step));}if(d.type==='capture'){storeCaptured(d.samples,d.rate,d.root);if(autoCaptureTransport){setTransport(false);autoCaptureTransport=false;}}};
    $('#engineStatus').textContent=Math.round(bassContext.sampleRate/1000)+' kHz';await bassContext.resume();lastConfig='';syncAudio();
  })().catch(e=>{bassContext?.close();bassContext=null;bootPromise=null;$('#engineStatus').textContent='Unavailable';throw e});
  await Promise.all([bootPromise,bassContext?.resume()]);
}
async function setTransport(on){try{await ensureAudio();transportOn=on;running=on||heldKeys.size>0;bassNode.port.postMessage({type:'transport',on});$('#play').setAttribute('aria-label',on?'Stop audio':'Start audio');}catch(e){toast('Audio could not start: '+e.message)}}
$('#play').onclick=()=>setTransport(!transportOn);
// The previous preview synth is replaced, including its master-volume handler.
updateVolume=syncAudio;$('#volume').oninput=updateVolume;
async function playNote(note,velocity,id){heldKeys.add(id);try{await ensureAudio();if(!heldKeys.has(id))return;running=true;bassNode.port.postMessage({type:'noteOn',note,velocity,id});$('#liveNote').textContent=noteName(note);}catch(e){heldKeys.delete(id);toast('Audio could not start: '+e.message)}}
function releaseNote(id){heldKeys.delete(id);bassNode?.port.postMessage({type:'noteOff',id});running=transportOn||heldKeys.size>0;}
$('#panic').onclick=()=>{heldKeys.clear();$$('#piano button').forEach(b=>b.classList.remove('held'));bassNode?.port.postMessage({type:'panic'});transportOn=running=false;$('#play').setAttribute('aria-label','Start audio');$('#liveNote').textContent=''};
const keyMap={a:0,w:1,s:2,e:3,d:4,f:5,t:6,g:7,y:8,h:9,u:10,j:11,k:12};
function renderKeyboard(){const black=[1,3,6,8,10];let white=0;$('#piano').innerHTML=Object.entries(keyMap).map(([key,offset])=>{const sharp=black.includes(offset),style=sharp?`left:${white*12.5}%`:'';if(!sharp)white++;return `<button type="button" class="${sharp?'black':'white'}" style="${style}" data-tip="piano" data-piano="${offset}" aria-label="Play ${noteName(keyboardBase+offset)}, key ${key.toUpperCase()}"></button>`}).join('');$$('[data-piano]').forEach(b=>{const id='pointer-'+b.dataset.piano;b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);b.classList.add('held');playNote(keyboardBase + +b.dataset.piano,.85,id)};b.onpointerup=b.onpointercancel=()=>{b.classList.remove('held');releaseNote(id)}})}
function moveOctave(steps){keyboardBase=Math.max(24,Math.min(72,keyboardBase+steps*12));renderKeyboard()}
$('#octaveDown').onclick=()=>moveOctave(-1);$('#octaveUp').onclick=()=>moveOctave(1);
document.addEventListener('keydown',e=>{if(e.target.matches('input:not([type=range]),select,textarea')||$('#saveDialog').open||$('#deleteDialog').open||e.ctrlKey||e.metaKey||e.altKey)return;const key=e.key.toLowerCase();if(e.repeat)return;if(key===' '){e.preventDefault();setTransport(!transportOn)}else if(key==='z'||key==='x')moveOctave(key==='z'?-1:1);else if(keyMap[key]!==undefined){e.preventDefault();const b=$(`[data-piano="${keyMap[key]}"]`);b?.classList.add('held');playNote(keyboardBase+keyMap[key],.85,'key-'+key)}});
document.addEventListener('keyup',e=>{const key=e.key.toLowerCase();if(keyMap[key]!==undefined){$(`[data-piano="${keyMap[key]}"]`)?.classList.remove('held');releaseNote('key-'+key)}});
window.addEventListener('blur',()=>{for(const id of [...heldKeys])releaseNote(id);$$('#piano button').forEach(b=>b.classList.remove('held'))});
for(const key of ['subLevel','charLevel'])$('#'+key).oninput=e=>{state.bass[key]=+e.target.value;changedBass()};
$('#layerSolo').onchange=e=>{state.bass.solo=e.target.value;changedBass()};$('#fxBypass').onchange=e=>{state.bass.bypass=e.target.checked;changedBass()};$('#gainMatch').onchange=e=>{state.bass.gainMatch=e.target.checked;changedBass()};
for(const key of ['lockSub','lockRhythm'])$('#'+key).onchange=e=>{state.bass[key]=e.target.checked;changedBass()};
$('#random').onclick=()=>{const p=state.bass;state.macros=state.macros.map((v,i)=>((p.lockSub&&i===4)||(p.lockRhythm&&i===1))?v:Math.round(Math.max(0,Math.min(100,v+(Math.random()-.5)*50))));for(const key of ['fm','warp','vowel','midDrive']){const spec=rangeSpec[key];p[key]=Math.max(spec[1],Math.min(spec[2],p[key]+(Math.random()-.5)*(spec[2]-spec[1])*.2));}if(!p.lockRhythm)p.steps=p.steps.map(s=>({...s,on:Math.random()<.15?!s.on:s.on}));if(!p.lockSub)p.subSat=Math.min(1,Math.max(0,p.subSat+(Math.random()-.5)*.3));render();changedBass();toast('New variation made')};
$('#connectMidi').onclick=async()=>{
  if(!navigator.requestMIDIAccess){toast('Web MIDI is unavailable in this browser. Use the on-screen keyboard.');return;}
  try{const access=await navigator.requestMIDIAccess({sysex:false});const attach=()=>{for(const input of access.inputs.values()){input.onmidimessage=({data})=>{const status=data[0]&0xf0,note=data[1],value=data[2],id='midi-'+input.id+'-'+note;if(status===0x90&&value)playNote(note,value/127,id);else if(status===0x80||status===0x90)releaseNote(id);else if(status===0xe0)bassNode?.port.postMessage({type:'bend',value:((value<<7|note)-8192)/8192});else if(status===0xb0&&(note===120||note===123))$('#panic').click()};midiInputs.set(input.id,input)}$('#midiStatus').textContent=access.inputs.size?access.inputs.size+' connected':'None found';};attach();access.onstatechange=attach;}catch(e){toast('MIDI access was not available. The on-screen keyboard still works.');}
};
function encodeSample(samples,rate,root){const targetRate=22050,max=Math.min(samples.length,rate*8),length=Math.floor(max*targetRate/rate),bytes=new Uint8Array(length*2),view=new DataView(bytes.buffer);for(let i=0;i<length;i++){const pos=i*rate/targetRate,idx=Math.floor(pos),f=pos-idx,v=(samples[idx]||0)*(1-f)+(samples[Math.min(idx+1,max-1)]||0)*f;view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,v))*32767),true);}let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return{id:'audio-'+Date.now(),data:btoa(str),rate:targetRate,root,length};}
function decodeSample(sample){const str=atob(sample.data),bytes=new Uint8Array(str.length);for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);const view=new DataView(bytes.buffer),out=new Float32Array(bytes.length/2);for(let i=0;i<out.length;i++)out[i]=view.getInt16(i*2,true)/32768;return out;}
function storeCaptured(samples,rate,root){state.bass.sample=encodeSample(samples,rate,root);sampleCache=decodeSample(state.bass.sample);state.bass.sampleStart=0;state.bass.sampleEnd=1;sentSampleId=null;$('#captureState').textContent='';drawSample();changedBass();toast('Phrase captured. Raise Resample blend to use it.');}
async function capturePhrase(){try{await ensureAudio();const seconds=Math.min(8,state.bass.captureBars*4*60/state.bpm);$('#captureState').textContent='Recording '+seconds.toFixed(1)+' s';bassNode.port.postMessage({type:'capture',seconds,sub:state.bass.captureSub});if(!transportOn){autoCaptureTransport=true;await setTransport(true)}}catch(e){toast('Capture failed: '+e.message)}}
async function importSample(e){const file=e.target.files[0];if(!file)return;try{await ensureAudio();const decoded=await bassContext.decodeAudioData(await file.arrayBuffer()),mono=new Float32Array(Math.min(decoded.length,decoded.sampleRate*8));for(let c=0;c<decoded.numberOfChannels;c++){const channel=decoded.getChannelData(c);for(let i=0;i<mono.length;i++)mono[i]+=channel[i]/decoded.numberOfChannels;}storeCaptured(mono,decoded.sampleRate,state.bass.root)}catch(e){toast('Could not decode this audio file. Try WAV.')}}
function exportSample(){if(!state.bass.sample)return toast('Capture or import audio first.');const samples=sampleCache||decodeSample(state.bass.sample),rate=state.bass.sample.rate,lo=Math.floor(state.bass.sampleStart*samples.length),hi=Math.max(lo+1,Math.floor(state.bass.sampleEnd*samples.length)),len=hi-lo,buffer=new ArrayBuffer(44+len*2),v=new DataView(buffer);const text=(pos,str)=>{for(let i=0;i<str.length;i++)v.setUint8(pos+i,str.charCodeAt(i))};text(0,'RIFF');v.setUint32(4,36+len*2,true);text(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,len*2,true);for(let i=0;i<len;i++){const idx=state.bass.sampleReverse?hi-1-i:lo+i;v.setInt16(44+i*2,Math.max(-32767,Math.min(32767,samples[idx]*32767)),true)}const a=document.createElement('a'),url=URL.createObjectURL(new Blob([buffer],{type:'audio/wav'}));a.href=url;a.download='intergr8-capture.wav';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function drawSample(){if(state.bass.sample)sampleCache=sampleCache||decodeSample(state.bass.sample)} // interface.js draws it.
const spectrumPeaks=[];
const meterLevel=db=>Math.max(0,Math.min(100,(db+60)/60*100))+'%';
function analysis(){
  requestAnimationFrame(analysis);const showing=scope&&!frozen&&(view==='Output'||view==='Spectrum');
  if(!analyser){if(showing)scope.show(box=>view==='Output'?scenes.output(box):scenes.spectrum(box));return}
  if(showing){
    analyser.getFloatTimeDomainData(timeData);analyserSub.getFloatTimeDomainData(subData);if(view==='Spectrum')analyser.getFloatFrequencyData(frequencyData);
    scope.show(box=>view==='Output'?scenes.output(box,{time:timeData,sub:subData}):scenes.spectrum(box,{bins:frequencyData,rate:bassContext.sampleRate,fft:analyser.fftSize},state.bass.crossover,spectrumPeaks));
  }
  if(++analysisFrame%3)return;analyser.getFloatTimeDomainData(timeData);analyserSub.getFloatTimeDomainData(subData);leftAnalyser.getFloatTimeDomainData(leftData);rightAnalyser.getFloatTimeDomainData(rightData);
  let peak=0,sub=0,cross=0,l2=0,r2=0;for(const v of timeData)peak=Math.max(peak,Math.abs(v));for(let i=0;i<1024;i++){sub+=subData[i]*subData[i];cross+=leftData[i]*rightData[i];l2+=leftData[i]*leftData[i];r2+=rightData[i]*rightData[i];}
  const peakDb=20*Math.log10(Math.max(peak,1e-5)),subDb=20*Math.log10(Math.max(Math.sqrt(sub/1024),1e-5)),stereo=l2*r2>1e-10?cross/Math.sqrt(l2*r2):null;
  $('#peakLevel').textContent=peak>1e-5?peakDb.toFixed(1)+' dB':'—';$('#subMeter').textContent=sub>1e-8?subDb.toFixed(1)+' dB':'—';$('#correlation').textContent=stereo===null?'—':stereo.toFixed(2);
  $('#peakBar').style.width=meterLevel(peakDb);$('#subBar').style.width=meterLevel(subDb);$('#stereoBar').style.width=stereo===null?'0%':(stereo+1)*50+'%';
  if(transportOn)$('#liveNote').textContent=noteName(state.bass.root+(state.bass.steps[latestStatus.step]?.note||0))+', step '+(latestStatus.step+1);else if(!heldKeys.size)$('#liveNote').textContent='';
}
if(!hadBass){cleanSignature=patchSignature();state.cleanSignature=cleanSignature;}
render();renderKeyboard();requestAnimationFrame(analysis);
