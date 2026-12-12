const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const configuration = require('../server/config');
process.env.NODE_ENV = 'production';
const app = require('../server/app');

test('production rejects missing or unsafe configuration and local database mode', () => {
  const env = {NODE_ENV:'production',PORT:'10000'};
  assert.throws(()=>configuration(env));
  const options = {...env,MONGODB_URI:'mongodb+srv://cluster.example.com/fitmetric'};
  assert.throws(()=>configuration(options,true));
  assert.throws(()=>configuration({...options,MONGODB_URI:options.MONGODB_URI+'?tls=false'}));
  assert.equal(configuration(options).host,'0.0.0.0');
  assert.equal(configuration({}).host,'127.0.0.1');
});

test('production app behind an HTTPS proxy reports readiness and sets Secure cookies', async t => {
  await request(app).get('/healthz').expect(503,{ready:false});
  await request(app).get('/').expect(400);
  const db = await MongoMemoryServer.create({instance:{args:process.platform==='win32'?[]:['--nounixsocket']}});
  t.after(async()=>{await mongoose.disconnect(); await db.stop();});
  await mongoose.connect(db.getUri('fitmetric_test'));
  await request(app).get('/healthz').expect(200,{ready:true});
  const proxy = {Host:'fitmetric.example.com','X-Forwarded-Proto':'https','X-Forwarded-For':'192.0.2.50'};
  await request(app).get('/').set(proxy).expect('Strict-Transport-Security',/max-age/).expect(200);
  const res = await request(app).post('/api/account/register').set(proxy)
    .set('Origin','https://fitmetric.example.com').set('X-FitMetric','dashboard')
    .send({name:'Test User',email:'demo@example.com',password:'test-only-password'}).expect(201);
  assert.match(res.headers['set-cookie'][0],/; Secure/);
});
