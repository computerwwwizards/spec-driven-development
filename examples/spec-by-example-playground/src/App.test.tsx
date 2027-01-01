// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { App } from './App.tsx';

type Page = {
  chooseFormat: (label: string) => void;
  chooseExample: (label: string) => void;
  type: (text: string) => void;
  specText: () => string;
  formatShown: () => string;
  exampleShown: () => string;
  waitForText: (isReady: (specText: string) => boolean) => Promise<void>;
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
    waitForText: async (isReady) => {
      for (let attempt = 0; attempt < Waiting.maxSteps; attempt += 1) {
        if (isReady(editor().value)) return;
        await act(waitABit);
      }
      throw new Error(`The editor never got there: ${editor().value}`);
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


function isMarkdown(specText: string) {
  return specText.startsWith('# ');
}

describe('choosing a format while the reader of the text’s format still downloads', () => {
  it('keeps what the user typed in the meantime', async () => {
    const page = openPage('?format=yaml&preset=free-shipping');
    page.chooseFormat('Markdown');
    const edited = page.specText().replace('title: Free shipping', 'title: Free shipping for members');
    page.type(edited);

    await page.waitForText(isMarkdown);

    expect(page.specText()).toContain('# Free shipping for members');
    expect(page.formatShown()).toBe('Markdown');
  });

  it('shows the example chosen in the meantime, with the Example select naming it', async () => {
    const page = openPage('?format=yaml&preset=free-shipping');
    page.chooseFormat('Markdown');
    page.chooseExample('Refunds');

    await page.waitForText(isMarkdown);

    expect(page.specText()).toContain('# Refund method');
    expect(page.exampleShown()).toBe('Refunds');
    expect(page.formatShown()).toBe('Markdown');
  });

  it('ends in the format chosen last', async () => {
    const page = openPage('?format=yaml&preset=free-shipping');
    page.chooseFormat('AsciiDoc');
    page.chooseFormat('Markdown');

    await page.waitForText(isMarkdown);

    expect(page.formatShown()).toBe('Markdown');
    expect(page.specText()).toContain('# Free shipping');
  });
});
