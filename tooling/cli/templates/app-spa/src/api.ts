// The SPA talks only to the API layer, never directly to an internal service.
// No secret can live here: everything in this bundle is public.

const BASE = import.meta.env.VITE_API_URL as string;

export async function health(fetcher: typeof fetch = fetch): Promise<string> {
  const res = await fetcher(`${BASE}/health`);
  if (!res.ok) throw new Error(`API answered ${res.status}`);
  const body = (await res.json()) as { status: string };
  return body.status;
}
