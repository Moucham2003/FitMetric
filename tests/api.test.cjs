const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { JSDOM } = require('jsdom');
const app = require('../server/app');
const Reading = require('../server/models/reading');

let db, server, origin;
const path = '/api/readings';
const key = 'Bearer ' + 'a'.repeat(64);
const other = 'Bearer ' + 'b'.repeat(64);
const payload = { kg: 80, cm: 200 };
const api = (method, suffix = '', token = key) =>
  request(server)[method](path + suffix).set('Authorization', token);

before(async () => {
  db = await MongoMemoryServer.create({ instance: { args: process.platform === 'win32' ? [] : ['--nounixsocket'] } });
  await mongoose.connect(db.getUri('test'));
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
});

test('serves only dashboard assets', async () => {
  await request(server).get('/').expect(200, /fitmetric-api/);
  await request(server).get('/.env').expect(404);
  await request(server).get('/server/app.js').expect(404);
});

test('rejects invalid credentials, ids, payloads and oversized requests', async () => {
  await request(server).get(path).expect(401);
  await api('delete', '/invalid').expect(400);
  for (const data of [{}, {cm:170, kg:'70'}, {cm:89,kg:80}, {cm:180,kg:351},
    {...payload,bmi:22}, {...payload,owner:'other'}, [payload]]) {
    await api('post').send(data).expect(400);
  }
  await api('post').type('json').send('{').expect(400);
  await api('post').send('hello').expect(415);
  await api('post').send({ data: 'z'.repeat(3000) }).expect(413);
  assert.equal(await Reading.countDocuments(),0);
});

test('persistent CRUD, BMI recalculation and browser separation', async () => {
  const {body} = await api('post').send(payload).expect(201);
  assert.equal(body.bmi,20);
  assert.equal(body.owner,undefined);
  const suffix = '/' + body.id;
  await mongoose.disconnect();
  await mongoose.connect(db.getUri('test'));
  await api('get').expect(200,[body]);
  await api('get','',other).expect(200,[]);
  await api('put',suffix,other).send(payload).expect(404);
  await api('delete',suffix,other).expect(404);
  const updated = await api('put',suffix).send({cm:200,kg:100}).expect(200);
  assert.equal(updated.body.bmi,25);
  assert.equal(updated.body.time,body.time);
  await api('delete',suffix).expect(204);
  await api('get').expect(200,[]);
});

test('dashboard switches stores, saves, retrieves and deletes via HTTP', async t => {
  const dom = await JSDOM.fromURL(origin, {
    resources: 'usable', runScripts: 'dangerously',
    beforeParse(win) {
      win.AbortSignal = AbortSignal;
      win.fetch = (path,opts) => fetch(new URL(path,origin),opts);
      win.matchMedia = () => ({matches:false});
      win.confirm = () => true;
      win.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
    }
  });
  t.after(()=>dom.window.close());
  const {window:w} = dom;
  if (w.document.readyState !== 'complete') await new Promise(resolve=>w.addEventListener('load',resolve));
  const el = id => w.document.getElementById(id);
  const change = (id,val) => {
    el(id).value = val;
    el(id).dispatchEvent(new w.Event('input',{bubbles:true}));
  };
  assert.equal(el('storageRow').hidden,false);
  change('wt','75');
  el('measure').requestSubmit();
  await el('save').onclick();
  assert.equal(await Reading.countDocuments(),0);
  change('storage','database');
  await el('save').onclick();
  assert.equal(el('status').textContent,'Saved to MongoDB');
  assert.equal(await Reading.countDocuments(),1);
  await el('limit').onchange();
  assert.match(el('entries').textContent,/75.0 kg/);
  const remove = el('entries').querySelector('button');
  await remove.onclick({currentTarget:remove});
  assert.equal(await Reading.countDocuments(),0);
  change('storage','browser');
  await el('limit').onchange();
  assert.match(el('entries').textContent,/75.0 kg/);
});

const {Account,Session} = require('../server/models/account');
const credentials = {name:'Test Person',email:'person@example.com',password:'unique test password 77'};
const auth = (client, method, endpoint = '', id = '') => {
  const req = client[method]('/api/account'+endpoint).set('X-FitMetric','dashboard');
  return id ? req.set('X-FitMetric-Account',id) : req;
};

test('account lifecycle, validation, isolation, revoked and expired sessions', async () => {
  const a = request.agent(server), b = request.agent(server);
  await a.post('/api/account/register').send(credentials).expect(403);
  await auth(a,'post','/register').set('Origin','https://example.com').send(credentials).expect(403);
  await auth(a,'post','/register').send({...credentials,password:'short'}).expect(400);
  const created = await auth(a,'post','/register').send(credentials).expect(201);
  const cookie = created.headers['set-cookie'][0];
  assert.match(cookie,/HttpOnly/);
  assert.match(cookie,/SameSite=Strict/);
  const id = created.body.id;
  assert.deepEqual(Object.keys(created.body).sort(),['email','goal','id','name','units']);
  const stored = await Account.findById(id).select('+passwordHash +salt');
  assert.notEqual(stored.passwordHash,credentials.password);
  assert.equal(stored.passwordHash.length,128);
  await auth(b,'post','/register').send({...credentials,email:'PERSON@example.com'}).expect(409);
  const second = await auth(b,'post','/register').send({...credentials,email:'second@example.com'}).expect(201);
  const secondId = second.body.id;
  const goal = {start:70,target:75};
  await auth(a,'patch','',id).send({email:'change@example.com'}).expect(400);
  await auth(a,'patch','',id).send({goal:{start:70,target:70}}).expect(400);
  await auth(a,'patch','',id).send({name:'New Name',units:'imperial',goal}).expect(200);
  const reading = await auth(a,'post','/readings',id).send(payload).expect(201);
  const endpoint = '/readings/'+reading.body.id;
  await auth(b,'get','/readings',secondId).expect(200,[]);
  await auth(b,'get','/readings',id).expect(401);
  await auth(b,'delete',endpoint,secondId).expect(404);
  await auth(b,'put',endpoint,secondId).send(payload).expect(404);
  await api('get').expect(200,[]);
  await auth(a,'post','/logout',id).expect(204);
  await auth(request(server),'get','/readings',id).set('Cookie',cookie.split(';')[0]).expect(401);
  const {email,password} = credentials;
  await auth(a,'post','/login').send({email,password:'incorrect password'}).expect(401);
  const login = await auth(a,'post','/login').send({email,password}).expect(200);
  assert.equal(login.body.name,'New Name');
  assert.deepEqual(login.body.goal,goal);
  assert.equal(login.body.units,'imperial');
  await auth(a,'get','/readings',id).expect(200,[reading.body]);
  await auth(a,'delete',endpoint,id).expect(204);
  await Session.updateMany({user:id},{expiresAt:new Date(0)});
  await auth(a,'get','/readings',id).expect(401);
});

test('dashboard account flow with cookies and isolated goals', async t => {
  let cookie = '';
  const dom = await JSDOM.fromURL(origin, {
    resources:'usable',runScripts:'dangerously',
    beforeParse(w) {
      w.AbortSignal=AbortSignal;
      w.matchMedia=()=>({matches:false});
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
      w.HTMLDialogElement.prototype.close=function(){this.open=false;};
      w.fetch=async (path,opts)=>{
        const res=await fetch(new URL(path,origin), {...opts,headers:{...opts.headers,cookie,origin}});
        const set=res.headers.get('set-cookie');
        if (set) cookie=set.split(';')[0];
        return res;
      };
    }
  });
  t.after(()=>dom.window.close());
  const w=dom.window;
  const el=id=>w.document.getElementById(id);
  const wait=async condition=>{
    for(let i=0;i<200;i++) {
      if (condition()) return;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.fail('Account UI timeout: '+el('accountMessage').textContent);
  };
  await wait(()=>w.document.readyState==='complete'&&!el('accountButton').disabled);
  el('accountButton').click();
  el('accountSwitch').click();
  el('displayName').value='Sample';
  el('email').value='ui@example.com';
  el('password').value=credentials.password;
  el('accountForm').requestSubmit();
  await wait(()=>el('accountButton').textContent==='Profile');
  assert.equal(el('storageRow').hidden,true);
  el('accountButton').click();
  el('preferred').value='imperial';
  el('accountForm').requestSubmit();
  await wait(()=>el('accountMessage').textContent==='Profile saved.');
  assert.equal(el('mass').textContent,'lb');
  el('accountClose').click();
  el('wt').value=160;
  el('wt').dispatchEvent(new w.Event('input',{bubbles:true}));
  el('measure').requestSubmit();
  await el('save').onclick();
  assert.equal(el('status').textContent,'Saved to your account');
  el('goals').click();
  el('target').value=170;
  await el('setGoal').onclick();
  assert.match(el('goalMsg').textContent,/your account/);
  assert.equal(w.localStorage.getItem('fitmetric.goal.v1'),null);
  el('analytics').click();
  await wait(()=>!el('reportContent').hidden);
  assert.match(el('intro').textContent,/Sample/);
  assert.match(el('pointValue').textContent,/160.0 lb/);
  assert.match(el('trendStats').textContent,/170.0 lb/);
  el('trendBmi').click();
  assert.equal(el('chartTitle').textContent,'BMI trend');
  el('accountButton').click();
  await el('logout').onclick();
  assert.equal(el('accountButton').textContent,'Sign in');
  assert.equal(el('wt').value,'68');
  await wait(()=>el('reportMessage').textContent.includes('No saved readings'));
  assert.equal(el('reportContent').hidden,true);
  assert.equal(el('pointValue').textContent,'');
  assert.doesNotMatch(el('intro').textContent,/Sample/);
  assert.equal(el('storageRow').hidden,false);
  el('accountButton').click();
  el('email').value='ui@example.com';
  el('password').value=credentials.password;
  el('accountForm').requestSubmit();
  await wait(()=>el('accountButton').textContent==='Profile');
  assert.equal(el('mass').textContent,'lb');
  await wait(()=>!el('reportContent').hidden);
  assert.equal(el('pointValue').textContent,'25.11');
  el('trendWeight').click();
  assert.match(el('pointValue').textContent,/160.0 lb/);
  await el('limit').onchange();
  assert.match(el('entries').textContent,/160.0 lb/);
});
