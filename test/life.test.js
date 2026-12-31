'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function setup(){
 const nodes=new Map(),recordStores=new Map(),storage=new Map(),listeners={};
 const make=()=>({innerHTML:'',textContent:'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false;}},setAttribute(){},addEventListener(){},querySelector(){return null;},showModal(){this.open=true},close(){this.open=false}});
 const document={querySelector(s){if(!nodes.has(s))nodes.set(s,make());return nodes.get(s);},querySelectorAll(){return[];},documentElement:make(),addEventListener(name,fn){(listeners[name]??=[]).push(fn);},createElement(){return{click(){}}}};
 const indexedDB={open(name){if(!recordStores.has(name))recordStores.set(name,new Map());const records=recordStores.get(name);const store={getAll(){const r={result:[...records.values()]};queueMicrotask(()=>r.onsuccess?.());return r},put(r){records.set(r.id,r);return{}},add(r){records.set(r.id,r);return{}},delete(id){records.delete(id);return{}}};const db={transaction(){const tx={objectStore:()=>store,abort(){}};setImmediate(()=>tx.oncomplete?.());return tx;}};const req={result:db};queueMicrotask(()=>req.onsuccess?.());return req}};
 const context=vm.createContext({document,window:{addEventListener(){}},location:{hash:'#inicio'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},fetch:async()=>{throw Error('offline')},console,setTimeout:()=>0,clearTimeout(){},confirm:()=>true,crypto:require('node:crypto').webcrypto,indexedDB,URL,Blob,TextEncoder,TextDecoder,Uint8Array,btoa,atob});
 for(const p of ['life.js','app.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../public',p),'utf8'),context);
 return {run:s=>vm.runInContext(s,context),nodes,storage,records:recordStores,context};
}
test('Áreas extras: dez formulários, validações, registros, navegação, estatísticas e retrospectiva',async()=>{
 const {run,nodes,context}=setup();
 const kinds=run('Object.keys(LIFE_CONFIG)');assert.equal(kinds.length,10);
 for(const kind of kinds){
  context.kind=kind;
  const record=run(`(()=>{const v={};for(const f of LIFE_CONFIG[kind].fields){if(f.type==='date')v[f.name]='2027-05-10';else if(f.type==='select')v[f.name]=f.items[0];else if(f.type==='number')v[f.name]=f.name==='target'?1000:f.name==='saved'?250:f.name==='grade'?8.5:f.name==='amount'?75:2;else if(f.type!=='photo')v[f.name]='Teste '+kind;}return {...lifeValidate(kind,v),id:'test-'+kind,kind,created:Date.now(),photo:null}})()`);
  context.item=record;await run('lifeTxn("readwrite",s=>s.put(item))');
 }
 await run('loadLife()');assert.equal(run('lifeRecords.length'),10);
 for(const kind of kinds){context.kind=kind;run('page=kind;render()');assert.match(nodes.get('#main').innerHTML,/Teste /);assert.match(nodes.get('#main').innerHTML,/Editar/);}
 run('page="cofrinho";render()');assert.match(nodes.get('#main').innerHTML,/25%/);assert.match(nodes.get('#main').innerHTML,/750/);
 assert.throws(()=>run('lifeValidate("cofrinho",{title:"Teste",date:"2027-01-01",target:0,saved:0})'));
 assert.throws(()=>run('lifeDate("2027-02-29")'));
 assert.throws(()=>run('lifeValidate("academia",{title:"Teste",date:"2027-01-01",type:"Musculação",sets:-1})'));
 assert.equal(run('lifeMonthStats(4).life'),10);
 run('data.transactions.push({id:"f",title:"Receita teste",date:"2027-05-01",type:"income",amount:750,category:"Salário"});page="estatisticas";render()');
 assert.match(nodes.get('#main').innerHTML,/Detalhamento mensal/);assert.equal(run('lifeMonthStats(4).inc'),750);
 run('page="retrospectiva"; render()');assert.match(nodes.get('#main').innerHTML,/O ano que você construiu/);
 await run('lifeTxn("readwrite",s=>s.delete("test-carro"))');await run('loadLife()');assert.equal(run('lifeRecords.length'),9);
 run('page="inicio";render()');assert.match(nodes.get('#main').innerHTML,/Outras ferramentas/);
});
test('Cofre: criptografia, senha errada, desbloqueio, backup cifrado e bloqueio',async()=>{
 const {run,nodes,storage,context}=setup();run('page="cofre";render()');assert.match(nodes.get('#main').innerHTML,/Crie seu cofre/);
 await run(`(async()=>{const salt=crypto.getRandomValues(new Uint8Array(16)),key=await journalKey('senha-teste-123',salt);vaultSession={key,salt,notes:[]};await vaultWrite(vaultSession,[{id:'n1',title:'Minha nota',content:'texto privado de teste',created:1}]);render()})()`);
 const raw=storage.get('minhas-metas-cofre-2027-v1');assert.ok(raw);assert.doesNotMatch(raw,/texto privado/);assert.match(nodes.get('#main').innerHTML,/texto privado de teste/);
 run('vaultLock(false); render()');assert.match(nodes.get('#main').innerHTML,/Cofre bloqueado/);assert.doesNotMatch(nodes.get('#main').innerHTML,/texto privado/);
 context.vaultBackup=raw;await assert.rejects(run('vaultUnlockRaw(vaultBackup,"senha-errada-123")'));
 const opened=await run('vaultUnlockRaw(vaultBackup,"senha-teste-123")');assert.equal(opened.notes[0].content,'texto privado de teste');assert.ok(opened.key);
});
test('Backup das áreas: restaura dados criptografados e mantém duplicados',async()=>{
 const {run,context}=setup();await run('loadLife()');
 const backup=await run(`(async()=>{const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await journalKey('backup-teste-123',salt),record={kind:'contagem',id:'event-backup',created:1,title:'Evento teste',date:'2027-04-05',category:'Pessoal',notes:'',photo:null};const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify([record]))));return new Blob([JSON.stringify({version:1,kind:'life',salt:encode64(salt),iv:encode64(iv),cipher:encode64(cipher)})],{type:'application/json'})})()`);
 context.backup=backup;await assert.rejects(run('lifeBackupImport(backup,"senha-incorreta")'));await run('lifeBackupImport(backup,"backup-teste-123")');assert.equal(run('lifeRecords.length'),1);await run('lifeBackupImport(backup,"backup-teste-123")');assert.equal(run('lifeRecords.length'),1);assert.equal(run('lifeRecords[0].title'),'Evento teste');
});
