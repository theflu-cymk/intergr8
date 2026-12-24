/* The explainer strip, dial dragging, and keeping every drawing, dial and icon in step with the patch. */
(()=>{
  const main=$('main'),strip=$('#strip'),entry=$('#stripEntry'),sets=(el,name,value)=>{if(el&&el.getAttribute(name)!==value)el.setAttribute(name,value)};
  let current=null,queued=false,drag=null;

  // Explainer strip: pointing at, touching or tabbing to a control explains it.
  function readout(el){
    const input=el.matches('select')?el:el.querySelector('input,select'),output=el.querySelector('output');
    if(output)return output.textContent;if(!input||input.type==='file')return '';
    if(input.type==='checkbox')return input.checked?'On':'Off';if(input.matches('select'))return input.matches('.route-target')?'':input.selectedOptions[0]?.textContent||'';
    const value=+input.value,{bass,param,macro,stepParam,routeKey}=input.dataset;
    if(bass)return valueText(bass,value);if(param)return formatParam(types.indexOf(state.gens[state.selected].type),+param,value)+'';if(macro||routeKey)return value+'%';
    if(stepParam)return value<0&&['fm','cutoff'].includes(stepParam)?'Off':stepParam==='note'?(value>0?'+':'')+value+' st':stepParam==='repeats'?value+' ×':stepParam==='cutoff'?Math.round(value).toLocaleString()+' Hz':value.toFixed(2);
    if(input.id==='volume')return value?Math.round(20*Math.log10(value/100*.75))+' dB':'Silent';if(input.id==='bpm')return value+' BPM';return Math.round(value*100)+'%';
  }
  function explain(el){
    if(!el||!entry.hidden)return;current=el;const key=el.dataset.tip,[name,text,,path]=guide[key],control=el.matches('button,select')?el:el.querySelector('input,select'),own=control?.getAttribute('aria-label');
    $('#stripIcon path').setAttribute('d',el.querySelector('.icon path')?.getAttribute('d')||path);$('#stripName').textContent=['patch','deletePatch'].includes(key)?el.textContent.trim()||own:key.startsWith('type:')||key==='piano'||key==='play'?own||name:name;$('#stripText').textContent=key==='play'&&own==='Stop audio'?'Stops the audio and the phrase. Press Space.':text;showValue();
  }
  function showValue(){if(!current)return;if(!current.isConnected){const key=current.dataset.tip,hook=current.querySelector('input,select')?.id;current=hook&&document.getElementById(hook)?.closest('[data-tip]')||$(`[data-tip="${CSS.escape(key)}"]`)||current}const text=readout(current);if($('#stripValue').textContent!==text)$('#stripValue').textContent=text}
  const target=e=>e.target.closest?.('[data-tip]');
  document.addEventListener('pointerover',e=>{if(!drag&&target(e))explain(target(e))});document.addEventListener('pointerdown',e=>{if(target(e))explain(target(e))});document.addEventListener('focusin',e=>{if(!drag&&target(e)&&e.target.matches(':focus-visible'))explain(target(e))});
  setInterval(()=>{if(current?.querySelector('output'))showValue()},200);

  // Dials: drag up or right to raise, Shift for fine steps, double-click or Enter to type a number.
  const send=(input,value)=>{const step=+input.step||1,min=+input.min;input.value=min+Math.round((value-min)/step)*step;input.dispatchEvent(new Event('input',{bubbles:true}))};
  document.addEventListener('pointerdown',e=>{const face=e.target.closest?.('.dial');if(!face||e.button)return;const input=face.querySelector('input');if(e.pointerType==='mouse')e.preventDefault();input.focus({preventScroll:true});face.setPointerCapture(e.pointerId);face.classList.add('dragging');drag={id:e.pointerId,face,input,x:e.clientX,y:e.clientY,value:+input.value}});
  document.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;const {input}=drag,dx=e.clientX-drag.x,dy=e.pointerType==='touch'?0:drag.y-e.clientY,move=Math.abs(dy)>Math.abs(dx)?dy:dx;drag.x=e.clientX;drag.y=e.clientY;if(!move)return;drag.value=Math.max(+input.min,Math.min(+input.max,drag.value+move*(input.max-input.min)/(e.shiftKey?1600:220)));send(input,drag.value)});
  const drop=e=>{if(drag?.id!==e.pointerId)return;drag.face.classList.remove('dragging');drag.input.dispatchEvent(new Event('change',{bubbles:true}));drag=null};
  document.addEventListener('pointerup',drop);document.addEventListener('pointercancel',drop);
  document.addEventListener('click',e=>{if(e.target.closest?.('.dial')&&!e.target.matches('input'))e.preventDefault()});
  let editing=null;
  function edit(input){explain(input.closest('[data-tip]'));editing=input;Object.assign(entry,{min:input.min,max:input.max,step:input.step||1,value:input.value,hidden:false});entry.setAttribute('aria-label',input.getAttribute('aria-label'));$('#stripValue').hidden=true;entry.focus();entry.select()}
  function finish(save){if(!editing)return;const input=editing,value=entry.valueAsNumber;editing=null;entry.hidden=true;$('#stripValue').hidden=false;if(save&&Number.isFinite(value)&&input.isConnected)send(input,Math.max(+input.min,Math.min(+input.max,value)));showValue();return input}
  document.addEventListener('dblclick',e=>{const face=e.target.closest?.('.dial');if(face)edit(face.querySelector('input'))});
  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.dial input')){e.preventDefault();edit(e.target)}});
  entry.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(e.key==='Enter')?.focus()}});entry.addEventListener('blur',()=>finish(true));entry.addEventListener('input',e=>e.stopPropagation());

  // The open module's picture follows the patch, and keeps moving while a sound plays.
  const picture=document.createElement('canvas');picture.className='light';let module,settle=0;
  function drawModule(){
    const plot=$(`[data-page="${selectedBassTab}"] .plot`);if(!plot)return;if(picture.parentNode!==plot){plot.append(module?.canvas||picture);module?.measure()}module=module||light(picture);
    const name=selectedBassTab,sounding=(transportOn||heldKeys.size>0)&&!frozen;
    if(name==='sample')return module.show(box=>scenes.recording(box,state.bass.sample?sampleCache:null,state.bass.sampleStart,state.bass.sampleEnd));
    const art=name==='routes'?drawings.routes(state.routes,state.gens.length):drawings[name](state.bass),beat=60/state.bpm;
    module.show(box=>scenes.module(box,name,art,sounding?performance.now()/1000/(beat*4)%1:null));
  }
  function animate(){requestAnimationFrame(animate);if((transportOn||heldKeys.size>0)&&!frozen)settle=40;if(settle>0&&selectedBassTab!=='phrase'&&state.mode!=='Automated'){settle--;drawModule()}}
  requestAnimationFrame(animate);
  function refresh(){
    queued=false;$$('.dial input').forEach(input=>input.closest('.dial').style.setProperty('--p',dialPosition(input.value,input.min,input.max)));
    $$('.chooser select').forEach(select=>{const key=select.closest('.chooser').dataset.tip,path=choiceIcons[key]?.[select.value];if(path)sets(select.closest('.chooser').querySelector('.icon path'),'d',path)});
    if(selectedBassTab==='sample')drawSample();settle=40;drawModule();
    showValue();
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(refresh)}}
  const identity=updatePatchIdentity;updatePatchIdentity=function(){try{identity()}finally{schedule()}};
  const openTab=showBassTab;showBassTab=function(tab){openTab(tab);schedule()};
  const thumbnail=(holder,bass)=>sets(holder,'d',drawings.osc(bass).line);
  const factory=()=>$$('[data-preset] .patch-art path').forEach((path,i)=>thumbnail(path,bankSettings(i)));
  const userPatches=renderUserPatches;renderUserPatches=function(){userPatches();factory();$$('#userPresets .patch-tile').forEach((tile,i)=>{const name=document.createElement('span');name.textContent=tile.textContent;tile.innerHTML='<svg class="patch-art" viewBox="0 0 800 240" preserveAspectRatio="none" aria-hidden="true"><path/></svg>';tile.append(name);const patch=savedPatches[i].patch;thumbnail(tile.querySelector('path'),{...bankSettings(patch.preset||0),...patch.bass})})};
  const loadSample=drawSample;drawSample=function(){loadSample();schedule()};

  // Module tabs move with the arrow keys.
  $('.bass-tabs').addEventListener('keydown',e=>{const move={ArrowRight:1,ArrowLeft:-1,Home:-99,End:99}[e.key];if(!move)return;e.preventDefault();const tabs=$$('[data-bass-tab]').filter(b=>b.offsetParent),i=tabs.indexOf(document.activeElement),next=tabs[Math.abs(move)>1?(move<0?0:tabs.length-1):(i+move+tabs.length)%tabs.length];next.click();next.focus()});

  // Patches stay open while you try sounds, so the panel does not block the instrument.
  const library=$('#libraryDialog'),close=()=>{if(library.open){library.close();sets($('#library'),'aria-expanded','false');$('#library').focus()}};
  $('#library').onclick=()=>{if(library.open)return close();library.show();sets($('#library'),'aria-expanded','true')};$('#closeLibrary').onclick=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#deleteDialog').open&&!$('#saveDialog').open&&library.open)close()});
  document.addEventListener('pointerdown',e=>{if(library.open&&!$('#deleteDialog').open&&main.contains(e.target)&&!e.target.closest('#library'))close()});
  $('#play').addEventListener('click',()=>new MutationObserver((_,watch)=>{watch.disconnect();if(current?.id==='play')explain(current)}).observe($('#play'),{attributes:true,attributeFilter:['aria-label']}));
  render();explain($('#play'));
})();
