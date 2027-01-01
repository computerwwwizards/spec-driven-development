import type { Preset } from '../presets.ts';
import draftAsciidoc from './free-shipping-draft.spec.adoc?raw';
import draftJson from './free-shipping-draft.spec.json?raw';
import draftMarkdown from './free-shipping-draft.spec.md?raw';
import draftYaml from './free-shipping-draft.spec.yaml?raw';
import shippingRatesAsciidoc from './shipping-rates.spec.adoc?raw';
import shippingRatesJson from './shipping-rates.spec.json?raw';
import shippingRatesMarkdown from './shipping-rates.spec.md?raw';
import shippingRatesYaml from './shipping-rates.spec.yaml?raw';

/** Specs only the tests read: one with mistakes, and one long enough to feel slow readers. */
export function createFixtures(): Preset[] {
  return [
    {
      id: 'free-shipping-draft',
      label: 'Free shipping, with mistakes',
      specTexts: { markdown: draftMarkdown, yaml: draftYaml, asciidoc: draftAsciidoc, json: draftJson },
    },
    {
      id: 'shipping-rates',
      label: 'Shipping rates',
      specTexts: { markdown: shippingRatesMarkdown, yaml: shippingRatesYaml, asciidoc: shippingRatesAsciidoc, json: shippingRatesJson },
    },
  ];
}
