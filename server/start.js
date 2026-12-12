const mongoose = require('mongoose');
const app = require('./app');
const { Account, Session } = require("./models/account");

let localDB;
async function disconnect() {
  await mongoose.disconnect();
  if (localDB) await localDB.stop({ doCleanup: false });
}

async function start() {
  const port = Number(process.env.PORT || 3000);
  let uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/fitmetric';
  if (process.argv.includes('--local')) {
    const { MongoMemoryServer } = require('mongodb-memory-server-core');
    const path = require('node:path');
    const dbPath = path.join(require('node:os').homedir(), '.fitmetric', 'db');
    require('node:fs').mkdirSync(dbPath, { recursive: true, mode: 0o700 });
    localDB = await MongoMemoryServer.create({
      instance: { dbPath, storageEngine: 'wiredTiger', ip: '127.0.0.1', args: process.platform === 'win32' ? [] : ['--nounixsocket'] }
    });
    uri = localDB.getUri('fitmetric');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([Account.init(), Session.init()]);
  const server = app.listen(port, '127.0.0.1', () => {
    console.log('FitMetric running at http://127.0.0.1:' + port);
  });
  server.on('error', async err => {
    console.error('Server failed to start:', err.code);
    await disconnect();
    process.exitCode = 1;
  });
  const stop = () => server.close(disconnect);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

start().catch(async err => {
  console.error('Check MongoDB or the local database download:', err.name);
  await disconnect();
  process.exitCode = 1;
});
