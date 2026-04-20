const { execSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const port = Number(process.env.PORT) || 3000;
const projectRoot = process.cwd();
const distMain = path.join(projectRoot, 'dist', 'main');
const lockFile = path.join(projectRoot, '.devserver.pid');

function run(command) {
  try {
    return execSync(command, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

function getListeningPids() {
  const output = run(`lsof -nP -iTCP:${port} -sTCP:LISTEN`);
  if (!output) return [];

  return output
    .split('\n')
    .slice(1)
    .map((line) => line.trim().split(/\s+/)[1])
    .filter(Boolean)
    .map(Number)
    .filter((pid) => Number.isFinite(pid));
}

function getCommand(pid) {
  return run(`ps -p ${pid} -o command= -ww`);
}

function isProcessRunning(pid) {
  return Boolean(run(`ps -p ${pid} -o pid=`));
}

function acquireLock() {
  if (fs.existsSync(lockFile)) {
    const pidText = fs.readFileSync(lockFile, 'utf8').trim();
    const pid = Number(pidText);
    if (Number.isFinite(pid) && isProcessRunning(pid)) {
      process.stderr.write(
        `Dev server is already running (pid ${pid}).\n` +
          'Stop it before starting another instance.\n',
      );
      process.exit(1);
    }
  }

  fs.writeFileSync(lockFile, String(process.pid));
  const cleanup = () => {
    try {
      fs.unlinkSync(lockFile);
    } catch {
      // noop
    }
  };

  process.on('exit', cleanup);
  process.on('SIGINT', () => process.exit(130));
  process.on('SIGTERM', () => process.exit(143));
}

function getProjectWatchPids() {
  const output = run('ps -ax -o pid=,command=');
  if (!output) return [];

  return output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [pid, ...rest] = line.split(/\s+/);
      return { pid: Number(pid), command: rest.join(' ') };
    })
    .filter(
      ({ pid, command }) =>
        Number.isFinite(pid) &&
        command.includes(projectRoot) &&
        command.includes('nest start') &&
        command.includes('--watch'),
    )
    .map(({ pid }) => pid);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function terminateProcess(pid, command) {
  process.stdout.write(
    `Stopping existing process on port ${port} (pid ${pid}): ${command}\n`,
  );

  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    return;
  }

  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    await sleep(200);
    if (!run(`ps -p ${pid} -o pid=`)) {
      return;
    }
  }

  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    return;
  }
}

(async () => {
  acquireLock();

  const watchPids = getProjectWatchPids();
  for (const pid of watchPids) {
    const command = getCommand(pid);
    await terminateProcess(pid, command);
  }

  const pids = getListeningPids();
  if (pids.length === 0) return;

  for (const pid of pids) {
    const command = getCommand(pid);
    const isProjectProcess =
      command.includes(projectRoot) &&
      (command.includes(distMain) || command.includes('nest start'));

    if (!isProjectProcess) {
      process.stderr.write(
        `Port ${port} is already in use by another process:\n` +
          `  pid ${pid}: ${command}\n` +
          'Stop it or change PORT before running start:dev.\n',
      );
      process.exit(1);
    }

    await terminateProcess(pid, command);
  }
})();
