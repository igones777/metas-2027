'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
const scrypt = promisify(crypto.scrypt);
const port = Number(process.env.PORT || 3000);
const dbPath = path.resolve(process.env.DATABASE_PATH || './data/metas.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);`);
const empty = name => ({goals:[],habits:[],tasks:[],transactions:[],profile:{name}});
const bad = (message,status=400) => Object.assign(new Error(message),{status});
const json = (res,status,data) => {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
const cookie = (req, token, ttl) => 'metas_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+ttl+((process.env.NODE_ENV==='production'||req.socket.encrypted)?'; Secure':'');
const tokenOf = req => (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('metas_session='))?.split('=')[1]||'';
const sessionUser = req => {const token=tokenOf(req);if(!token)return null;return db.prepare('SELECT users.* FROM sessions JOIN users ON sessions.user_id=users.id WHERE token_hash=? AND expires>?').get(hash(token),Date.now())||null;};
const publicUser = row => ({id:row.id,name:row.name,email:row.email});
const payload = row => ({user:publicUser(row),state:JSON.parse(row.state)});
async function body(req){
  if(!String(req.headers['content-type']||'').startsWith('application/json'))throw bad('Formato de dados inválido.',415);
  let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>1024*1024)throw bad('Os dados ultrapassam 1 MB.',413);chunks.push(chunk);}
  try{const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();return parsed;}catch{throw bad('JSON inválido.');}
}
const str=(s,max=160)=>typeof s==='string'&&s.length<=max;
const date=s=>str(s,10)&&/^2027-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const validId=x=>str(x.id,100)&&x.id.length>0;
function validateState(s){
  if(!s||typeof s!=='object'||!s.profile||!str(s.profile.name,160))return false;
  const arrays=['goals','habits','tasks','transactions'];if(!arrays.every(k=>Array.isArray(s[k])&&s[k].length<=1000&&s[k].every(x=>x&&typeof x==='object'&&validId(x))&&new Set(s[k].map(x=>x.id)).size===s[k].length))return false;
  return s.goals.every(g=>str(g.title)&&g.title.trim()&&str(g.category,50)&&str(g.description,1000)&&(g.date===''||date(g.date))&&Number.isFinite(g.progress)&&g.progress>=0&&g.progress<=100)&&
    s.habits.every(h=>str(h.title)&&h.title.trim()&&Array.isArray(h.completed)&&h.completed.length<=365&&h.completed.every(date))&&
    s.tasks.every(t=>str(t.title)&&t.title.trim()&&date(t.date)&&str(t.time,5)&&(!t.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))&&typeof t.done==='boolean')&&
    s.transactions.every(t=>str(t.title)&&t.title.trim()&&['income','expense'].includes(t.type)&&str(t.category,50)&&date(t.date)&&Number.isFinite(t.amount)&&t.amount>0&&t.amount<=999999999);
}
const attempts=new Map();
function rateLimit(req){const key=req.socket.remoteAddress||'unknown',now=Date.now(),entry=attempts.get(key);if(entry&&entry.until>now){if(entry.count>=30)throw bad('Muitas tentativas. Aguarde alguns minutos.',429);entry.count++;}else attempts.set(key,{count:1,until:now+10*60e3});if(attempts.size>5000)for(const[k,v]of attempts)if(v.until<=now)attempts.delete(k);}
function createSession(req,res,row){const token=crypto.randomBytes(32).toString('hex'),ttl=60*60*24*30;db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),row.id,Date.now()+ttl*1000);res.setHeader('Set-Cookie',cookie(req,token,ttl));return payload(row);}
function verifySameOrigin(req){if(req.headers['sec-fetch-site']==='cross-site')throw bad('Origem não permitida.',403);if(req.headers.origin){let host;try{host=new URL(req.headers.origin).host}catch{throw bad('Origem não permitida.',403)}if(host!==req.headers.host&&host!==process.env.PUBLIC_HOST)throw bad('Origem não permitida.',403);}}
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/app.js':'app.js','/life.js':'life.js'};
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  try{
    const route=new URL(req.url,'http://localhost').pathname;
    if(route.startsWith('/api/')){
      if(req.method!=='GET')verifySameOrigin(req);
      if(route==='/api/session'&&req.method==='GET'){const row=sessionUser(req);return json(res,200,row?payload(row):{user:null,state:null});}
      if((route==='/api/register'||route==='/api/login')&&req.method==='POST'){
        rateLimit(req);const b=await body(req);
        const email=typeof b.email==='string'?b.email.trim().toLowerCase():'',name=typeof b.name==='string'?b.name.trim():'',password=b.password;
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||typeof password!=='string'||password.length<8||password.length>128)throw bad('Digite um e-mail válido e uma senha de 8 a 128 caracteres.');
        if(route==='/api/register'){
          if(!name||name.length>160)throw bad('Informe um nome válido.');
          const salt=crypto.randomBytes(16).toString('hex'),passwordHash=(await scrypt(password,salt,64)).toString('hex');
          let inserted;try{inserted=db.prepare('INSERT INTO users(name,email,salt,password_hash,state) VALUES(?,?,?,?,?)').run(name,email,salt,passwordHash,JSON.stringify(empty(name)));}catch(e){if(db.prepare('SELECT id FROM users WHERE email=?').get(email))throw bad('Este e-mail já possui uma conta.',409);throw e;}
          return json(res,201,createSession(req,res,db.prepare('SELECT * FROM users WHERE id=?').get(inserted.lastInsertRowid)));
        }
        const row=db.prepare('SELECT * FROM users WHERE email=?').get(email);
        const expected=row?Buffer.from(row.password_hash,'hex'):Buffer.alloc(64);
        const check=await scrypt(password,row?.salt||'dummy-constant-salt',64);
        if(!crypto.timingSafeEqual(check,expected)||!row)throw bad('E-mail ou senha incorretos.',401);
        return json(res,200,createSession(req,res,row));
      }
      if(route==='/api/logout'&&req.method==='POST'){await body(req);const token=tokenOf(req);if(token)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token));res.setHeader('Set-Cookie',cookie(req,'',0));return json(res,200,{ok:true});}
      if(route==='/api/state'&&req.method==='PUT'){const row=sessionUser(req);if(!row)throw bad('Entre na sua conta novamente.',401);const b=await body(req);if(!validateState(b.state))throw bad('Dados inválidos ou limite de registros atingido.');db.prepare('UPDATE users SET state=? WHERE id=?').run(JSON.stringify(b.state),row.id);return json(res,200,{ok:true});}
      return json(res,404,{error:'Rota não encontrada.'});
    }
    if((req.method==='GET'||req.method==='HEAD')&&Object.hasOwn(files,route)){
      const file=path.join(__dirname,'public',files[route]);res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-cache'});return req.method==='HEAD'?res.end():fs.createReadStream(file).pipe(res);
    }
    return json(res,404,{error:'Página não encontrada.'});
  }catch(e){if(!e.status)console.error(e);if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Erro interno do servidor.'});else res.end();}
});
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(port,'0.0.0.0',()=>console.log('Minhas Metas 2027 rodando na porta '+port));
