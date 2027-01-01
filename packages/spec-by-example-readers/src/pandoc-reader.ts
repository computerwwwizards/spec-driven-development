import type { SpecReader } from '@computerwwwizards/spec-by-example-parser';
import { ConsoleStdout, File, OpenFile, PreopenDirectory, WASI } from '@bjorn3/browser_wasi_shim';
import { readPandocJson } from './read-pandoc-json.ts';

export type PandocReaderOptions = {
  /** `pandoc.wasm` from the package pandoc-wasm, already compiled. */
  pandocWasm: WebAssembly.Module;
};

type PandocExports = {
  memory: WebAssembly.Memory;
  malloc: (size: number) => number;
  convert: (optionsPointer: number, optionsLength: number) => void;
  hs_init_with_rtsopts: (argcPointer: number, argvPointer: number) => void;
  __wasm_call_ctors: () => void;
};

const enum PandocRun {
  /** The source positions are what lets the reader read the written text back. */
  Options = '{"from":"commonmark+pipe_tables+sourcepos","to":"json"}',
}

/**
 * Reads with Pandoc synchronously, so it is a `SpecReader` like any other.
 * It takes the compiled module instead of fetching it, so the same code runs
 * in Node, a browser and a Worker, and each caller decides where the 62 MB
 * file comes from. Pandoc starts on the first read, and that one instance
 * serves every later read, because starting it again costs about 600 ms.
 */
export function createPandocReader({ pandocWasm }: PandocReaderOptions): SpecReader {
  let toJson: ((specText: string) => string) | undefined;

  return (specText) => {
    toJson ??= startPandoc(pandocWasm);
    const pandocJson = toJson(specText);
    const parsedJson: unknown = JSON.parse(pandocJson);

    return readPandocJson(parsedJson, specText);
  };
}

function startPandoc(pandocWasm: WebAssembly.Module): (specText: string) => string {
  const args = ['pandoc.wasm', '+RTS', '-H64m', '-RTS'];
  const fileSystem = new Map<string, File>();
  const ignoreLine = () => undefined;
  const emptyStdin = new File(new Uint8Array(), { readonly: true });
  const fds = [
    new OpenFile(emptyStdin),
    ConsoleStdout.lineBuffered(ignoreLine),
    ConsoleStdout.lineBuffered(ignoreLine),
    new PreopenDirectory('/', fileSystem),
  ];
  const wasi = new WASI(args, [], fds, { debug: false });
  const imports = { wasi_snapshot_preview1: wasi.wasiImport };
  const instance = new WebAssembly.Instance(pandocWasm, imports);
  const { exports } = instance;
  if (!isPandocExports(exports)) throw new Error('the module is not pandoc.wasm from pandoc-wasm');

  const pandocInstance = { exports };
  wasi.initialize(pandocInstance);
  exports.__wasm_call_ctors();
  startRuntime(exports, args);

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });

  return (specText) => {
    const options = encoder.encode(PandocRun.Options);
    // Pandoc frees the options after reading them, so each read writes them again.
    const optionsPointer = exports.malloc(options.length);
    const optionsView = new Uint8Array(exports.memory.buffer, optionsPointer, options.length);
    optionsView.set(options);

    const specBytes = encoder.encode(specText);
    const stdin = new File(specBytes, { readonly: true });
    const stdout = new File(new Uint8Array(), { readonly: false });
    const stderr = new File(new Uint8Array(), { readonly: false });
    const warnings = new File(new Uint8Array(), { readonly: false });
    fileSystem.clear();
    fileSystem.set('stdin', stdin);
    fileSystem.set('stdout', stdout);
    fileSystem.set('stderr', stderr);
    fileSystem.set('warnings', warnings);

    exports.convert(optionsPointer, options.length);

    const pandocJson = decoder.decode(stdout.data);
    if (pandocJson !== '') return pandocJson;
    const errorText = decoder.decode(stderr.data);

    throw new Error(errorText || 'Pandoc wrote nothing');
  };
}

/** The Haskell runtime reads its flags from a C `argv`, so they are written into Pandoc's memory. */
function startRuntime(exports: PandocExports, args: string[]) {
  const encoder = new TextEncoder();
  const pointerBytes = 4;
  const argcPointer = exports.malloc(pointerBytes);
  const argvPointer = exports.malloc(pointerBytes * (args.length + 1));
  const argvHolder = exports.malloc(pointerBytes);
  const memoryView = () => new DataView(exports.memory.buffer);

  memoryView().setUint32(argcPointer, args.length, true);
  args.forEach((arg, index) => {
    const argBytes = encoder.encode(arg);
    const argPointer = exports.malloc(argBytes.length + 1);
    const argView = new Uint8Array(exports.memory.buffer, argPointer, argBytes.length);
    argView.set(argBytes);
    memoryView().setUint8(argPointer + argBytes.length, 0);
    memoryView().setUint32(argvPointer + pointerBytes * index, argPointer, true);
  });
  memoryView().setUint32(argvPointer + pointerBytes * args.length, 0, true);
  memoryView().setUint32(argvHolder, argvPointer, true);

  exports.hs_init_with_rtsopts(argcPointer, argvHolder);
}

/** A function's signature cannot be checked at run time, so only the names and kinds are. */
function isPandocExports(exports: WebAssembly.Exports): exports is WebAssembly.Exports & PandocExports {
  const functionNames = ['malloc', 'convert', 'hs_init_with_rtsopts', '__wasm_call_ctors'];
  const hasFunctions = functionNames.every((name) => typeof exports[name] === 'function');

  return exports.memory instanceof WebAssembly.Memory && hasFunctions;
}
