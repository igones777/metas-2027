'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('Frontend: renderização, indicadores, dados de exemplo e telas',()=>{
 const nodes=new Map(),listeners={},storage=new Map();
 const element=()=>({innerHTML:'',textContent:'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false;}},setAttribute(){},addEventListener(){},querySelector(){return null;}});
 const document={querySelector(s){if(!nodes.has(s))nodes.set(s,element());return nodes.get(s);},querySelectorAll(){return[];},documentElement:element(),addEventListener(name,fn){listeners[name]=fn;}};
 const context=vm.createContext({document,window:{addEventListener(){}},location:{hash:'#inicio'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},fetch:async()=>{throw Error('offline')},console,setTimeout:()=>0,clearTimeout(){},confirm:()=>true,crypto:require('node:crypto').webcrypto});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'),context);
 const run=s=>vm.runInContext(s,context),html=()=>nodes.get('#main').innerHTML;
 assert.match(html(),/Seu ano, suas metas/);run('demo()');assert.match(html(),/Guardar R\$ 5.000/);assert.equal(run('average()'),26);assert.equal(run('total("income")-total("expense")'),1200);
 run('data.goals[0].progress=100; changed()');assert.equal(run('finished()'),1);
 for(const p of ['metas','habitos','calendario','financas','conquistas','assistente']){run('page='+JSON.stringify(p)+'; render()');assert.match(html(),/<h1>/);assert.ok(html().length>500);}
 run('page="inicio"; data.goals[0].title="<img src=x onerror=alert(1)>";render()');assert.match(html(),/&lt;img/);assert.doesNotMatch(html(),/<img src=x/);
});
