// Experimento 4.4 — copia a entrada congelada (StreamingChain-Backend no commit 48d1809) para uma pasta isolada.
// Uso: node 4.4-migracao-ia/preparar.ts <pasta-destino>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const COMMIT = '48d1809';
export const ARQUIVOS = [
  'backend/package.json',
  'backend/tsconfig.json',
  'backend/src/status-monitor.ts',
  'backend/src/constants/contracts.js',
  'backend/src/middleware/StreamingChain/streamingChain.ts',
  'backend/src/middleware/StreamingChain/Controller/ethController.ts',
  'backend/src/middleware/StreamingChain/errors/handlerasyncErrors.ts',
  'backend/src/middleware/StreamingChain/database/querys.js',
];
const REPO = fileURLToPath(new URL('../../StreamingChain-repositório/', import.meta.url));

export function preparar(destino: string) {
  if (existsSync(destino)) throw new Error(`destino já existe: ${destino}`);
  for (const f of ARQUIVOS) {
    const alvo = join(destino, f);
    mkdirSync(dirname(alvo), { recursive: true });
    writeFileSync(alvo, execFileSync('git', ['show', `${COMMIT}:${f}`], { cwd: REPO }));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) preparar(process.argv[2]);
