import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {pbkdf2Sync,createHash} from 'node:crypto';
import {recoverAdmin} from '../pilot/recover-admin.mjs';
import {createWorker} from '../pilot/worker.mjs';

function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec(readFileSync(new URL('../pilot/schema.sql',import.meta.url),'utf8'));
 const salt='ab'.repeat(16),old='fixture-password-never-real',hash=pbkdf2Sync(old,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');
 const q=sql.prepare('INSERT INTO accounts VALUES(?,?,?,?,?,?,?,?,?,?)');
 const date='2026-01-01T00:00:00.000Z';
 for(const [id,role,status] of [['admin','admin','active'],['team','team','active'],['suspended','admin','suspended']])q.run(id,id,id,role,null,status,salt,hash,100000,date);
 const token='a'.repeat(64),other='b'.repeat(64),sha=x=>createHash('sha256').update(x).digest('hex');
 sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token),'admin',Date.now()+3600000);
 sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(other),'team',Date.now()+3600000);
 sql.prepare('INSERT INTO login_attempts VALUES(?,?,?)').run('admin',Date.now(),8);
 class S{constructor(q,p=[]){this.q=q;this.p=p}bind(...p){return new S(this.q,p)}async first(){return sql.prepare(this.q).get(...this.p)||null}async all(){return {results:sql.prepare(this.q).all(...this.p)}}async run(){return {meta:{changes:Number(sql.prepare(this.q).run(...this.p).changes)}}}}
 const DB={prepare:q=>new S(q),async batch(stmts){sql.exec('BEGIN IMMEDIATE');try{const r=[];for(const s of stmts)r.push(/^\s*SELECT\b/i.test(s.q)?await s.all():await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 const w=createWorker({site:'',admin:''}),origin='https://fixture.invalid',secret='fixture-general-password-never-real';
 const call=(path,{method='GET',body,cookie}={})=>w.fetch(new Request(origin+path,{method,headers:{Authorization:'Basic '+Buffer.from('mairie:'+secret).toString('base64'),Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:'__Host-srm_session='+cookie}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB,PILOT_PASSWORD:secret});
 return {sql,old,hash,token,other,call};
}
test('offline admin recovery: new credential accepted by real Worker, old sessions revoked, other role preserved',async t=>{
 const f=fixture(t),r=recoverAdmin(f.sql,'ADMIN');
 assert.match(r.password,/^[A-Za-z0-9_-]{43}$/);assert.equal(r.revoked,1);
 const a=f.sql.prepare("SELECT * FROM accounts WHERE id='admin'").get();
 assert.notEqual(a.password_hash,f.hash);assert.equal(a.password_hash,pbkdf2Sync(r.password,Buffer.from(a.salt,'hex'),a.iterations,32,'sha256').toString('hex'));
 assert.equal(f.sql.prepare("SELECT password_hash FROM accounts WHERE id='team'").get().password_hash,f.hash);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM login_attempts WHERE username='admin'").get().n,0);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM sessions WHERE account_id='team'").get().n,1);
 assert.equal(f.sql.prepare("SELECT count(*) n FROM audit WHERE action='account:password-recovery'").get().n,1);
 assert.equal((await f.call('/api/workspace',{cookie:f.token})).status,401);
 assert.equal((await f.call('/api/login',{method:'POST',body:{username:'admin',password:f.old}})).status,401);
 assert.equal((await f.call('/api/login',{method:'POST',body:{username:'admin',password:r.password}})).status,200);
});
test('offline recovery refuses unknown, suspended and non-admin accounts without changes',t=>{
 const f=fixture(t);for(const name of ['missing','team','suspended','bad name'])assert.throws(()=>recoverAdmin(f.sql,name));
 assert.equal(f.sql.prepare("SELECT password_hash FROM accounts WHERE id='admin'").get().password_hash,f.hash);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM sessions').get().n,2);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM audit').get().n,0);
});
test('offline recovery rolls back all changes on audit failure',t=>{
 const f=fixture(t);f.sql.exec("CREATE TRIGGER refuse_audit BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'fixture failure'); END");
 assert.throws(()=>recoverAdmin(f.sql,'admin'));
 assert.equal(f.sql.prepare("SELECT password_hash FROM accounts WHERE id='admin'").get().password_hash,f.hash);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM sessions').get().n,2);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM login_attempts').get().n,1);
});
