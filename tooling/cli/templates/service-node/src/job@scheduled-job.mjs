// One run of the scheduled job. It must be safe to run twice for the same period, because
// schedulers retry and sometimes fire twice.

export async function run({ now = new Date() } = {}) {
  const period = now.toISOString().slice(0, 10);
  // Business logic goes here, keyed by `period` so a second run changes nothing.
  return { period, status: 'done' };
}
