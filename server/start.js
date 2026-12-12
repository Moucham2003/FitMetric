const mongoose = require('mongoose');
const app = require('./app');
const configuration = require('./config');
const { Account, Session } = require("./models/account");

let localDB;
async function disconnect() {
  await mongoose.disconnect();
  if (localDB) await localDB.stop({ doCleanup: false });
}

async function start() {
  const local = process.argv.includes('--local');
  const {port,host,uri:connectionString} = configuration(process.env,local);
  let uri = connectionString;
  if (local) {
    const { MongoMemoryServer } = require('mongodb-memory-server-core');
    const path = require('node:path');
    const dbPath = path.join(require('node:os').homedir(), '.fitmetric', 'db');
    require('node:fs').mkdirSync(dbPath, { recursive: true, mode: 0o700 });
    localDB = await MongoMemoryServer.create({
      instance: { dbPath, storageEngine: 'wiredTiger', ip: '127.0.0.1', args: process.platform === 'win32' ? [] : ['--nounixsocket'] }
    });
    uri = localDB.getUri('fitmetric');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, tls: process.env.NODE_ENV === 'production' ? true : undefined });
  await Promise.all([Account.init(), Session.init()]);
  const server = app.listen(port, host, () => {
    console.log(host === '127.0.0.1' ? 'FitMetric running at http://127.0.0.1:' + port : 'FitMetric listening on port ' + port);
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
