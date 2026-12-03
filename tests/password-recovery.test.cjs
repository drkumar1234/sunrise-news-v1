require('./helpers/register-server-ts.cjs');
const Module=require('node:module'),path=require('node:path');const load=Module._load;Module._load=function(request,parent,main){return load.call(this,request.startsWith('@/')?path.join(process.cwd(),'src',request.slice(2)):request,parent,main);};
const {test,beforeEach,afterEach}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const {createHash}=require('node:crypto');
const auth=require('../src/lib/auth.ts'),storage=require('../src/lib/storage.ts'),reset=require('../src/app/api/auth/reset-password/route.ts');
const origin='https://recovery.example';const code='recovery-test-code-with-32-characters-minimum';const password='NewOwnerPassword-test-only-2026';let saved,dir;
let originalFetch;
const ownerRecovery=require('../src/lib/owner-credentials.ts');
const emailRoute=require('../src/app/api/auth/recovery-code/route.ts');
const keys=['RECOVERY_SITE_URL','URL','SITE_URL','NEXT_PUBLIC_SITE_URL','RESEND_API_KEY','RECOVERY_FROM_EMAIL','ADMIN_EMAIL','ADMIN_PASSWORD','ADMIN_RECOVERY_CODE_HASHES','SUNRISE_STORAGE','SUNRISE_DATA_DIR','SESSION_SECRET'];
const request=(body,otherOrigin=origin)=>new Request(origin+'/api/auth/reset-password',{method:'POST',headers:{origin:otherOrigin,'content-type':'application/json'},body:JSON.stringify(body)});
const input=()=>({email:'owner@example.test',code,password,confirmPassword:password});
beforeEach(async()=>{originalFetch=global.fetch;saved=Object.fromEntries(keys.map(key=>[key,process.env[key]]));await fs.mkdir('work',{recursive:true});dir=await fs.mkdtemp(path.resolve('work/recovery-test-'));process.env.SUNRISE_DATA_DIR=dir;process.env.SUNRISE_STORAGE='local';process.env.ADMIN_EMAIL='owner@example.test';process.env.ADMIN_PASSWORD='BootstrapPassword-test-only';process.env.ADMIN_RECOVERY_CODE_HASHES=JSON.stringify([createHash('sha256').update(code).digest('hex')]);for(const key of ['URL','SITE_URL','NEXT_PUBLIC_SITE_URL'])delete process.env[key];process.env.RECOVERY_SITE_URL=origin;delete process.env.SESSION_SECRET;});
afterEach(async()=>{global.fetch=originalFetch;for(const [key,value] of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}assert.ok(dir.startsWith(path.resolve('work')+path.sep));await fs.rm(dir,{recursive:true,force:true});});
test('owner recovery changes login, revokes sessions, stores only a salted hash and consumes the code once',async()=>{const token=await auth.createSession();assert.equal((await reset.POST(request(input()))).status,200);assert.equal(await auth.verifySession(token),null);const loginReq=new Request(origin+'/api/auth/login',{method:'POST',headers:{origin}});assert.equal((await auth.authenticate(loginReq,input().email,password)).role,'super_admin');await assert.rejects(()=>auth.authenticate(loginReq,input().email,'BootstrapPassword-test-only'),{status:401});assert.equal((await reset.POST(request(input()))).status,400);const data=await storage.readJSON('sunrise-auth','owner-password-v1',()=>null);assert.equal(data.credential.iterations,100000);assert.ok(!JSON.stringify(data).includes(password));assert.ok(!JSON.stringify(data).includes(code));});
test('recovery rejects cross-origin, wrong email/code, short and mismatched passwords without changing login',async()=>{const token=await auth.createSession();assert.equal((await reset.POST(request(input(),'https://other.example'))).status,403);for(const item of [{...input(),email:'other@example.test'},{...input(),code:'wrong-code-with-more-than-32-characters'},{...input(),password:'short',confirmPassword:'short'},{...input(),confirmPassword:'different'}])assert.equal((await reset.POST(request(item))).status,400);assert.equal((await auth.verifySession(token)).role,'super_admin');});
test('simultaneous resets cannot reuse a recovery code and environment rotation supersedes stored credentials',async()=>{const responses=await Promise.all([reset.POST(request(input())),reset.POST(request(input()))]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,400]);process.env.ADMIN_PASSWORD='RotatedBootstrapPassword-test-only';const req=new Request(origin+'/api/auth/login',{method:'POST',headers:{origin}});assert.equal((await auth.authenticate(req,input().email,process.env.ADMIN_PASSWORD)).role,'super_admin');await assert.rejects(()=>auth.authenticate(req,input().email,password),{status:401});});
test('recovery has an independent persisted rate limit',async()=>{for(let i=0;i<8;i++)assert.equal((await reset.POST(request({...input(),code:'incorrect-code-with-32-characters-minimum'}))).status,400);assert.equal((await reset.POST(request(input()))).status,429);});

const emailInput=()=>request({email:process.env.ADMIN_EMAIL});
function configureMail(){process.env.RESEND_API_KEY='test-only-key';process.env.RECOVERY_FROM_EMAIL='newsroom@example.test';}
function captureMail(){const messages=[];global.fetch=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');messages.push(JSON.parse(options.body));return Response.json({id:'test-email-id'});};return messages;}
const deliveredCode=message=>message.text.match(/is:\n\n([^\n]+)/)[1];
test('email code sends only to the owner, is not returned or stored in plaintext, and works once',async()=>{configureMail();const messages=captureMail();const response=await emailRoute.POST(emailInput());assert.equal(response.status,200);assert.equal(messages.length,1);assert.deepEqual(messages[0].to,[process.env.ADMIN_EMAIL]);const sentCode=deliveredCode(messages[0]);assert.equal(sentCode.length,43);assert.ok(!(await response.text()).includes(sentCode));const stored=await storage.readJSON('sunrise-auth','owner-password-v1',()=>null);assert.ok(!JSON.stringify(stored).includes(sentCode));assert.equal((await reset.POST(request({...input(),code:sentCode}))).status,200);assert.equal((await reset.POST(request({...input(),code:sentCode}))).status,400);});
test('resend enforces cooldown, invalidates the previous email code and rejects expired codes',async()=>{configureMail();const messages=captureMail();await ownerRecovery.emailOwnerRecoveryCode(process.env.ADMIN_EMAIL);await assert.rejects(()=>ownerRecovery.emailOwnerRecoveryCode(process.env.ADMIN_EMAIL),{status:429});await storage.mutateJSON('sunrise-auth','owner-password-v1',()=>({usedCodes:[]}),state=>{state.lastEmailAt=Date.now()-61000;});await ownerRecovery.emailOwnerRecoveryCode(process.env.ADMIN_EMAIL);assert.equal((await reset.POST(request({...input(),code:deliveredCode(messages[0])}))).status,400);await storage.mutateJSON('sunrise-auth','owner-password-v1',()=>({usedCodes:[]}),state=>{state.emailCode.expiresAt=Date.now()-1;});assert.equal((await reset.POST(request({...input(),code:deliveredCode(messages[1])}))).status,400);});
test('missing email setup and failed delivery cannot claim success or leave a usable code',async()=>{delete process.env.RESEND_API_KEY;assert.equal((await emailRoute.POST(emailInput())).status,503);configureMail();global.fetch=async()=>Response.json({error:'private provider diagnostics'},{status:403});const response=await emailRoute.POST(emailInput());assert.equal(response.status,502);assert.ok(!(await response.text()).includes('private provider'));const stored=await storage.readJSON('sunrise-auth','owner-password-v1',()=>null);assert.equal(stored.emailCode,undefined);});
test('email requests reject cross-origin calls, do not email unknown addresses and persist send limits',async()=>{configureMail();const messages=captureMail();assert.equal((await emailRoute.POST(request({email:process.env.ADMIN_EMAIL},'https://other.example'))).status,403);for(let i=0;i<5;i++)assert.equal((await emailRoute.POST(request({email:'unknown@example.test'}))).status,200);assert.equal(messages.length,0);assert.equal((await emailRoute.POST(emailInput())).status,429);});

test('valid owner and employee sessions propagate transient storage outages instead of returning 401',async()=>{
  const sessionRoute=require('../src/app/api/auth/session/route.ts');
  const employees=require('../src/lib/employees.ts');
  const ownerToken=await auth.createSession();
  const employee=await employees.enrollEmployee('QA Reporter','qa-reporter@example.test','QA-reporter-password-only');
  const employeeToken=await auth.createSession(Date.now(),{id:employee.id,name:employee.name,role:employee.role});
  const originalRead=storage.readJSON;
  try{
    storage.readJSON=async()=>{throw new Error('Temporary QA storage outage');};
    const response=await sessionRoute.GET(new Request(origin+'/api/auth/session',{headers:{cookie:auth.SESSION_COOKIE+'='+ownerToken}}));
    assert.equal(response.status,500);
    storage.readJSON=async(store,key,fallback)=>{if(key==='employees-v1')throw new Error('Temporary QA employee-store outage');return originalRead(store,key,fallback);};
    const employeeResponse=await sessionRoute.GET(new Request(origin+'/api/auth/session',{headers:{cookie:auth.SESSION_COOKIE+'='+employeeToken}}));
    assert.equal(employeeResponse.status,500);
  }finally{storage.readJSON=originalRead;}
  assert.equal((await auth.verifySession(ownerToken)).role,'super_admin');
  assert.equal((await auth.verifySession(employeeToken)).id,employee.id);
});
test('recovery routes use trusted Netlify client headers and keep distinct client buckets',async()=>{
  process.env.SUNRISE_STORAGE='netlify';configureMail();
  const originalConsume=storage.consumeRateLimit,keys=[];
  storage.consumeRateLimit=async key=>{keys.push(key);return true;};
  try{
    for(const ip of ['192.0.2.1','192.0.2.2']){
      const headers={origin,'content-type':'application/json','x-nf-client-connection-ip':ip,'cf-connecting-ip':'198.51.100.7','x-forwarded-for':'203.0.113.9'};
      assert.equal(auth.authClientAddress(new Request(origin,{headers})),ip);
      assert.equal((await reset.POST(new Request(origin+'/api/auth/reset-password',{method:'POST',headers,body:JSON.stringify({...input(),code:'invalid'})}))).status,400);
      assert.equal((await emailRoute.POST(new Request(origin+'/api/auth/recovery-code',{method:'POST',headers,body:JSON.stringify({email:'unknown@example.test'})}))).status,200);
    }
    assert.notEqual(keys[0],keys[4]);assert.notEqual(keys[2],keys[6]);
    process.env.SUNRISE_STORAGE='cloudflare';
    assert.equal(auth.authClientAddress(new Request(origin,{headers:{'cf-connecting-ip':'198.51.100.7','x-nf-client-connection-ip':'192.0.2.1'}})),'198.51.100.7');
  }finally{storage.consumeRateLimit=originalConsume;}
});
test('verified password recovery issues a fresh owner session while login brute-force limits remain intact',async()=>{
  const sessionRoute=require('../src/app/api/auth/session/route.ts');
  const oldToken=await auth.createSession();
  const loginRequest=new Request(origin+'/api/auth/login',{method:'POST',headers:{origin}});
  for(let i=0;i<8;i++)await assert.rejects(()=>auth.authenticate(loginRequest,input().email,'Wrong-only-for-QA-password'),{status:401});
  const globalKey=createHash('sha256').update('login-global').digest('hex');
  await storage.mutateJSON('sunrise-rate-limits',globalKey,()=>({startedAt:Date.now(),count:0}),state=>{state.count=60;});
  const response=await reset.POST(request(input()));assert.equal(response.status,200);
  const newCookie=response.headers.get('set-cookie');assert.ok(newCookie.includes(auth.SESSION_COOKIE+'='));assert.ok(/HttpOnly/i.test(newCookie));
  assert.equal(await auth.verifySession(oldToken),null);
  const sessionResponse=await sessionRoute.GET(new Request(origin+'/api/auth/session',{headers:{cookie:newCookie.split(';')[0]}}));
  assert.equal(sessionResponse.status,200);assert.equal((await sessionResponse.json()).user.role,'super_admin');
  assert.equal((await storage.readJSON('sunrise-rate-limits',globalKey,()=>null)).count,60);
  await assert.rejects(()=>auth.authenticate(loginRequest,input().email,password),{status:429});
});
test('recovery email uses only a trusted configured canonical site URL',async()=>{
  configureMail();const messages=captureMail();process.env.RECOVERY_SITE_URL='https://sunrise-news-v1.netlify.app';
  await ownerRecovery.emailOwnerRecoveryCode(process.env.ADMIN_EMAIL);
  assert.ok(messages[0].text.includes('https://sunrise-news-v1.netlify.app/admin/forgot-password'));
  assert.ok(!messages[0].text.includes('workers.dev'));
  delete process.env.RECOVERY_SITE_URL;process.env.URL='https://custom-news.example/ignored-path?ignored=yes';
  assert.equal(ownerRecovery.ownerRecoveryURL(),'https://custom-news.example/admin/forgot-password');
  delete process.env.URL;process.env.SUNRISE_STORAGE='cloudflare';
  assert.equal(ownerRecovery.ownerRecoveryURL(),'https://sunrise-news-v1.drkumarpdr.workers.dev/admin/forgot-password');
  process.env.SUNRISE_STORAGE='netlify';assert.equal(ownerRecovery.ownerRecoveryURL(),'https://sunrise-news-v1.netlify.app/admin/forgot-password');
  for(const unsafe of ['javascript:alert(1)','https://user:password@example.test','http://untrusted.example']){
    process.env.RECOVERY_SITE_URL=unsafe;assert.throws(()=>ownerRecovery.ownerRecoveryURL(),{status:503});
  }
});

test('a post-reset session failure reports that the password changed instead of returning an ambiguous error',async()=>{
  const originalCreateSession=auth.createSession;
  let response;
  try{
    auth.createSession=async()=>{throw new Error('QA session-store outage after password commit');};
    response=await reset.POST(request(input()));
  }finally{auth.createSession=originalCreateSession;}
  assert.equal(response.status,200);const result=await response.json();
  assert.equal(result.passwordChanged,true);assert.equal(result.signedIn,false);
  assert.match(result.message,/password has changed/i);assert.match(result.message,/code has been used/i);
  assert.match(response.headers.get('set-cookie'),/Max-Age=0/i);
  const loginRequest=new Request(origin+'/api/auth/login',{method:'POST',headers:{origin}});
  assert.equal((await auth.authenticate(loginRequest,input().email,password)).role,'super_admin');
  assert.equal((await reset.POST(request(input()))).status,400,'The response must not suggest reusing the consumed code');
});
