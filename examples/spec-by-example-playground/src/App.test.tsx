// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { App } from './App.tsx';

type Page = {
  chooseExample: (label: string) => void;
  type: (text: string) => void;
  specText: () => string;
  exampleShown: () => string;
  exampleLabels: () => string[];
  selectLabels: () => string[];
  astText: () => string;
  waitFor: (isReady: () => boolean) => Promise<void>;
};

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

  const exampleSelect = () => {
    const found = container.querySelector<HTMLSelectElement>('select[aria-label="Example"]');
    if (!found) throw new Error('No Example select');

    return found;
  };
  const editor = () => {
    const found = container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Spec text"]');
    if (!found) throw new Error('No editor');

    return found;
  };
  const astPane = () => {
    const found = container.querySelector('section[aria-label="AST"] .pane-body');
    if (!found) throw new Error('No AST pane');

    return found;
  };

  return {
    chooseExample: (label) => {
      const target = exampleSelect();
      const option = Array.from(target.options).find((each) => each.textContent === label);
      if (!option) throw new Error(`No ${label} example`);
      const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      const change = new Event('change', { bubbles: true });
      act(() => {
        setValue?.call(target, option.value);
        target.dispatchEvent(change);
      });
    },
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
    exampleShown: () => exampleSelect().selectedOptions[0]?.textContent ?? '',
    exampleLabels: () => Array.from(exampleSelect().options).map((each) => each.textContent ?? ''),
    selectLabels: () => Array.from(container.querySelectorAll('select')).map((each) => each.getAttribute('aria-label') ?? ''),
    astText: () => astPane().textContent ?? '',
    waitFor: async (isReady) => {
      for (let attempt = 0; attempt < Waiting.maxSteps; attempt += 1) {
        if (isReady()) return;
        await act(waitABit);
      }
      throw new Error('The page never got there');
    },
  };
}

const enum Waiting {
  stepMilliseconds = 20,
  maxSteps = 150,
}

function waitABit() {
  return new Promise<void>((resolve) => setTimeout(resolve, Waiting.stepMilliseconds));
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

describe('a link from when the page offered formats', () => {
  it.each(['yaml', 'asciidoc', 'json', 'gherkin', 'anything'])('opens the example in Markdown when it asks for %s', (format) => {
    const page = openPage(`?format=${format}&preset=complex`);

    expect(page.selectLabels()).toEqual(['Example']);
    expect(page.exampleShown()).toBe('Complex');
    expect(page.specText()).toMatch(/^# /);
    expect(page.astText()).toContain('scenarios');
  });
});

it('the AST follows what is typed', async () => {
  const page = openPage('?preset=empty');
  page.type('# Returns\n\nA customer may return an order within 30 days.\n');

  await page.waitFor(() => page.astText().includes('Returns'));
  expect(page.astText()).toContain('A customer may return an order within 30 days.');
});
