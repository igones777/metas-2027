'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'metas-test-'));
const port=20000+Math.floor(Math.random()*15000);
const base='http://127.0.0.1:'+port;
let server;
async function req(route,{method='GET',body,cookie}={}){
 const r=await fetch(base+route,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
test('API: cadastro, login, dados privados, validação, logout',async t=>{
 server=spawn(process.execPath,['--no-warnings','server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,NODE_ENV:'test',PORT:String(port),DATABASE_PATH:path.join(dir,'test.sqlite')},stdio:['ignore','pipe','pipe']});
 t.after(()=>{server.kill();fs.rmSync(dir,{recursive:true,force:true});});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Servidor não iniciou')),5000);server.stdout.once('data',()=>{clearTimeout(timer);resolve()});server.once('error',reject);});
 assert.equal((await req('/api/session')).body.user,null);
 const a=await req('/api/register',{method:'POST',body:{name:'Pessoa A',email:'a@example.com',password:'password123'}});assert.equal(a.status,201);assert.ok(a.cookie);assert.equal(a.body.state.goals.length,0);
 const b=await req('/api/register',{method:'POST',body:{name:'Pessoa B',email:'b@example.com',password:'password456'}});assert.equal(b.status,201);
 const state=a.body.state;state.goals.push({id:'g1',title:'Meta privada',category:'Pessoal',description:'Teste',date:'2027-12-31',progress:50});
 state.habits.push({id:'h1',title:'Estudar',completed:['2027-01-01']});state.tasks.push({id:'t1',title:'Planejar',date:'2027-03-01',time:'09:00',done:false});state.transactions.push({id:'f1',title:'Receita',category:'Salário',date:'2027-01-01',type:'income',amount:1500});
 assert.equal((await req('/api/state',{method:'PUT',cookie:a.cookie,body:{state}})).status,200);
 assert.deepEqual((await req('/api/session',{cookie:a.cookie})).body.state,state);
 assert.equal((await req('/api/session',{cookie:b.cookie})).body.state.goals.length,0);
 assert.equal((await req('/api/state',{method:'PUT',body:{state}})).status,401);
 assert.equal((await req('/api/state',{method:'PUT',cookie:a.cookie,body:{state:{}}})).status,400);
 assert.equal((await req('/api/login',{method:'POST',body:{email:'a@example.com',password:'incorrect'}})).status,401);
 const login=await req('/api/login',{method:'POST',body:{email:'a@example.com',password:'password123'}});assert.equal(login.status,200);assert.deepEqual(login.body.state,state);
 assert.equal((await req('/api/logout',{method:'POST',cookie:login.cookie,body:{}})).status,200);assert.equal((await req('/api/session',{cookie:login.cookie})).body.user,null);
 for(const route of ['/','/style.css','/life.js','/app.js'])assert.equal((await fetch(base+route)).status,200);
 assert.equal((await fetch(base+'/server.js')).status,404);
});
