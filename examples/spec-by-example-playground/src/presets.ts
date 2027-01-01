import draftAsciidoc from './specs/free-shipping-draft.spec.adoc?raw';
import draftMarkdown from './specs/free-shipping-draft.spec.md?raw';
import draftYaml from './specs/free-shipping-draft.spec.yaml?raw';
import freeShippingAsciidoc from './specs/free-shipping.spec.adoc?raw';
import freeShippingMarkdown from './specs/free-shipping.spec.md?raw';
import freeShippingYaml from './specs/free-shipping.spec.yaml?raw';
import refundsAsciidoc from './specs/refunds.spec.adoc?raw';
import refundsMarkdown from './specs/refunds.spec.md?raw';
import refundsYaml from './specs/refunds.spec.yaml?raw';
import shippingRatesAsciidoc from './specs/shipping-rates.spec.adoc?raw';
import shippingRatesMarkdown from './specs/shipping-rates.spec.md?raw';
import shippingRatesYaml from './specs/shipping-rates.spec.yaml?raw';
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
      specTexts: { markdown: freeShippingMarkdown, yaml: freeShippingYaml, asciidoc: freeShippingAsciidoc },
    },
    {
      id: 'free-shipping-draft',
      label: 'Free shipping, with mistakes',
      specTexts: { markdown: draftMarkdown, yaml: draftYaml, asciidoc: draftAsciidoc },
    },
    {
      id: 'refunds',
      label: 'Refunds',
      specTexts: { markdown: refundsMarkdown, yaml: refundsYaml, asciidoc: refundsAsciidoc },
    },
    {
      id: 'shipping-rates',
      label: 'Shipping rates',
      specTexts: { markdown: shippingRatesMarkdown, yaml: shippingRatesYaml, asciidoc: shippingRatesAsciidoc },
    },
    { id: 'empty', label: 'Blank', specTexts: { markdown: '', yaml: '', asciidoc: '' } },
  ];
}
