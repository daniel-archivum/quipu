import { handleMessage } from './handler.mjs';

// Connect your queue here. Each message is retried with backoff and moved to a dead-letter
// queue after the last attempt, so one bad message never blocks the rest.
const MAX_ATTEMPTS = 5;
let running = true;

export async function processWithRetry(message, handler = handleMessage, { baseDelayMs = 100 } = {}) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await handler(message);
    } catch (err) {
      if (attempt === MAX_ATTEMPTS) return { status: 'dead-letter', error: err.message };
      await new Promise((r) => setTimeout(r, 2 ** attempt * baseDelayMs));
    }
  }
}

async function loop() {
  console.log('{{name}} worker started');
  while (running) {
    // const message = await queue.receive();
    // if (message) await processWithRetry(message);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { running = false; });

if (import.meta.url === `file://${process.argv[1]}`) loop();
