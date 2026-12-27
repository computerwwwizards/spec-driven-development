import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSpec } from './parse-spec.ts';

function readSpecDoc(path: string): string {
  return readFileSync(new URL(`../../../docs/specs/${path}`, import.meta.url), 'utf8');
}

function readScenarios(criteria: string) {
  return criteria.split(/^### /m).slice(1).map((section) => ({
    name: section.split('\n', 1)[0],
    cases: [...section.matchAll(/^\| *(\S+\.spec\.md) *\| *(\S+\.ast\.json) *\|$/gm)]
      .map(([, file, ast]) => ({ file, ast })),
  }));
}

describe.each(readScenarios(readSpecDoc('parse-spec.spec.md')))('$name', ({ cases }) => {
  it.each(cases)('$file becomes $ast', ({ file, ast }) => {
    const source = readSpecDoc(`fixtures/${file}`);

    expect(parseSpec(source)).toEqual(JSON.parse(readSpecDoc(`fixtures/${ast}`)));
  });
});
