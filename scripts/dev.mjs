// Starts the game server (auto-restarts on change) and the Vite dev server together.
import { spawn } from 'node:child_process';

const procs = [];
function run(name, cmd, args, env = {}) {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
  p.on('exit', (code) => {
    console.log(`[${name}] exited with ${code}`);
    for (const other of procs) if (other !== p) other.kill();
    process.exit(code ?? 0);
  });
  procs.push(p);
}

run('server', 'npx', ['tsx', 'watch', '--clear-screen=false', 'src/server/node.ts'], { PORT: process.env.API_PORT ?? '8787' });
run('client', 'npx', ['vite']);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const p of procs) p.kill(sig);
  });
}
