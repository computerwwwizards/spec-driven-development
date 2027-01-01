import type { Preset } from '../presets.ts';
import draftGherkin from './free-shipping-draft.feature?raw';
import draftAsciidoc from './free-shipping-draft.spec.adoc?raw';
import draftJson from './free-shipping-draft.spec.json?raw';
import draftMarkdown from './free-shipping-draft.spec.md?raw';
import draftYaml from './free-shipping-draft.spec.yaml?raw';
import draftGauge from './free-shipping-draft.spec?raw';
import shippingRatesGherkin from './shipping-rates.feature?raw';
import shippingRatesAsciidoc from './shipping-rates.spec.adoc?raw';
import shippingRatesJson from './shipping-rates.spec.json?raw';
import shippingRatesMarkdown from './shipping-rates.spec.md?raw';
import shippingRatesYaml from './shipping-rates.spec.yaml?raw';
import shippingRatesGauge from './shipping-rates.spec?raw';

/** Specs only the tests read: one with mistakes, and one long enough to feel slow readers. */
export function createFixtures(): Preset[] {
  return [
    {
      id: 'free-shipping-draft',
      label: 'Free shipping, with mistakes',
      specTexts: { markdown: draftMarkdown, yaml: draftYaml, asciidoc: draftAsciidoc, gherkin: draftGherkin, json: draftJson, gauge: draftGauge },
    },
    {
      id: 'shipping-rates',
      label: 'Shipping rates',
      specTexts: { markdown: shippingRatesMarkdown, yaml: shippingRatesYaml, asciidoc: shippingRatesAsciidoc, gherkin: shippingRatesGherkin, json: shippingRatesJson, gauge: shippingRatesGauge },
    },
  ];
}
