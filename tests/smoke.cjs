// Offline, dependency-free smoke tests; no actual microphone or translation server.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname,"..");
const read = f => fs.readFileSync(path.join(root,f),"utf8");
const manifest = JSON.parse(read("manifest.json"));
const html = read("index.html");
for (const icon of manifest.icons) {
  const bytes = fs.readFileSync(path.join(root, icon.src));
  assert.equal(bytes.subarray(1,4).toString(),"PNG");
  assert.equal(bytes.readUInt32BE(16)+"x"+bytes.readUInt32BE(20),icon.sizes);
}
assert.equal(manifest.display,"standalone");
assert.equal(manifest.start_url,"./index.html");
assert.equal(manifest.scope,"./");
assert.match(html,/href="\.\/manifest\.json"/);
assert.match(html,/src="\.\/app\.js"/);
console.log("OK Manifest and PNG dimensions.");

class Target {
  constructor(){this.handlers={};this.value="";this.hidden=false;this.disabled=false;this.textContent="";this.classList={toggle(){}};}
  addEventListener(k,f){(this.handlers[k] ||= []).push(f);}
  setAttribute(){}
  async emit(k,e={}){for(const f of this.handlers[k]||[]) await f(e);}
  focus(){} select(){}
}
const fields=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Target()]));
fields.sourceLang.value="es-AR"; fields.targetLang.value="en"; fields.engine.value="auto";fields.installHelp.hidden=true;
function makeStorage() {
 const values=new Map();
 return {
  getItem:key=>values.has(key)?values.get(key):null,
  setItem:(key,value)=>values.set(key,String(value)),
  removeItem:key=>values.delete(key),
  values
 };
}
const window=new Target(); window.localStorage=makeStorage(); window.isSecureContext=true;window.matchMedia=()=>Object.assign(new Target(),{matches:false});
const navigator={onLine:true, clipboard:{writeText:async()=>{}}};
window.navigator=navigator;
let recognition;
window.SpeechRecognition=class {
 start(){recognition=this; this.onstart?.();}
 stop(){this.onend?.();}
 abort(){this.onend?.();}
};
let jobs=new Map(), next=0, status=200, calls=[], quota=false;
const fetch=async(url,opts)=>{
 const parsed=new URL(url); assert.equal(parsed.hostname,"api.mymemory.translated.net");
 const q=parsed.searchParams.get("q"), target=parsed.searchParams.get("langpair").split("|")[1];
 calls.push({q,target,email:parsed.searchParams.get("de")});
 assert.ok(Buffer.byteLength(q,"utf8")<=500);
 return {ok:status===200,status,json:async()=>({responseStatus:quota?429:200,quotaFinished:quota,responseData:{translatedText:"TR "+q}})};
};
const setTimeout=(fn,ms)=>{let id=++next;jobs.set(id,{fn,ms});return id;};
const clearTimeout=id=>jobs.delete(id);
async function flush(){
 for(const [id,j] of [...jobs]) if(j.ms<1000 && jobs.has(id)){jobs.delete(id);await j.fn();}
 await new Promise(resolve=>setImmediate(resolve));
}
const context={document:{getElementById:id=>fields[id]},window,navigator,fetch,AbortController,TextEncoder,URL,URLSearchParams,DOMException,setTimeout,clearTimeout,console};
vm.runInNewContext(read("app.js"),context);
(async()=>{
 await fields.btnInstall.emit("click");
 assert.equal(fields.installHelp.hidden,false);
 let promptCalled=false;
 await window.emit("beforeinstallprompt",{preventDefault(){},prompt:async()=>{promptCalled=true;},userChoice:Promise.resolve({outcome:"accepted"})});
 await fields.btnInstall.emit("click");
 assert.equal(promptCalled,true);
 assert.equal(fields.btnStart.disabled,false);
 fields.recognized.value="hola";await fields.recognized.emit("input");await flush();
 assert.equal(fields.translated.value,"TR hola");
 assert.equal(calls.at(-1).email,null);
 assert.equal(fields.usageMeter.max,5000);
 assert.equal(fields.usageMeter.value,4);
 let cachedCount=calls.length;
 await fields.btnTranslate.emit("click");
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,cachedCount);
 assert.equal(fields.usageMeter.value,4);
 fields.targetLang.value="fr";await fields.targetLang.emit("change");await flush();assert.equal(calls.at(-1).target,"fr");
 status=429;fields.recognized.value="prueba";await fields.recognized.emit("input");await flush();
 assert.equal(fields.pill.textContent,"Error");assert.equal(fields.recognized.value,"prueba");
 status=200;await fields.btnTranslate.emit("click");await new Promise(resolve=>setImmediate(resolve));assert.equal(fields.translated.value,"TR prueba");
 fields.recognized.value="otro";await fields.recognized.emit("input");fields.recognized.value="prueba";await fields.recognized.emit("input");await flush();assert.equal(fields.translated.value,"TR prueba");
 quota=true; fields.recognized.value="cuota"; await fields.recognized.emit("input");await flush();assert.match(fields.statusText.textContent,/límite gratuito/);
 quota=false;
 await fields.btnClear.emit("click");assert.equal(fields.recognized.value,"");assert.equal(fields.translated.value,"");
 navigator.onLine=false;await window.emit("offline");fields.recognized.value="sin red";await fields.recognized.emit("input");assert.equal(fields.pill.textContent,"Sin Internet");assert.equal(fields.btnTranslate.disabled,true);
 fields.targetLang.value="es";await fields.targetLang.emit("change");await flush();assert.equal(fields.translated.value,"sin red");
 navigator.onLine=true;await window.emit("online");fields.targetLang.value="en";await fields.targetLang.emit("change");await flush();assert.equal(fields.translated.value,"TR sin red");
 await fields.btnClear.emit("click");await fields.btnStart.emit("click");assert.equal(fields.recognized.readOnly,true);
 const interim=[{transcript:"buen"}];interim.isFinal=false;
 const beforeVoice=calls.length;
 recognition.onresult({resultIndex:0,results:[interim]});await flush();assert.equal(calls.length,beforeVoice);
 const final=[{transcript:"buen día"}];final.isFinal=true;
 recognition.onresult({resultIndex:0,results:[final]});await flush();assert.equal(fields.translated.value,"TR buen día");
 await fields.btnStop.emit("click");assert.equal(fields.btnStart.disabled,false);
 await fields.btnStart.emit("click");recognition.onerror({error:"not-allowed"});assert.match(fields.voiceStatus.textContent,/Permiso/);assert.equal(fields.btnStart.disabled,false);
 await fields.btnClear.emit("click");
 fields.recognized.value=("áéíóú 😀 ".repeat(90)).trim();await fields.recognized.emit("input");await flush();
 assert.ok(calls.filter(c=>c.q.includes("áéíóú")).length>1);
 console.log("OK Installation-button events, typed translation, language changes, errors/retry, API quota, text chunking, clear, offline, reconnect, microphone mock.");
 // MyMemory configuration is explicitly opt-in and never changes the source code.
 const submit={preventDefault(){}};
 fields.mymemoryEmail.value="incorrecto";
 await fields.emailSettings.emit("submit",submit);
 assert.equal(fields.usageMeter.max,5000);
 assert.equal(window.localStorage.getItem("traductor-voz:mymemory-email"),null);
 fields.mymemoryEmail.value="prueba+test@example.org";
 await fields.emailSettings.emit("submit",submit);
 assert.equal(fields.usageMeter.max,50000);
 assert.equal(window.localStorage.getItem("traductor-voz:mymemory-email"),"prueba+test@example.org");
 fields.sourceLang.value="es-AR";await fields.sourceLang.emit("change");
 fields.targetLang.value="pt";await fields.targetLang.emit("change");
 fields.engine.value="online";await fields.engine.emit("change");
 fields.recognized.value="mensaje único";await fields.recognized.emit("input");await flush();
 assert.equal(calls.at(-1).email,"prueba+test@example.org");
 assert.equal(calls.at(-1).target,"pt");
 const savedCount=fields.usageMeter.value;
 const prefs=JSON.parse(window.localStorage.getItem("traductor-voz:preferences"));
 assert.deepEqual(prefs,{source:"es-AR",target:"pt",engine:"online"});
 for(const value of window.localStorage.values.values())assert.equal(value.includes("mensaje único"),false);
 const reopened=Object.fromEntries(Object.keys(fields).map(id=>[id,new Target()]));
 reopened.sourceLang.value="es-AR";reopened.targetLang.value="en";reopened.engine.value="auto";
 const reopenedWindow=new Target();reopenedWindow.isSecureContext=true;
 reopenedWindow.localStorage=window.localStorage;
 reopenedWindow.matchMedia=()=>Object.assign(new Target(),{matches:false});
 reopenedWindow.navigator=navigator;
 vm.runInNewContext(read("app.js"),{...context,window:reopenedWindow,document:{getElementById:id=>reopened[id]}});
 assert.equal(reopened.mymemoryEmail.value,"prueba+test@example.org");
 assert.equal(reopened.targetLang.value,"pt");assert.equal(reopened.engine.value,"online");
 assert.equal(reopened.recognized.value,"");assert.equal(reopened.usageMeter.value,savedCount);
 await reopened.removeEmail.emit("click");
 assert.equal(window.localStorage.getItem("traductor-voz:mymemory-email"),null);
 assert.equal(reopened.usageMeter.max,5000);
 await window.emit("storage",{key:"traductor-voz:mymemory-email"});
 assert.equal(fields.mymemoryEmail.value,"");
 fields.recognized.value="sin correo activo";await fields.recognized.emit("input");await flush();
 assert.equal(calls.at(-1).email,null);
 const record=JSON.parse(window.localStorage.getItem("traductor-voz:usage"));
 window.localStorage.setItem("traductor-voz:usage",JSON.stringify({day:record.day,count:4500}));
 await window.emit("focus");
 assert.equal(fields.quotaWarning.hidden,false);
 fields.mymemoryEmail.value="prueba@example.org";await fields.emailSettings.emit("submit",submit);
 assert.equal(fields.quotaWarning.hidden,true);
 await fields.removeEmail.emit("click");
 assert.equal(fields.quotaWarning.hidden,false);
 // Daily rollover with a deterministic clock.
 const clockFields=Object.fromEntries(Object.keys(fields).map(id=>[id,new Target()]));
 clockFields.sourceLang.value="es-AR";clockFields.targetLang.value="en";clockFields.engine.value="auto";
 let clockTime=new Date(2026,11,21,23,59,0).valueOf();
 class Clock extends Date {constructor(...args){super(...(args.length?args:[clockTime]));}}
 const clockWindow=new Target();clockWindow.isSecureContext=true;
 clockWindow.navigator=navigator;clockWindow.matchMedia=()=>Object.assign(new Target(),{matches:false});
 clockWindow.localStorage=makeStorage();
 clockWindow.localStorage.setItem("traductor-voz:usage",JSON.stringify({day:"2026-12-21",count:4100}));
 vm.runInNewContext(read("app.js"),{...context,Date:Clock,window:clockWindow,document:{getElementById:id=>clockFields[id]}});
 assert.equal(clockFields.usageMeter.value,4100);
 clockTime+=120000;await clockWindow.emit("focus");assert.equal(clockFields.usageMeter.value,0);assert.equal(clockFields.quotaWarning.hidden,true);
 clockFields.recognized.value="día nuevo";await clockFields.recognized.emit("input");await flush();
 assert.equal(JSON.parse(clockWindow.localStorage.getItem("traductor-voz:usage")).day,"2026-12-22");
 console.log("OK Optional email, validation, forwarding, removal, device preferences, no stored text, usage persistence, warning and day rollover.");
 // Independent context to test on-device translation and deliberate downloads.
 const localFields=Object.fromEntries(Object.keys(fields).map(id=>[id,new Target()]));
 localFields.sourceLang.value="es-AR";localFields.targetLang.value="en";localFields.engine.value="auto";
 const localWindow=new Target();localWindow.isSecureContext=true;localWindow.matchMedia=()=>Object.assign(new Target(),{matches:false});
 const localNavigator={onLine:false};localWindow.navigator=localNavigator;
 let localState="available", downloadCalls=0, destroyed=0;
 localWindow.Translator={availability:async()=>localState,create:async()=>{
   downloadCalls++;return {translate:async input=>"LOCAL "+input,destroy:()=>destroyed++};
 }};
 vm.runInNewContext(read("app.js"),{...context,window:localWindow,navigator:localNavigator,document:{getElementById:id=>localFields[id]},fetch:async()=>{throw Error("Unexpected online request")}});
 localFields.recognized.value="hola";await localFields.recognized.emit("input");await flush();
 assert.equal(localFields.translated.value,"LOCAL hola");assert.equal(downloadCalls,1);assert.equal(destroyed,1);assert.equal(localFields.usageMeter.value,0);
 localState="downloadable";localNavigator.onLine=true;localFields.engine.value="local";await localFields.engine.emit("change");await flush();
 assert.equal(downloadCalls,1);assert.equal(localFields.pill.textContent,"Error");
 await localFields.btnTranslate.emit("click");await new Promise(resolve=>setImmediate(resolve));assert.equal(downloadCalls,2);assert.equal(localFields.translated.value,"LOCAL hola");
 localFields.mymemoryEmail.value="session@example.org";await localFields.emailSettings.emit("submit",submit);
 assert.match(localFields.emailStatus.textContent,/solo durante esta sesión/);
 await localFields.removeEmail.emit("click");assert.equal(localFields.mymemoryEmail.value,"");
 console.log("OK Local engine when ready, offline translation, download only on manual request, storage-denial fallback.");
 // Test app-shell cache and fetch policy using mock CacheStorage.
 const handlers={}; const scope="https://example.test/TRADUCTOR-VOZ/";
 let cached=[],deleted=[],claimed=false;
 const cache={addAll:async list=>{cached=list.map(r=>r.url);},match:async req=>cached.includes(typeof req==="string"?req:req.url)?{cached:true}:undefined};
 const self={registration:{scope},addEventListener:(type,fn)=>handlers[type]=fn,clients:{claim:async()=>claimed=true},skipWaiting(){}};
 vm.runInNewContext(read("sw.js"),{self,URL,Request,caches:{open:async()=>cache,keys:async()=>["traductor-voz-v1","traductor-voz-v1.1","traductor-voz-v1.2","traductor-voz-v1.3","unrelated"],delete:async k=>deleted.push(k)},fetch:async()=>({cached:false})});
 async function lifecycle(type){let result;handlers[type]({waitUntil:p=>result=p});await result;}
 await lifecycle("install");assert.equal(cached.length,6);
 for(const cachedURL of cached)assert.equal(fs.existsSync(path.join(root,new URL(cachedURL).pathname.split("/").at(-1))),true);
 await lifecycle("activate");assert.deepEqual(deleted,["traductor-voz-v1","traductor-voz-v1.1","traductor-voz-v1.2"]);assert.equal(claimed,true);
 async function fetchEvent(request){let result;handlers.fetch({request,respondWith:p=>result=p});return result;}
 assert.equal((await fetchEvent({url:scope,method:"GET",mode:"navigate"})).cached,true);
 assert.equal((await fetchEvent({url:scope+"app.js",method:"GET",mode:"cors"})).cached,true);
 assert.equal(await fetchEvent({url:"https://api.mymemory.translated.net/get",method:"GET",mode:"cors"}),undefined);
 assert.equal(await fetchEvent({url:"https://example.test/other/page",method:"GET",mode:"navigate"}),undefined);
 console.log("OK Service Worker shell cache, targeted cleanup, offline navigation, bypass external GET.");
 console.log("All smoke tests passed (simulated APIs; not real browser install/voice/translation).");
})().catch(error=>{console.error(error);process.exitCode=1;});
