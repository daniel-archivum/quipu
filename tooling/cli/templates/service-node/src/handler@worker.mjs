// Handles one message. Consumers must be idempotent: the same message can arrive twice
// (retries, redeliveries), so handling it twice must have the same effect as handling it once.

export async function handleMessage(message, { seen = new Set() } = {}) {
  if (!message?.id) throw new Error('message without id cannot be deduplicated');
  if (seen.has(message.id)) return { status: 'duplicate' };
  seen.add(message.id);
  // Business logic goes here.
  return { status: 'done' };
}
