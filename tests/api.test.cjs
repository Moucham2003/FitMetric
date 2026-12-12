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
