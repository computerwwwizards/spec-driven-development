// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { App } from './App.tsx';
import { createFixtures } from './fixtures/fixtures.ts';
import { createFormats, loadParser } from './formats.ts';

type Page = {
  chooseFormat: (label: string) => void;
  chooseExample: (label: string) => void;
  type: (text: string) => void;
  specText: () => string;
  formatShown: () => string;
  exampleShown: () => string;
  exampleLabels: () => string[];
  waitForText: (isReady: (specText: string) => boolean) => Promise<void>;
  astPane: () => string;
  redLines: () => number[];
  flipBranch: (name: string) => void;
  isBranchOpen: (name: string) => boolean;
  waitFor: (isReady: () => boolean) => Promise<void>;
  /** Whether the AST pane ever showed a loading line since the page was told to watch for it. */
  watchForLoader: () => () => boolean;
};

/**
 * Each step is one event, fired synchronously, so the next step happens before
 * a reader that is still downloading can arrive, as when a user is quicker
 * than the network.
 */
function openPage(search: string): Page {
  window.history.replaceState(null, '', `/${search}`);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(<App />));
  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
  });

  const select = (label: string) => {
    const found = container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
    if (!found) throw new Error(`No ${label} select`);

    return found;
  };
  const editor = () => {
    const found = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Spec text"]');
    if (!found) throw new Error('No editor');

    return found;
  };
  const selectedLabel = (label: string) => {
    const { selectedOptions } = select(label);
    const [selected] = selectedOptions;

    return selected?.textContent ?? '';
  };
  const choose = (label: string, optionLabel: string) => {
    const target = select(label);
    const option = Array.from(target.options).find((each) => each.textContent === optionLabel);
    if (!option) throw new Error(`No ${optionLabel} in ${label}`);
    const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    const change = new Event('change', { bubbles: true });
    act(() => {
      setValue?.call(target, option.value);
      target.dispatchEvent(change);
    });
  };

  const astPane = () => {
    const found = container.querySelector('section[aria-label="AST"] .pane-body');
    if (!found) throw new Error('No AST pane');

    return found;
  };
  const branch = (name: string) => {
    const buttons = Array.from(astPane().querySelectorAll<HTMLButtonElement>('button[aria-expanded]'));
    const found = buttons.find((each) => each.textContent?.trim().startsWith(name));
    if (!found) throw new Error(`No ${name} branch`);

    return found;
  };
  const waitFor = async (isReady: () => boolean) => {
    for (let attempt = 0; attempt < Waiting.maxSteps; attempt += 1) {
      if (isReady()) return;
      await act(waitABit);
    }
    throw new Error('The page never got there');
  };

  return {
    chooseFormat: (label) => choose('Format', label),
    chooseExample: (label) => choose('Example', label),
    type: (text) => {
      const target = editor();
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      const input = new Event('input', { bubbles: true });
      act(() => {
        setValue?.call(target, text);
        target.dispatchEvent(input);
      });
    },
    specText: () => editor().value,
    formatShown: () => selectedLabel('Format'),
    exampleShown: () => selectedLabel('Example'),
    exampleLabels: () => Array.from(select('Example').options).map((each) => each.textContent ?? ''),
    waitForText: async (isReady) => {
      for (let attempt = 0; attempt < Waiting.maxSteps; attempt += 1) {
        if (isReady(editor().value)) return;
        await act(waitABit);
      }
      throw new Error(`The editor never got there: ${editor().value}`);
    },
    astPane: () => astPane().innerHTML,
    redLines: () => {
      const numbers = Array.from(container.querySelectorAll('section[aria-label="Spec"] span.text-error'));

      return numbers.map((each) => Number(each.textContent));
    },
    flipBranch: (name) => {
      const target = branch(name);
      act(() => target.click());
    },
    isBranchOpen: (name) => branch(name).getAttribute('aria-expanded') === 'true',
    waitFor,
    watchForLoader: () => {
      let sawLoader = false;
      const look = () => {
        sawLoader ||= astPane().textContent?.includes('Loading') ?? false;
      };
      const observer = new MutationObserver(look);
      observer.observe(container, { childList: true, subtree: true, characterData: true });
      onTestFinished(() => observer.disconnect());
      look();

      return () => {
        look();

        return sawLoader;
      };
    },
  };
}

const enum Waiting {
  stepMilliseconds = 20,
  maxSteps = 150,
  readerArrivalSteps = 75,
  testMilliseconds = 30_000,
}

function waitABit() {
  return new Promise<void>((resolve) => setTimeout(resolve, Waiting.stepMilliseconds));
}

/** Long enough for any reader to download, since nothing on the page says when one arrived. */
async function waitForReaders() {
  for (let step = 0; step < Waiting.readerArrivalSteps; step += 1) await act(waitABit);
}

function hasAst(page: Page) {
  return () => page.astPane().includes('aria-expanded');
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});


describe('the examples', () => {
  it('are Simple, Complex and Empty, and the page opens with Simple', () => {
    const page = openPage('');

    expect(page.exampleLabels()).toEqual(['Simple', 'Complex', 'Empty']);
    expect(page.exampleShown()).toBe('Simple');
    expect(page.specText()).toContain('# Free shipping');
  });

  it('a link to an example the page no longer offers opens Simple', () => {
    const page = openPage('?preset=refunds');

    expect(page.exampleShown()).toBe('Simple');
    expect(page.specText()).toContain('# Free shipping');
  });

  it('Empty leaves the editor blank', () => {
    const page = openPage('');
    page.chooseExample('Empty');

    expect(page.specText()).toBe('');
  });
});

function isMarkdown(specText: string) {
  return specText.startsWith('# ');
}

describe('choosing a format while the reader of the text’s format still downloads', () => {
  it('keeps what the user typed in the meantime', async () => {
    const page = openPage('?format=yaml&preset=simple');
    page.chooseFormat('Markdown');
    const edited = page.specText().replace('title: Free shipping', 'title: Free shipping for members');
    page.type(edited);

    await page.waitForText(isMarkdown);

    expect(page.specText()).toContain('# Free shipping for members');
    expect(page.formatShown()).toBe('Markdown');
  });

  it('shows the example chosen in the meantime, with the Example select naming it', async () => {
    const page = openPage('?format=yaml&preset=simple');
    page.chooseFormat('Markdown');
    page.chooseExample('Complex');

    await page.waitForText(isMarkdown);

    expect(page.specText()).toContain('# Last lamps in stock');
    expect(page.exampleShown()).toBe('Complex');
    expect(page.formatShown()).toBe('Markdown');
  });

  it('ends in the format chosen last', async () => {
    const page = openPage('?format=yaml&preset=simple');
    page.chooseFormat('AsciiDoc');
    page.chooseFormat('Markdown');

    await page.waitForText(isMarkdown);

    expect(page.formatShown()).toBe('Markdown');
    expect(page.specText()).toContain('# Free shipping');
  });
});

describe('the AST while the format changes', { timeout: Waiting.testMilliseconds }, () => {
  it('stays exactly as it was, with no loading line, when the format changes and nothing is typed', async () => {
    const page = openPage('?preset=simple');
    await page.waitFor(hasAst(page));
    const sawLoader = page.watchForLoader();
    const before = page.astPane();

    for (const label of ['YAML', 'AsciiDoc', 'Gherkin', 'JSON', 'Gauge', 'Markdown']) {
      page.chooseFormat(label);
      expect(page.astPane()).toBe(before);
      await waitForReaders();
      expect(page.astPane()).toBe(before);
    }
    expect(sawLoader()).toBe(false);
  });

  it('keeps a closed branch closed when the format changes', async () => {
    const page = openPage('?preset=complex');
    await page.waitFor(hasAst(page));
    page.flipBranch('bindings');
    const wasOpen = page.isBranchOpen('bindings');

    page.chooseFormat('AsciiDoc');
    expect(page.isBranchOpen('bindings')).toBe(wasOpen);
    await waitForReaders();

    expect(page.isBranchOpen('bindings')).toBe(wasOpen);
  });

  it('keeps showing the last AST while the new format’s reader downloads, and then shows what was typed', async () => {
    const page = openPage('?preset=simple');
    await page.waitFor(hasAst(page));
    const sawLoader = page.watchForLoader();
    page.chooseFormat('YAML');
    const edited = page.specText().replace('title: Free shipping', 'title: Free shipping for members');
    page.type(edited);

    expect(page.astPane()).toContain('"Free shipping"');
    await page.waitFor(() => page.astPane().includes('"Free shipping for members"'));

    expect(page.specText()).toBe(edited);
    expect(sawLoader()).toBe(false);
  });

  it('never marks in red a line that the spec on screen does not hold unrecognized', async () => {
    const page = openPage('');
    const draft = createFixtures().find(({ id }) => id === 'free-shipping-draft');
    if (!draft) throw new Error('No fixture with mistakes');
    page.type(draft.specTexts.markdown);
    await page.waitFor(hasAst(page));
    const sawLoader = page.watchForLoader();
    const formats = createFormats();
    const yaml = formats.find(({ id }) => id === 'yaml');
    if (!yaml) throw new Error('No YAML format');
    const parseYaml = await loadParser(yaml);

    page.chooseFormat('YAML');
    const { unrecognized } = parseYaml(page.specText());
    const unrecognizedLines = unrecognized.map(({ line }) => line);
    const redLinesStayRight = () => {
      const red = page.redLines();
      for (const line of red) expect(unrecognizedLines).toContain(line);

      return red.length === unrecognizedLines.length;
    };
    await page.waitFor(redLinesStayRight);

    expect(unrecognizedLines.length).toBeGreaterThan(0);
    expect(sawLoader()).toBe(false);
  });

  it.each([
    ['asciidoc', 'AsciiDoc'],
    ['gherkin', 'Gherkin'],
    ['json', 'JSON'],
    ['gauge', 'Gauge'],
  ])('shows one loading line on a first visit in %s, whose reader downloads', async (formatId, label) => {
    const page = openPage(`?format=${formatId}&preset=simple`);

    expect(page.astPane()).toContain(`Loading the ${label} reader`);
    await page.waitFor(hasAst(page));
  });
});
