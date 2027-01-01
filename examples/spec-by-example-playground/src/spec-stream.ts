import type { Scenario, SpecAst, Step } from '@computerwwwizards/spec-by-example-parser';

/**
 * `parseSpec` from `createSpecParser`, or a wrapper that first reads the text
 * somewhere else (a worker) and so can only answer with a promise.
 */
export type ParseSpecText = (specText: string) => SpecAst | PromiseLike<SpecAst>;

export type SplitWhen = (before: SpecAst, now: SpecAst) => boolean;

export type StreamOptions = {
  splitWhen?: SplitWhen;
};

export type ParseStream = (specStream: ReadableStream<string>) => AsyncGenerator<SpecAst>;

type Unrecognized = SpecAst['unrecognized'];

/**
 * Reads the spec while it arrives. Each chunk brings only the new scenarios
 * (or the new steps of one that grew) plus every concept read so far. A chunk
 * whose lines hold something unrecognized waits and comes out last, with the
 * whole `unrecognized` list, so a runner never starts half of a broken spec.
 */
export function toStream(
  parseSpec: ParseSpecText,
  { splitWhen = startsAnotherPart }: StreamOptions = {},
): ParseStream {
  return async function* parseStream(specStream) {
    let delivered: SpecAst | undefined;
    let deliveredUpToLine = 0;
    let deliveredCount = 0;
    const held: Scenario[] = [];

    const toChunk = (ast: SpecAst, scenarios: Scenario[], unrecognized: Unrecognized): SpecAst => {
      deliveredCount += 1;

      return { ...ast, scenarios, unrecognized };
    };

    const cut = (ast: SpecAst, now: SpecAst, lastLine: number): SpecAst | undefined => {
      const previousScenarios = delivered?.scenarios ?? [];
      const previousConcepts = delivered?.concepts ?? [];
      const fresh = newScenarios(previousScenarios, ast.scenarios);
      const conceptsChanged = !sameJson(previousConcepts, ast.concepts);
      const hasNews = fresh.length > 0 || conceptsChanged;
      const isInCut = ({ line }: Unrecognized[number]) =>
        line > deliveredUpToLine && line <= lastLine;
      const cutHasProblems = now.unrecognized.some(isInCut);

      deliveredUpToLine = lastLine;
      delivered = ast;
      if (!hasNews) return undefined;
      if (cutHasProblems) {
        held.push(...fresh);

        return undefined;
      }

      return toChunk(ast, fresh, []);
    };

    let before: SpecAst | undefined;
    let lineNumber = 0;

    for await (const textSoFar of readLineByLine(specStream)) {
      const now = await parseSpec(textSoFar);
      lineNumber += 1;
      const chunk = before && splitWhen(before, now) ? cut(before, now, lineNumber - 1) : undefined;
      if (chunk) yield chunk;
      before = now;
    }

    if (!before) return;
    const lastChunk = cut(before, before, Number.POSITIVE_INFINITY);
    if (lastChunk) yield lastChunk;

    const mustReport = held.length > 0 || before.unrecognized.length > 0 || deliveredCount === 0;
    if (mustReport) yield toChunk(before, held, before.unrecognized);
  };
}

function startsAnotherPart(before: SpecAst, now: SpecAst): boolean {
  return countParts(now) > countParts(before);
}

function countParts({ concepts, scenarios }: SpecAst): number {
  return concepts.length + scenarios.length;
}

/**
 * Yields the text up to each complete line, then the whole text. Cutting by
 * line keeps the chunks the same however the network splits the bytes.
 */
async function* readLineByLine(specStream: ReadableStream<string>): AsyncGenerator<string> {
  const reader = specStream.getReader();
  let text = '';

  try {
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      let lineStart = text.length;
      text += read.value;
      for (let end = text.indexOf('\n', lineStart); end !== -1; end = text.indexOf('\n', lineStart)) {
        lineStart = end + 1;
        yield text.slice(0, lineStart);
      }
    }
  } finally {
    reader.releaseLock();
  }

  yield text;
}

function newScenarios(before: readonly Scenario[], now: readonly Scenario[]): Scenario[] {
  return now.flatMap((scenario, index) => {
    const old = before[index];
    if (!old) return [scenario];
    if (sameJson(old, scenario)) return [];
    const steps = newSteps(old.body.steps, scenario.body.steps);

    return [{ ...scenario, body: { ...scenario.body, steps } }];
  });
}

function newSteps(before: readonly Step[], now: readonly Step[]): Step[] {
  return now.flatMap((step, index) => {
    const old = before[index];
    if (!old) return [step];
    if (sameJson(old, step)) return [];
    const onlySubstepsGrew = step.substeps && sameJson(withoutSubsteps(old), withoutSubsteps(step));
    if (!onlySubstepsGrew || !step.substeps) return [step];
    const previousSubsteps = old.substeps?.steps ?? [];
    const substeps = newSteps(previousSubsteps, step.substeps.steps);

    return [{ ...step, substeps: { ...step.substeps, steps: substeps } }];
  });
}

function withoutSubsteps({ substeps: _substeps, ...rest }: Step): Omit<Step, 'substeps'> {
  return rest;
}

function sameJson(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}
