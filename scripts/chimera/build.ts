// Makes elements/vendor/chimera-*.js from a checkout of CHIMERA, the singing head:
//   https://github.com/jamesondh/chimera-vocal-synth (MIT)
//   node scripts/chimera/build.ts ../chimera-vocal-synth
// In the checkout, first: `bun install && bun run wasm` (needs Rust).
// The dictionary keeps the 10,000 most used words; others are read by spelling rules.
import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync, gzipSync} from 'node:zlib';
import {build} from 'vite';

const checkout = resolve(process.argv[2] ?? '../chimera-vocal-synth');
const here = fileURLToPath(new URL('.', import.meta.url));
const vendor = new URL('../../elements/vendor/', import.meta.url);
const commit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: checkout, encoding: 'utf8'}).trim();
const read = (path: string) => readFile(`${checkout}/${path}`);
const packed = (bytes: Uint8Array | string) => gzipSync(bytes, {level: 9}).toString('base64');

async function bundle(entry: string, alias: Record<string, string> = {}): Promise<string> {
  const result: any = await build({
    configFile: false,
    logLevel: 'warn',
    resolve: {
      alias: [
        ...Object.entries(alias).map(([from, to]) => ({find: new RegExp(from), replacement: to})),
        // The page hands the engine over; CHIMERA's own way to fetch it would put it in here again
        {find: /^\.\/chimera\.wasm\?url$/, replacement: here + 'none.ts'},
        {find: /^chimera\//, replacement: `${checkout}/`},
        {find: /^three$/, replacement: `${checkout}/node_modules/three/build/three.module.js`},
        {find: /^three\/addons\//, replacement: `${checkout}/node_modules/three/examples/jsm/`},
      ],
    },
    build: {
      write: false,
      target: 'es2022',
      lib: {entry: here + entry, formats: ['iife'], name: 'chimera'},
    },
  });
  const code: string = [result].flat()[0].output[0].code;
  return code.trim().replace(/<\/script/gi, '<\\/script');
}

const license = (await read('LICENSE')).toString().trim().replace(/^/gm, '// ').replace(/ +$/gm, '');
const header = (about: string) =>
  `// ${about}\n// From https://github.com/jamesondh/chimera-vocal-synth at ${commit},\n// made by scripts/chimera/build.ts. Its license:\n//\n${license}\n`;

const list =
  'https://raw.githubusercontent.com/first20hours/google-10000-english/master/google-10000-english.txt';
const common = new Set((await (await fetch(list)).text()).split('\n').map((word) => word.trim()));
const words = gunzipSync(await read('public/data/cmudict.txt.gz'))
  .toString()
  .split('\n')
  .filter((line) => common.has(line.split('\t')[0].toLowerCase()));
if (words.length < 5000) throw new Error(`Only ${words.length} words: did the dictionary's format change?`);
const words_license = (await read('public/data/CMUDICT-LICENSE.txt')).toString().trim();

await writeFile(
  new URL('chimera-voice.js', vendor),
  `${header("CHIMERA's voice: its engine, and the worker that sings with it (scripts/chimera/voice.ts).")}//
// The dictionary is from CMUdict:
//
${words_license.replace(/^/gm, '// ').replace(/ +$/gm, '')}

// WebAssembly, gzip, base64
export const engine =
  '${packed(await read('src/wasm/chimera.wasm'))}';

// "word<tab>PHONES" lines, gzip, base64
export const dictionary =
  '${packed(words.join('\n'))}';

export const worker = ${JSON.stringify(await bundle('voice.ts')).replace(/<\/script/gi, '<\\/script')};
`
);

const head = await bundle('head.ts', {'^(\.\.?/)+(wasm/)?chimera\.ts$': here + 'engine.ts'});
if (/initChimera/.test(head)) throw new Error("The head took CHIMERA's own chimera.ts");
await writeFile(
  new URL('chimera-head.js', vendor),
  `${header("CHIMERA's 3D head on its body (scripts/chimera/head.ts), with three.js (MIT, https://threejs.org).")}//
// The body's mesh is CC0, by MakeHuman and MPFB2.

// The body's mesh and bones, gzip, base64
export const bones =
  '${packed(await read('src/rig/body.rig.bin'))}';

// Gives {Singer}. It needs a running engine: the exports of a WebAssembly instance.
export function loadHead(chimeraEngine) {
${head}
return chimera;
}
`
);
console.log(`${words.length} words`);
