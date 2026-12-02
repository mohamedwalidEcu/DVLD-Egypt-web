import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

const DEFAULT_MONGOD_PATH =
  process.platform === 'win32'
    ? 'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe'
    : 'mongod';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function waitForTcp(port, timeoutMs = 15000) {
  const startedAt = Date.now();
  let lastError = '';
  return new Promise((resolve, reject) => {
    const check = () => {
      const socket = net.createConnection({ host: '127.0.0.1', port });
      socket.once('connect', () => {
        socket.end();
        resolve();
      });
      socket.once('error', (err) => {
        lastError = `${err.code || err.message}`;
        socket.destroy();
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`Timed out waiting for mongod on port ${port} (${lastError})`));
        } else {
          setTimeout(check, 200);
        }
      });
    };
    check();
  });
}

/**
 * Starts an isolated single-node MongoDB 8.3 replica set in a temp directory
 * so Mongoose ACID transactions work deterministically in integration tests.
 */
export async function startTestReplicaSet() {
  if (process.env.MONGODB_TEST_RS_URI) {
    const dbName = `dvld_test_${crypto.randomUUID().replace(/-/g, '')}`;
    const isolatedUploadDir = path.join(os.tmpdir(), 'dvld-test-uploads', dbName);
    fs.mkdirSync(isolatedUploadDir, { recursive: true });
    process.env.UPLOAD_DIR = isolatedUploadDir;

    const rsName = process.env.MONGODB_TEST_RS_NAME || 'rs0';
    const rsUri = `${process.env.MONGODB_TEST_RS_URI}/${dbName}?replicaSet=${rsName}`;
    await mongoose.connect(rsUri);

    return {
      uri: rsUri,
      async stop() {
        await mongoose.connection.dropDatabase().catch(() => {});
        await mongoose.disconnect();
        try {
          fs.rmSync(isolatedUploadDir, { recursive: true, force: true });
        } catch {
          // Ignore temp cleanup issues
        }
      },
    };
  }

  const mongodBin = process.env.MONGOD_BIN || DEFAULT_MONGOD_PATH;
  const port = await getFreePort();
  const baseTmp = path.resolve(process.cwd(), '.tmp-mongo-test');
  fs.mkdirSync(baseTmp, { recursive: true });
  const dbPath = fs.mkdtempSync(path.join(baseTmp, 'rs-'));
  const isolatedUploadDir = path.join(dbPath, 'uploads');
  fs.mkdirSync(isolatedUploadDir, { recursive: true });
  process.env.UPLOAD_DIR = isolatedUploadDir;

  const child = spawn(
    mongodBin,
    [
      '--replSet',
      'rs0',
      '--port',
      String(port),
      '--dbpath',
      dbPath,
      '--bind_ip',
      '127.0.0.1',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let logs = '';
  child.stdout?.on('data', (chunk) => {
    logs += chunk.toString();
  });
  child.stderr?.on('data', (chunk) => {
    logs += chunk.toString();
  });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error('mongod exited early:', code, logs.slice(-1000));
    }
  });

  try {
    await waitForTcp(port);
  } catch (err) {
    console.error('mongod startup logs:', logs.slice(-1500));
    child.kill();
    throw err;
  }

  const directUri = `mongodb://127.0.0.1:${port}/dvld_test?directConnection=true`;
  await mongoose.connect(directUri);

  // Initialize replica set once and wait until this node becomes PRIMARY
  try {
    await mongoose.connection.db.admin().command({
      replSetInitiate: {
        _id: 'rs0',
        members: [{ _id: 0, host: `127.0.0.1:${port}` }],
      },
    });
  } catch {
    // Already initiated
  }

  for (let i = 0; i < 40; i++) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (hello.isWritablePrimary) break;
    await new Promise((r) => setTimeout(r, 250));
  }

  await mongoose.disconnect();

  const rsUri = `mongodb://127.0.0.1:${port}/dvld_test?replicaSet=rs0`;
  await mongoose.connect(rsUri);

  return {
    uri: rsUri,
    async stop() {
      await mongoose.disconnect();
      child.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 800));
      try {
        fs.rmSync(dbPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        // Ignore locked Windows handle on cleanup
      }
    },
  };
}
