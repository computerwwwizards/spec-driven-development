import draftGherkin from './specs/free-shipping-draft.feature?raw';
import draftAsciidoc from './specs/free-shipping-draft.spec.adoc?raw';
import draftJson from './specs/free-shipping-draft.spec.json?raw';
import draftMarkdown from './specs/free-shipping-draft.spec.md?raw';
import draftYaml from './specs/free-shipping-draft.spec.yaml?raw';
import draftGauge from './specs/free-shipping-draft.spec?raw';
import freeShippingGherkin from './specs/free-shipping.feature?raw';
import freeShippingAsciidoc from './specs/free-shipping.spec.adoc?raw';
import freeShippingJson from './specs/free-shipping.spec.json?raw';
import freeShippingMarkdown from './specs/free-shipping.spec.md?raw';
import freeShippingYaml from './specs/free-shipping.spec.yaml?raw';
import freeShippingGauge from './specs/free-shipping.spec?raw';
import refundsGherkin from './specs/refunds.feature?raw';
import refundsAsciidoc from './specs/refunds.spec.adoc?raw';
import refundsJson from './specs/refunds.spec.json?raw';
import refundsMarkdown from './specs/refunds.spec.md?raw';
import refundsYaml from './specs/refunds.spec.yaml?raw';
import refundsGauge from './specs/refunds.spec?raw';
import shippingRatesGherkin from './specs/shipping-rates.feature?raw';
import shippingRatesAsciidoc from './specs/shipping-rates.spec.adoc?raw';
import shippingRatesJson from './specs/shipping-rates.spec.json?raw';
import shippingRatesMarkdown from './specs/shipping-rates.spec.md?raw';
import shippingRatesYaml from './specs/shipping-rates.spec.yaml?raw';
import shippingRatesGauge from './specs/shipping-rates.spec?raw';
import type { FormatId } from './formats.ts';

export type PresetId = 'free-shipping' | 'free-shipping-draft' | 'refunds' | 'shipping-rates' | 'empty';

export type Preset = {
  id: PresetId;
  label: string;
  specTexts: Record<FormatId, string>;
};

export function createPresets(): Preset[] {
  return [
    {
      id: 'free-shipping',
      label: 'Free shipping',
      specTexts: { markdown: freeShippingMarkdown, yaml: freeShippingYaml, asciidoc: freeShippingAsciidoc, gherkin: freeShippingGherkin, json: freeShippingJson, gauge: freeShippingGauge },
    },
    {
      id: 'free-shipping-draft',
      label: 'Free shipping, with mistakes',
      specTexts: { markdown: draftMarkdown, yaml: draftYaml, asciidoc: draftAsciidoc, gherkin: draftGherkin, json: draftJson, gauge: draftGauge },
    },
    {
      id: 'refunds',
      label: 'Refunds',
      specTexts: { markdown: refundsMarkdown, yaml: refundsYaml, asciidoc: refundsAsciidoc, gherkin: refundsGherkin, json: refundsJson, gauge: refundsGauge },
    },
    {
      id: 'shipping-rates',
      label: 'Shipping rates',
      specTexts: { markdown: shippingRatesMarkdown, yaml: shippingRatesYaml, asciidoc: shippingRatesAsciidoc, gherkin: shippingRatesGherkin, json: shippingRatesJson, gauge: shippingRatesGauge },
    },
    { id: 'empty', label: 'Blank', specTexts: { markdown: '', yaml: '', asciidoc: '', gherkin: '', json: '', gauge: '' } },
  ];
}
