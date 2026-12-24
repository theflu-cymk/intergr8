const fs=require('fs'),vm=require('vm'),assert=require('assert');const elements=new Map(),storage=new Map(),downloads=[],quota={full:false};function element(id){if(!elements.has(id)){const classes=new Set();elements.set(id,{value:'',checked:true,textContent:'',dataset:{},style:{setProperty(){}},classList:{toggle(k,on){if(on===undefined)on=!classes.has(k);on?classes.add(k):classes.delete(k)},contains:k=>classes.has(k)},setAttribute(){},replaceChildren(...children){this.children=children;this.textContent=children.map(c=>c.textContent||'').join('')},appendChild(c){(this.children??=[]).push(c)},append(...c){(this.children??=[]).push(...c)},querySelector(){return element('nested')},getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true})},showModal(){this.open=true},close(){this.open=false},focus(){},select(){},click(){}})}return elements.get(id)}
const context={console,structuredClone,document:{querySelector:element,querySelectorAll:()=>[],body:element('body'),createTextNode:text=>({textContent:text}),createElement:()=>Object.assign(element(Symbol()),{click(){if(this.download)downloads.push(this.download)}}),addEventListener(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>{if(quota.full)throw Object.assign(Error('quota exceeded'),{name:'QuotaExceededError'});storage.set(k,v)}},requestAnimationFrame(){},setTimeout(){},clearTimeout(){},Blob,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},Float64Array,Math};vm.createContext(context);vm.runInContext(fs.readFileSync('dist/controls.js','utf8')+'\n'+fs.readFileSync('dist/app.js','utf8')+'\n'+fs.readFileSync('dist/patch-ui.js','utf8'),context);
vm.runInContext(`
if(state.modified)throw Error('Initial patch marked modified');
state.bass={fm:3.2,sample:{id:'capture',data:'AAABAA==',rate:22050,root:33}};state.macros[0]+=1;updatePatchIdentity();if(!state.modified||!$('#patchName').textContent.includes('*'))throw Error('Missing edited indication');
state.mode='Simple';render();if(!state.modified)throw Error('Mode change cleared edits');
$('#patchTitle').value='Saved round trip';$('#saveForm').onsubmit({preventDefault(){}});if(state.modified)throw Error('Save did not clear edited state');
const savedValue=state.macros[0];loadPreset(1);if(state.modified)throw Error('Factory preset marked modified');
$('#userPresets').children[0].children[0].onclick();if(state.macros[0]!==savedValue||state.patchTitle!=='Saved round trip'||state.modified)throw Error('Saved patch round trip failed');if(state.bass.fm!==3.2||state.bass.sample.data!=='AAABAA==')throw Error('Bass settings or captured audio lost');
state.bpm=145;updatePatchIdentity();if(!state.modified)throw Error('Tempo change not tracked');
`,context);assert.equal(JSON.parse(storage.get('motherbox-library')).length,1);
downloads.length=0;quota.full=true;vm.runInContext(`$('#save').onclick();$('#patchTitle').value='Full storage';$('#saveForm').onsubmit({preventDefault(){}});
if($('#saveDialog').open)throw Error('Save dialog stayed open when storage was full');if(!$('#toast').textContent.includes('storage is full'))throw Error('No storage-full message');
if(!state.modified||state.patchTitle!=='Saved round trip'||savedPatches.length!==1||savedPatches[0].name!=='Saved round trip')throw Error('Failed browser save was recorded as saved');`,context);assert.deepEqual(downloads,['full-storage.json']);
quota.full=false;vm.runInContext(`$('#patchTitle').value='Full storage';$('#saveForm').onsubmit({preventDefault(){}});if(state.modified||savedPatches[0].name!=='Full storage')throw Error('Save did not recover after space was freed')`,context);
console.log('PASS: edited-state tracking, mode navigation, factory reset, named save/load round trip, tempo tracking, full-storage backup');
// Backup files and deletion, driven through the real bass defaults and ranges.
Object.assign(context,{atob,btoa,window:{addEventListener(){}},navigator:{},Uint8Array,DataView,Float32Array});
for(const file of['bass-core.js','bass-ui.js','patch-file.js'])vm.runInContext(fs.readFileSync('dist/'+file,'utf8'),context);
const run=code=>vm.runInContext(code,context),library=()=>JSON.parse(storage.get('motherbox-library')),message=()=>element('#toast').textContent;
const loadFile=async(text,name='backup.json')=>{await element('#backupFile').onchange({target:{files:[{name,size:text.length,text:async()=>text}],value:name}})};
const removePatch=i=>{element('#userPresets').children[i].children[1].onclick();element('#deleteForm').onsubmit({preventDefault(){}})};
(async()=>{
  run("loadPreset(2);state.bass.sample={id:'take',data:'AAABAA==',rate:22050,root:40,length:2};state.bass.sampleBlend=.6;state.routes[0].target='cutoff';state.routes[0].curve='stepped';state.macros[0]=12;state.bpm=97;$('#patchTitle').value='Night bus';$('#saveForm').onsubmit({preventDefault(){}})");
  const saved=library().at(-1),backup=JSON.stringify(saved.patch,null,2),count=library().length,signature=run('patchSignature()');

  element('#userPresets').children[count-1].children[1].onclick();assert.equal(element('#deleteDialog').open,true);assert.equal(library().length,count,'nothing is deleted before confirmation');
  element('#cancelDelete').onclick();assert.equal(element('#deleteDialog').open,false);
  removePatch(count-1);assert(!library().some(p=>p.id===saved.id),'deleted patch leaves storage');
  assert.equal(run('state.savedId'),null);assert.equal(run('state.modified'),true,'a deleted patch still on the panel reads as unsaved');assert.equal(run('patchSignature()'),signature,'deleting keeps the current sound');

  run("loadPreset(0);sampleCache=new Float32Array(9)");await loadFile(backup);
  assert.equal(library().length,count);assert.equal(library().at(-1).id,saved.id);assert.equal(library().at(-1).name,'Night bus');
  assert.equal(run('patchSignature()'),signature,'restored patch is identical, audio included');assert.equal(run('state.modified'),false);assert.equal(run('state.bass.sample.data'),'AAABAA==');
  assert.notEqual(run('sampleCache&&sampleCache.length'),9,'previous decoded audio is dropped');

  await loadFile(backup);assert.equal(library().length,count+1,'loading over an existing patch keeps both');assert.equal(new Set(library().map(p=>p.id)).size,count+1);assert.equal(library().at(-1).name,'Night bus (copy)');
  removePatch(count);

  for(const bank of[0,1,2,3]){run(`loadPreset(${bank})`);const before=run('patchSignature()'),n=library().length;await loadFile(run('JSON.stringify(state)'),'Factory.json');assert.equal(run('patchSignature()'),before,'factory bank '+bank+' survives a round trip');assert.equal(library().at(-1).name,'Factory','file name is used when the backup has no title');removePatch(n)}

  const before=storage.get('motherbox-library'),sound=run('patchSignature()');
  const broken=edit=>{const patch=JSON.parse(backup);edit(patch);return JSON.stringify(patch)};
  const bad={
    'not JSON':['{oops',/not a JSON file/],
    'other JSON':['{"name":"package"}',/not an intergr8 patch/],
    'null':['null',/not an intergr8 patch/],
    'unknown generator':[broken(p=>p.gens[0].type='Nope'),/damaged.*generator/],
    'missing parameter':[broken(p=>p.gens[0].params.pop()),/damaged.*generator/],
    'bad macro':[broken(p=>p.macros[2]=null),/damaged.*macro/],
    'route to nowhere':[broken(p=>p.routes[0].from=40),/damaged.*connection/],
    'route markup':[broken(p=>p.routes[0].target='"><img>'),/damaged.*connection/],
    'bass type':[broken(p=>p.bass.cutoff='loud'),/damaged.*cutoff/],
    'bass choice':[broken(p=>p.bass.division=0),/damaged.*division/],
    'effect order':[broken(p=>p.bass.fxOrder[0]='<img>'),/damaged.*fxOrder/],
    'step':[broken(p=>p.bass.steps[3].note='<img>'),/damaged.*step/],
    'no steps':[broken(p=>p.bass.steps=[]),/damaged.*step/],
    'cut-off audio':[broken(p=>p.bass.sample.data='AAA*'),/damaged.*audio/],
    'odd audio':[broken(p=>p.bass.sample.data='AAAA'),/damaged.*audio/]
  };
  for(const [label,[text,expected]] of Object.entries(bad)){await loadFile(text);assert.match(message(),expected,label);assert.equal(storage.get('motherbox-library'),before,label+' leaves the library alone');assert.equal(run('patchSignature()'),sound,label+' leaves the sound alone')}
  await element('#backupFile').onchange({target:{files:[{name:'huge.json',size:1e9,text(){throw Error('read a huge file')}}]}});assert.match(message(),/too large/);

  await loadFile(broken(p=>{p.gens[0].name='<img src=x onerror=alert(1)>"';p.bass.cutoff=1e9;p.bpm=9999;delete p.bass.width;p.extra='x'}));
  assert(!/[<>"&]/.test(run('state.gens[0].name')),'markup is stripped from names');assert.equal(run('state.bass.cutoff'),16000);assert.equal(run('state.bpm'),240);assert.equal(run('state.bass.width'),run('bankSettings(2).width'));assert.equal(run('state.extra'),undefined);

  run('loadPreset(1)');const full=storage.get('motherbox-library'),held=run('patchSignature()'),{setItem}=context.localStorage;
  for(const key of['motherbox-library','blackbox-patch']){let armed=true;context.localStorage.setItem=(k,v)=>{if(k===key&&armed){armed=false;throw Object.assign(Error('full'),{name:'QuotaExceededError'})}setItem(k,v)};
    await loadFile(backup);assert.match(message(),/storage is full/);assert.equal(storage.get('motherbox-library'),full);assert.equal(run('patchSignature()'),held);assert.equal(run('savedPatches.length'),JSON.parse(full).length)}
  context.localStorage.setItem=setItem;
  console.log('PASS: backup restore with captured audio, copies, bad-file messages, full storage, delete with confirmation');
})().catch(e=>{console.error(e);process.exit(1)});
