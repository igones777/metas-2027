'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('Frontend: renderização, indicadores, dados de exemplo e telas',()=>{
 const nodes=new Map(),listeners={},storage=new Map();
 const element=()=>({innerHTML:'',textContent:'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false;}},setAttribute(){},addEventListener(){},querySelector(){return null;}});
 const document={querySelector(s){if(!nodes.has(s))nodes.set(s,element());return nodes.get(s);},querySelectorAll(){return[];},documentElement:element(),addEventListener(name,fn){listeners[name]=fn;}};
 const context=vm.createContext({document,window:{addEventListener(){}},location:{hash:'#inicio'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},fetch:async()=>{throw Error('offline')},console,setTimeout:()=>0,clearTimeout(){},confirm:()=>true,crypto:require('node:crypto').webcrypto});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/life.js'),'utf8'),context);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'),context);
 const run=s=>vm.runInContext(s,context),html=()=>nodes.get('#main').innerHTML;
 assert.match(html(),/Seu ano, suas metas/);run('demo()');assert.match(html(),/Guardar R\$ 5.000/);assert.equal(run('average()'),26);assert.equal(run('total("income")-total("expense")'),1200);
 run('data.goals[0].progress=100; changed()');assert.equal(run('finished()'),1);
 for(const p of ['metas','habitos','calendario','financas','conquistas','assistente']){run('page='+JSON.stringify(p)+'; render()');assert.match(html(),/<h1>/);assert.ok(html().length>500);}
 run('page="inicio"; data.goals[0].title="<img src=x onerror=alert(1)>";render()');assert.match(html(),/&lt;img/);assert.doesNotMatch(html(),/<img src=x/);
});

test('Diário privado: datas, links seguros, persistência local simulada e backup criptografado', async()=>{
 const nodes=new Map(),records=new Map(),storage=new Map();
 const make=()=>({innerHTML:'',textContent:'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false;}},setAttribute(){},addEventListener(){},querySelector(){return null;}});
 const document={querySelector(s){if(!nodes.has(s))nodes.set(s,make());return nodes.get(s);},querySelectorAll(){return[];},documentElement:make(),addEventListener(){},createElement(){return{click(){}}}};
 // Simula as transações assíncronas de IndexedDB sem enviar nada pela rede.
 const fakeStore={
  getAll(){const r={result:[...records.values()]};queueMicrotask(()=>r.onsuccess?.());return r;},
  put(r){records.set(r.id,r);return{};},add(r){records.set(r.id,r);return{};},delete(id){records.delete(id);return{};}
 };
 const db={transaction(){const tx={objectStore:()=>fakeStore,abort(){}};setImmediate(()=>tx.oncomplete?.());return tx;}};
 const indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess?.());return req;}};
 const context=vm.createContext({document,window:{addEventListener(){}},location:{hash:'#inicio'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},fetch:async()=>{throw Error('offline')},console,setTimeout:()=>0,clearTimeout(){},confirm:()=>true,crypto:require('node:crypto').webcrypto,indexedDB,URL,Blob,TextEncoder,TextDecoder,Uint8Array,btoa,atob});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/life.js'),'utf8'),context);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'),context);
 const run=s=>vm.runInContext(s,context);
 assert.equal(run('safeJournalUrl("https://example.com/video")'),'https://example.com/video');
 assert.throws(()=>run('safeJournalUrl("javascript:alert(1)")'));
 assert.throws(()=>run('journalDate("2027-02-30")'));
 assert.throws(()=>run('journalTime("25:00")'));
 await run('journalTransaction("readwrite",s=>s.put({id:"local",date:"2027-03-01",time:"15:30",url:"https://example.com",photo:new Blob(["test"],{type:"image/png"}),created:1}))');
 await run('page="punhetas"; loadJournal()');
 assert.match(nodes.get('#main').innerHTML,/01\/03\/2027 às 15:30/);
 assert.match(nodes.get('#main').innerHTML,/Foto anexada/);
 assert.equal(run('journalRecords.length'),1);
 assert.equal(run('journalRecords[0].photo.size'),4);
 const encrypted=await run('(async()=>{const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await journalKey("senha-teste",salt);return crypto.subtle.encrypt({name:"AES-GCM",iv},k,new TextEncoder().encode("privado"));})()');
 assert.ok(encrypted.byteLength>7);
 await run('journalTransaction("readwrite",s=>s.delete("local"));');
 await run('loadJournal()');
 assert.equal(run('journalRecords.length'),0);
});
