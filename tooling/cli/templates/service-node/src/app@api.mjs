// Request handling, kept apart from the server so it can be tested without opening a port.
// Add routes here; keep each handler small and move business rules to their own modules.

export async function handle(method, path) {
  if (method === 'GET' && path === '/health') {
    return { status: 200, body: { status: 'ok', service: '{{name}}' } };
  }
  return { status: 404, body: { error: 'not_found' } };
}
