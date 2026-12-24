// Audio startup: drives the real bass-ui.js with a stub DOM and an AudioContext whose worklet loads on demand.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(__dirname+'/dist/'+name,'utf8'),source=['controls.js','app.js','patch-ui.js','bass-core.js','bass-ui.js'].map(read).join('\n');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function page(){
  const elements=new Map(),contexts=[],messages=[],noop=()=>{};
  const canvas=new Proxy({},{get:()=>noop,set:()=>true});
  const element=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',innerHTML:'',dataset:{},style:{setProperty:noop},classList:{toggle:noop,add:noop,remove:noop,contains:()=>false},setAttribute:noop,replaceChildren:noop,appendChild:noop,addEventListener:noop,querySelector:()=>element(id+' child'),getContext:()=>canvas});return elements.get(id)};
  const audioNode=()=>({connect:noop,frequencyBinCount:1024});
  class AudioContext{
    constructor(){this.sampleRate=48000;this.resumed=0;contexts.push(this);this.audioWorklet={addModule:()=>new Promise((resolve,reject)=>{this.loaded=resolve;this.failed=reject})};this.createAnalyser=this.createChannelSplitter=audioNode}
    async resume(){this.resumed++}
    async close(){}
  }
  class AudioWorkletNode{constructor(){this.connect=noop;this.port={postMessage:m=>{if(m.type!=='patch')messages.push(m)}}}}
  const context={console,structuredClone,AudioContext,AudioWorkletNode,document:{querySelector:element,querySelectorAll:()=>[],body:element('body'),createTextNode:text=>({textContent:text}),createElement:()=>element('created'),addEventListener:noop},localStorage:{getItem:()=>null,setItem:noop},navigator:{},addEventListener:noop,requestAnimationFrame:noop,setTimeout:noop,clearTimeout:noop};
  context.window=context;vm.createContext(context);vm.runInContext(source,context);
  const ui=vm.runInContext('({playNote,releaseNote,setTransport,heldKeys})',context);
  return {...ui,contexts,messages,element,toast:()=>element('#toast').textContent};
}
const sent=p=>p.messages.map(m=>m.type+':'+(m.id??m.on));
(async()=>{
  let p=page();p.playNote(36,.8,'a');p.playNote(40,.8,'b');p.setTransport(true);p.setTransport(true);await settle();
  assert.equal(p.toast(),'','presses during loading must not report an error');assert.deepEqual(sent(p),[],'nothing plays before the worklet is ready');
  assert(p.contexts[0].resumed>=3,'each press resumes the context, so a click can unlock a startup begun by MIDI');
  p.contexts[0].loaded();await settle();
  assert.equal(p.contexts.length,1,'presses share one startup');assert.equal(p.toast(),'');assert.deepEqual(sent(p),['noteOn:a','noteOn:b','transport:true','transport:true'],'presses take effect in order');
  p.playNote(43,.8,'c');await settle();assert.equal(p.contexts.length,1,'later presses reuse the running context');assert.equal(sent(p).at(-1),'noteOn:c');

  p=page();p.playNote(36,.8,'tap');p.playNote(40,.8,'held');p.releaseNote('tap');p.contexts[0].loaded();await settle();
  assert.deepEqual(sent(p),['noteOn:held'],'a key released during loading must not stick');

  p=page();p.playNote(36,.8,'a');p.playNote(40,.8,'b');p.contexts[0].failed(Error('offline'));await settle();
  assert.equal(p.toast(),'Audio could not start: offline');assert.equal(p.heldKeys.size,0,'a failed start holds no keys');
  p.playNote(36,.8,'a');assert.equal(p.contexts.length,2,'a press after a failure retries');p.contexts[1].loaded();await settle();assert.deepEqual(sent(p),['noteOn:a']);
  console.log('PASS: shared startup for rapid presses, reuse once running, keys released while loading, failed start and retry');
})().catch(e=>{console.error(e);process.exitCode=1});
