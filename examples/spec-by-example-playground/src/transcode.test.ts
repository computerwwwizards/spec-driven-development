import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { describe, expect, it } from 'vitest';
import { createFixtures } from './fixtures/fixtures.ts';
import { createFormats, createParser, type FormatId, type SpecFormat, transcode } from './formats.ts';
import { createPresets, type Preset } from './presets.ts';

type Loaded = { format: SpecFormat; switchTo: (specText: string, target: SpecFormat) => string; parse: (specText: string) => SpecAst };

async function loadFormats(): Promise<Record<FormatId, Loaded>> {
  const formats = createFormats();
  const loaded = await Promise.all(
    formats.map(async (format): Promise<[FormatId, Loaded]> => {
      const read = await format.loadReader();
      const parse = createParser(read);
      const switchTo = (specText: string, target: SpecFormat) => transcode(specText, { read, from: format, to: target });

      return [format.id, { format, switchTo, parse }];
    }),
  );

  return Object.fromEntries(loaded) as Record<FormatId, Loaded>;
}

function directions(formats = createFormats()) {
  return formats.flatMap((from) => formats.filter((to) => to !== from).map((to) => ({ from: from.id, to: to.id, name: `${from.label} to ${to.label}` })));
}

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst) {
  return rest;
}

function findFixture(id: string): Preset {
  const found = createFixtures().find((fixture) => fixture.id === id);
  if (!found) throw new Error(`No fixture ${id}`);

  return found;
}

function examplesAndFixtures(): Preset[] {
  const presets = createPresets();
  const fixtures = createFixtures();

  return [...presets, ...fixtures];
}

const editedMarkdown = `# Free shipping for members

Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.

## Scenarios

### Shipping cost by order total

| total | shipping |
| ----- | -------- |
| 49.99 | 5        |
| 50    | 0        |
| 75    | 0        |

: Loop: orders

1. the order total is {total} dollars
2. the shipping cost is {shipping} dollars
3. the order ships "today"
`;

const everyShapeMarkdown = `# Checkout

A customer pays for the cart. The bank approves each card.

An order placed by a member ships for free.

## Concepts

### the customer has the card {card}

1. the wallet keeps the card {card}
2. the customer is signed in

## Scenarios

### Paying by card

| card | result |
| ---- | ------ |
| visa | paid   |

: Data: cards

1. the customer fills the cart
   * the customer adds a book
   * the customer adds a pen
2. the customer pays with "visa"
   1. the bank approves {card}
3. the order is "paid"
4. the receipt reads: "paid: visa"
5. the note says \\*urgent\\* for the_team

### Two customers check out at once

* "Ana" checks out
* "Luis" checks out

### The total comes first

| total |
| ----- |
| 10    |
| 20    |

: Loop: totals

1. {total} dollars is the order total
`;

const escapedMarkdown = `# Order lookup

## Scenarios

### Finding an order by its id

1. the customer has the order "A1"
2. the customer types \\{id} as it is written
`;

describe('switching the format rewrites the text in the new format', () => {
  it.each(directions())('every example keeps its AST from $name', async ({ from, to }) => {
    const loaded = await loadFormats();
    const source = loaded[from];
    const target = loaded[to];
    const specs = examplesAndFixtures();
    const astsByExample = specs.map(({ id, specTexts }) => {
      const switched = source.switchTo(specTexts[from], target.format);
      const after = target.parse(switched);

      return [id, withoutUnrecognized(after), after.unrecognized.length > 0] as const;
    });
    const expected = specs.map(({ id, specTexts }) => {
      const before = source.parse(specTexts[from]);

      return [id, withoutUnrecognized(before), before.unrecognized.length > 0] as const;
    });

    expect(astsByExample).toEqual(expected);
  });

  it.each(directions())('every example both formats hold comes out as the same example written in the other format, from $name', async ({ from, to }) => {
    const loaded = await loadFormats();
    const readsCleanly = (formatId: FormatId, specText: string) => loaded[formatId].parse(specText).unrecognized.length === 0;
    const clean = examplesAndFixtures().filter(({ specTexts }) => readsCleanly(from, specTexts[from]) && readsCleanly(to, specTexts[to]));
    const switched = clean.map(({ id, specTexts }) => [id, loaded[from].switchTo(specTexts[from], loaded[to].format)]);
    const expected = clean.map(({ id, specTexts }) => [id, specTexts[to]]);

    expect(switched).toEqual(expected);
  });

  it.each(directions())('a spec edited by hand keeps its edits from $name and back', async ({ from, to }) => {
    const loaded = await loadFormats();
    const markdown = loaded.markdown;
    const editedAst = markdown.parse(editedMarkdown);
    const edited = from === 'markdown' ? editedMarkdown : markdown.switchTo(editedMarkdown, loaded[from].format);
    const there = loaded[from].switchTo(edited, loaded[to].format);
    const back = loaded[to].switchTo(there, loaded[from].format);

    expect(editedAst.title).toBe('Free shipping for members');
    expect(editedAst.scenarios[0]?.bindings?.loop?.rows).toContainEqual(['75', '0']);
    expect(editedAst.scenarios[0]?.body.steps).toHaveLength(3);
    expect(loaded[to].parse(there)).toEqual(editedAst);
    expect(back).toBe(edited);
  });

  it.each(directions())('steps at once, nested steps, a Data table, concepts and literals keep their AST from $name and back', async ({ from, to }) => {
    const loaded = await loadFormats();
    const markdown = loaded.markdown;
    const expectedAst = markdown.parse(everyShapeMarkdown);
    const spec = from === 'markdown' ? everyShapeMarkdown : markdown.switchTo(everyShapeMarkdown, loaded[from].format);
    const there = loaded[from].switchTo(spec, loaded[to].format);
    const back = loaded[to].switchTo(there, loaded[from].format);

    expect(expectedAst.unrecognized).toEqual([]);
    expect(loaded[from].parse(spec)).toEqual(expectedAst);
    expect(loaded[to].parse(there)).toEqual(expectedAst);
    expect(back).toBe(spec);
  });

  it('a step with an escaped variable keeps its AST in AsciiDoc', async () => {
    const { markdown, asciidoc } = await loadFormats();
    const switched = markdown.switchTo(escapedMarkdown, asciidoc.format);

    expect(switched).toContain('. the customer types \\{id} as it is written');
    expect(asciidoc.parse(switched)).toEqual(markdown.parse(escapedMarkdown));
  });

  it('a step with an escaped variable stays in YAML as a comment, since YAML cannot escape it, and comes back as a comment', async () => {
    const { markdown, yaml } = await loadFormats();
    const switched = markdown.switchTo(escapedMarkdown, yaml.format);
    const back = yaml.switchTo(switched, markdown.format);

    expect(switched.split('\n')).toEqual([
      'title: Order lookup',
      '',
      'scenarios:',
      '  Finding an order by its id:',
      '    steps:',
      '      - the customer has the order "A1"',
      '      # 2. the customer types \\{id} as it is written',
      '',
    ]);
    expect(yaml.parse(switched).unrecognized).toEqual([{ line: 7, text: '      # 2. the customer types \\{id} as it is written' }]);
    expect(back).toContain('   <!-- 2. the customer types \\{id} as it is written -->');
  });

  it('a step with an escaped variable stays in JSON as the string of a "//" item, which no rule reads, and comes back as a comment', async () => {
    const { markdown, json } = await loadFormats();
    const switched = markdown.switchTo(escapedMarkdown, json.format);
    const back = json.switchTo(switched, markdown.format);

    expect(switched.split('\n')).toEqual([
      '{',
      '  "title": "Order lookup",',
      '  "scenarios": {',
      '    "Finding an order by its id": {',
      '      "steps": [',
      '        "the customer has the order \\"A1\\"",',
      '        { "//": "2. the customer types \\\\{id} as it is written" }',
      '      ]',
      '    }',
      '  }',
      '}',
      '',
    ]);
    expect(json.parse(switched).unrecognized).toEqual([{ line: 7, text: '        { "//": "2. the customer types \\\\{id} as it is written" }' }]);
    expect(back).toContain('   <!-- 2. the customer types \\{id} as it is written -->');
  });

  it('a spec edited by hand comes back the same after Markdown, YAML, AsciiDoc, JSON and Markdown again', async () => {
    const loaded = await loadFormats();
    const route: FormatId[] = ['markdown', 'yaml', 'asciidoc', 'json', 'markdown'];
    const hops = route.slice(1).map((to, index) => ({ from: route[index] ?? 'markdown', to }));
    const back = hops.reduce((specText, { from, to }) => loaded[from].switchTo(specText, loaded[to].format), editedMarkdown);

    expect(back).toBe(editedMarkdown);
  });

  it.each(directions())('a blank text stays blank from $name', async ({ from, to }) => {
    const loaded = await loadFormats();

    expect(loaded[from].switchTo('', loaded[to].format)).toBe('');
  });
});

describe('the example with mistakes keeps every mistake in sight', () => {
  const mistakes = [/lop/i, /the shipping cost is \{shipping\} dollars/, /Shipping cost of an empty order/];

  it.each(directions())('from $name, each mistake is still on a line no rule reads', async ({ from, to }) => {
    const loaded = await loadFormats();
    const draft = findFixture('free-shipping-draft');
    const switched = loaded[from].switchTo(draft.specTexts[from], loaded[to].format);
    const unrecognizedTexts = loaded[to].parse(switched).unrecognized.map(({ text }) => text);
    const found = mistakes.map((mistake) => unrecognizedTexts.some((text) => mistake.test(text)));

    expect(found).toEqual([true, true, true]);
  });

  const expectedByDirection: Record<string, string[]> = {
    'markdown-yaml': [
      'title: Free shipping',
      'description: Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      'scenarios:',
      '  Shipping cost by order total:',
      '    lop:',
      '      name: orders',
      '      columns: [total, shipping]',
      '      rows:',
      '        - [49.99, 5]',
      '        - [50, 0]',
      '    steps:',
      '      - the order total is {total} dollars',
      '    # 2) the shipping cost is {shipping} dollars',
      '',
      '  Shipping cost of an empty order: {}',
      '',
    ],
    'markdown-asciidoc': [
      '= Free shipping',
      '',
      'Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      '== Scenarios',
      '',
      '=== Shipping cost by order total',
      '',
      '.Lop: orders',
      '|===',
      '| total | shipping',
      '',
      '| 49.99 | 5',
      '| 50 | 0',
      '|===',
      '',
      '. the order total is {total} dollars',
      '',
      '// 2) the shipping cost is {shipping} dollars',
      '',
      '=== Shipping cost of an empty order',
      '',
    ],
    'yaml-markdown': [
      '# Free shipping',
      '',
      'Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      '## Scenarios',
      '',
      '### Shipping cost by order total',
      '',
      '| total | shipping |',
      '| ----- | -------- |',
      '| 49.99 | 5        |',
      '| 50    | 0        |',
      '',
      ': Lop: orders',
      '',
      '1. the order total is {total} dollars',
      '',
      '   <!-- * the shipping cost is {shipping} dollars -->',
      '',
      '<!-- Shipping cost of an empty order: -->',
      '',
    ],
    'yaml-asciidoc': [
      '= Free shipping',
      '',
      'Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      '== Scenarios',
      '',
      '=== Shipping cost by order total',
      '',
      '.Lop: orders',
      '|===',
      '| total | shipping',
      '',
      '| 49.99 | 5',
      '| 50 | 0',
      '|===',
      '',
      '. the order total is {total} dollars',
      '// * the shipping cost is {shipping} dollars',
      '',
      '// Shipping cost of an empty order:',
      '',
    ],
    'asciidoc-markdown': [
      '# Free shipping',
      '',
      'Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      '## Scenarios',
      '',
      '### Shipping cost by order total',
      '',
      '| total | shipping |',
      '| ----- | -------- |',
      '| 49.99 | 5        |',
      '| 50    | 0        |',
      '',
      ': Lop: orders',
      '',
      '1. the order total is {total} dollars',
      '',
      '   <!-- - the shipping cost is {shipping} dollars -->',
      '',
      '### Shipping cost of an empty order',
      '',
    ],
    'asciidoc-yaml': [
      'title: Free shipping',
      'description: Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      'scenarios:',
      '  Shipping cost by order total:',
      '    lop:',
      '      name: orders',
      '      columns: [total, shipping]',
      '      rows:',
      '        - [49.99, 5]',
      '        - [50, 0]',
      '    steps:',
      '      - the order total is {total} dollars',
      '        # - the shipping cost is {shipping} dollars',
      '',
      '  Shipping cost of an empty order: {}',
      '',
    ],
    'markdown-json': [
      '{',
      '  "title": "Free shipping",',
      '  "description": "Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.",',
      '  "scenarios": {',
      '    "Shipping cost by order total": {',
      '      "lop": {',
      '        "name": "orders",',
      '        "columns": ["total", "shipping"],',
      '        "rows": [',
      '          [49.99, 5],',
      '          [50, 0]',
      '        ]',
      '      },',
      '      "steps": [',
      '        "the order total is {total} dollars"',
      '      ],',
      '      "//": "2) the shipping cost is {shipping} dollars"',
      '    },',
      '    "Shipping cost of an empty order": {}',
      '  }',
      '}',
      '',
    ],
    'yaml-json': [
      '{',
      '  "title": "Free shipping",',
      '  "description": "Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.",',
      '  "scenarios": {',
      '    "Shipping cost by order total": {',
      '      "lop": {',
      '        "name": "orders",',
      '        "columns": ["total", "shipping"],',
      '        "rows": [',
      '          [49.99, 5],',
      '          [50, 0]',
      '        ]',
      '      },',
      '      "steps": [',
      '        "the order total is {total} dollars",',
      '        { "//": "* the shipping cost is {shipping} dollars" }',
      '      ]',
      '    },',
      '    "//": "Shipping cost of an empty order:"',
      '  }',
      '}',
      '',
    ],
    'asciidoc-json': [
      '{',
      '  "title": "Free shipping",',
      '  "description": "Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.",',
      '  "scenarios": {',
      '    "Shipping cost by order total": {',
      '      "lop": {',
      '        "name": "orders",',
      '        "columns": ["total", "shipping"],',
      '        "rows": [',
      '          [49.99, 5],',
      '          [50, 0]',
      '        ]',
      '      },',
      '      "steps": [',
      '        "the order total is {total} dollars",',
      '        { "//": "- the shipping cost is {shipping} dollars" }',
      '      ]',
      '    },',
      '    "Shipping cost of an empty order": {}',
      '  }',
      '}',
      '',
    ],
    'json-markdown': [
      '# Free shipping',
      '',
      'Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      '## Scenarios',
      '',
      '### Shipping cost by order total',
      '',
      '| total | shipping |',
      '| ----- | -------- |',
      '| 49.99 | 5        |',
      '| 50    | 0        |',
      '',
      ': Lop: orders',
      '',
      '1. the order total is {total} dollars',
      '',
      '   <!-- \'the shipping cost is {shipping} dollars\' -->',
      '',
      '### Shipping cost of an empty order',
      '',
    ],
    'json-yaml': [
      'title: Free shipping',
      'description: Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      'scenarios:',
      '  Shipping cost by order total:',
      '    lop:',
      '      name: orders',
      '      columns: [total, shipping]',
      '      rows:',
      '        - [49.99, 5]',
      '        - [50, 0]',
      '    steps:',
      '      - the order total is {total} dollars',
      '        # \'the shipping cost is {shipping} dollars\'',
      '',
      '  Shipping cost of an empty order: {}',
      '',
    ],
    'json-asciidoc': [
      '= Free shipping',
      '',
      'Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
      '',
      '== Scenarios',
      '',
      '=== Shipping cost by order total',
      '',
      '.Lop: orders',
      '|===',
      '| total | shipping',
      '',
      '| 49.99 | 5',
      '| 50 | 0',
      '|===',
      '',
      '. the order total is {total} dollars',
      '// \'the shipping cost is {shipping} dollars\'',
      '',
      '=== Shipping cost of an empty order',
      '',
    ],
  };

  it.each(directions())('comes out line by line as expected from $name', async ({ from, to }) => {
    const loaded = await loadFormats();
    const draft = findFixture('free-shipping-draft');
    const switched = loaded[from].switchTo(draft.specTexts[from], loaded[to].format);

    expect(switched.split('\n')).toEqual(expectedByDirection[`${from}-${to}`]);
  });
});

describe('a Markdown paragraph that AsciiDoc would read as something else', () => {
  function withDescription(description: string) {
    return `# Free shipping\n\n${description}\n\n## Scenarios\n\n### Shipping cost\n\n1. the order ships "today"\n`;
  }

  it.each(['--', '===='])('%s stays a comment in AsciiDoc, so the scenarios after it keep their AST', async (description) => {
    const { markdown, asciidoc } = await loadFormats();
    const spec = withDescription(description);
    const switched = markdown.switchTo(spec, asciidoc.format);
    const switchedAst = asciidoc.parse(switched);

    expect(switched).toContain(`// ${description}`);
    expect(switchedAst.scenarios).toEqual(markdown.parse(spec).scenarios);
    expect(switchedAst.unrecognized).toEqual([{ line: 3, text: `// ${description}` }]);
  });

  it.each(['-- more', '--- more'])('%s is a paragraph in AsciiDoc too, so it stays the description', async (description) => {
    const { markdown, asciidoc } = await loadFormats();
    const spec = withDescription(description);
    const switched = markdown.switchTo(spec, asciidoc.format);

    expect(asciidoc.parse(switched)).toEqual(markdown.parse(spec));
  });
});

describe('a title or a name that ends in " #"', () => {
  const yamlSpec = `title: 'Order #'\n\nscenarios:\n  'Lookup by #':\n    steps:\n      - the customer types "A1"\n`;

  it.each(['markdown', 'asciidoc'] as const)('keeps its "#" in %s', async (to) => {
    const loaded = await loadFormats();
    const switched = loaded.yaml.switchTo(yamlSpec, loaded[to].format);
    const switchedAst = loaded[to].parse(switched);

    expect(switchedAst.title).toBe('Order #');
    expect(switchedAst).toEqual(loaded.yaml.parse(yamlSpec));
  });
});
