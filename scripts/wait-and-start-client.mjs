import { spawn } from 'node:child_process';

const HEALTH_URL = process.env.API_HEALTH_URL || 'http://127.0.0.1:5000/api/health';
const POLL_MS = 400;
const MAX_WAIT_MS = 45_000;

async function waitForApiReady() {
  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(HEALTH_URL);
      if (res.ok) return true;
    } catch {
      // API still booting or connecting to MongoDB
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return false;
}

const ready = await waitForApiReady();
if (!ready) {
  console.error(`Timed out waiting for backend health at ${HEALTH_URL}`);
  process.exit(1);
}

const child = spawn('npm', ['--prefix', 'client', 'run', 'dev'], {
  stdio: 'inherit',
  shell: true,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
