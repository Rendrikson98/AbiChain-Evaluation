import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

type Call = { jsonrpc: '2.0'; id: unknown; method: string };

/**
 * Proxy HTTP na frente do nó que conta os métodos JSON-RPC por cliente.
 * Cada cliente usa a URL `<proxy>/<tag>`; o proxy repassa as chamadas sem alterar (lotes incluídos).
 * `reject` simula um nó sem esses métodos: responde "method not found" (-32601) sem repassar.
 * Adiciona latência: serve para contar chamadas e comparar variantes atrás do mesmo proxy, não para tempo absoluto.
 */
export async function startRpcCounter(target: string, { reject = [] as string[] } = {}) {
  const counts = new Map<string, Map<string, number>>();
  const forward = async (body: unknown) =>
    (await fetch(target, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const handle = (c: Call) =>
    reject.includes(c.method)
      ? { jsonrpc: '2.0', id: c.id, error: { code: -32601, message: `the method ${c.method} does not exist/is not available` } }
      : forward(c);

  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Call | Call[];
    const tag = decodeURIComponent((req.url ?? '/').slice(1));
    const calls = [body].flat();
    const m = counts.get(tag) ?? new Map<string, number>();
    for (const { method } of calls) m.set(method, (m.get(method) ?? 0) + 1);
    counts.set(tag, m);
    const reply = Array.isArray(body)
      ? reject.length ? await Promise.all(body.map(handle)) : await forward(body)
      : await handle(body);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(reply));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url: (tag: string) => `${base}/${encodeURIComponent(tag)}`,
    /** Devolve e zera a contagem de um cliente. */
    take(tag: string): Map<string, number> {
      const m = counts.get(tag) ?? new Map<string, number>();
      counts.delete(tag);
      return m;
    },
    stop: () => new Promise<void>((r) => server.close(() => r())),
  };
}
