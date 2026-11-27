// scripts/build.mjs
// ─────────────────────────────────────────────────────────────────────────────
// Build de producción (tests + Vite) usando un TEMPORAL LOCAL.
//
// ¿Por qué? esbuild escribe su archivo temporal en %TEMP% y, en algunos equipos
// Windows (antivirus, monitor de archivos o entorno restringido), el borrado de
// ese temporal falla con "Acceso denegado". El build aborta DESPUÉS de que Vite
// ya vació dist/, así que queda un dist/ sin index.html.
//
// Solución: apuntar TEMP/TMP a .tmp-build dentro del proyecto, que sí permite
// crear y borrar. Los scripts `build:allseason` y `build:flagracol` llaman a
// `npm run build`, por lo que heredan el arreglo sin tocar sus variables.
// ─────────────────────────────────────────────────────────────────────────────
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const temporal = join(raiz, ".tmp-build");

// 1. Temporal dentro del proyecto (esbuild lo crea y lo borra aquí sin problema)
mkdirSync(temporal, { recursive: true });

const env = {
  ...process.env,
  TEMP: temporal,
  TMP: temporal,
  // Permite ejecutar vitest/vite aunque este archivo se invoque con `node` a mano
  PATH: `${join(raiz, "node_modules", ".bin")}${delimiter}${process.env.PATH ?? ""}`,
};

// stdio "inherit": sin tuberías (evita EPERM en entornos restringidos)
const ejecutar = (comando) =>
  spawnSync(comando, { cwd: raiz, env, stdio: "inherit", shell: true });

console.log(`[build] Temporal local: ${temporal}`);

// 2. Mismos pasos que el script original: `vitest run && vite build`
let resultado = ejecutar("vitest run");

if (resultado.status === 0) {
  resultado = ejecutar("vite build");
} else {
  console.error("[build] Los tests fallaron: no se compila (npm test debe pasar antes del build).");
}

// 3. Limpieza: si algún temporal quedó abierto, el build ya terminó igual
try {
  rmSync(temporal, { recursive: true, force: true });
} catch {
  console.warn(`[build] No se pudo borrar ${temporal}; puedes eliminarla a mano.`);
}

process.exit(resultado.status ?? 1);
