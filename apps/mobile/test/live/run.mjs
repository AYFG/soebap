// 앱의 동기화 코드를 이 컴퓨터에서 띄운 진짜 서버에 붙여 시험한다. 운영 서버에는 접속하지 않는다.
//   npm run test:live -- <서버의 bootJar 파일>
// Docker 로 빈 MariaDB 를 새로 띄우고, 끝나면 DB 와 서버를 모두 치운다. Docker 가 꺼져 있으면 켜지 않고 그만둔다.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const jar = process.argv[2] && resolve(process.argv[2]);
const java = process.env.SOEBAP_JAVA ?? 'java';
const DB = `soebap-live-test-${process.pid}`;
const secret = () => randomBytes(12).toString('hex');
const password = { db: secret(), root: secret(), read: secret(), login: secret() };

function fail(message) {
  console.error(message);
  process.exit(1);
}
const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8' });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, ready, seconds) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(500)) if (await ready()) return;
  throw new Error(`${what}을(를) ${seconds}초 동안 기다렸지만 준비되지 않았습니다`);
}

if (!jar || !existsSync(jar)) fail('서버의 jar 를 적으세요. 서버 폴더에서 ./gradlew bootJar 로 만듭니다.');
if (docker('info').status !== 0) fail('Docker 가 꺼져 있어 시험하지 않습니다.');

// 서버는 실행한 폴더의 .env 를 읽으므로 빈 폴더에서 실행한다.
const folder = mkdtempSync(join(tmpdir(), 'soebap-live-'));
const log = join(folder, 'server.log');
let server;
let status = 1;
try {
  const started = docker('run', '-d', '--rm', '--name', DB, '--tmpfs', '/var/lib/mysql', '-p', '127.0.0.1::3306',
    '-e', 'MARIADB_DATABASE=soebap', '-e', 'MARIADB_USER=soebap', '-e', `MARIADB_PASSWORD=${password.db}`, '-e', `MARIADB_ROOT_PASSWORD=${password.root}`,
    'mariadb:12.3.4');
  if (started.status !== 0) throw new Error(started.stderr);
  const sql = (text) => docker('exec', DB, 'mariadb', '-h127.0.0.1', '-uroot', `-p${password.root}`, '-e', text).status === 0;
  await until('DB', () => sql('SELECT 1'), 60);
  sql(`CREATE USER 'soebap_read'@'%' IDENTIFIED BY '${password.read}'; GRANT SELECT ON soebap.* TO 'soebap_read'@'%'`);
  const dbPort = docker('port', DB, '3306').stdout.trim().split(':').at(-1);

  const port = 20_000 + (process.pid % 20_000);
  const url = `http://127.0.0.1:${port}`;
  const out = openSync(log, 'w');
  server = spawn(java, ['-jar', jar], {
    cwd: folder,
    stdio: ['ignore', out, out],
    env: {
      ...process.env,
      SOEBAP_DB_URL: `jdbc:mariadb://127.0.0.1:${dbPort}/soebap`, SOEBAP_DB_USERNAME: 'soebap', SOEBAP_DB_PASSWORD: password.db,
      SOEBAP_DB_READ_USERNAME: 'soebap_read', SOEBAP_DB_READ_PASSWORD: password.read,
      SOEBAP_LOGIN_USERNAME: 'me', SOEBAP_LOGIN_PASSWORD: password.login,
      SOEBAP_PORT: String(port), SOEBAP_ADDRESS: '127.0.0.1', SOEBAP_PUBLIC_URL: `http://localhost:${port}`,
      // 요금이 나오는 기능은 끈다.
      SOEBAP_CLAUDE_API_KEY: '',
    },
  });
  let exited = false;
  server.on('exit', () => (exited = true));
  server.on('error', () => (exited = true));
  await until('서버', async () => {
    if (exited) throw new Error('서버가 시작하다 꺼졌습니다');
    return fetch(`${url}/actuator/health`).then((r) => r.ok, () => false);
  }, 90);

  const vitest = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.live.config.ts'], {
    stdio: 'inherit',
    env: { ...process.env, LIVE_URL: url, LIVE_PASSWORD: password.login },
  });
  status = vitest.status ?? 1;
} catch (error) {
  console.error(error.message);
  if (existsSync(log)) console.error(readFileSync(log, 'utf8').split('\n').slice(-30).join('\n'));
} finally {
  if (server && server.exitCode === null) {
    const gone = new Promise((done) => server.once('exit', done));
    server.kill();
    await Promise.race([gone, wait(10_000)]);
  }
  docker('rm', '-f', DB);
  rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(status);
