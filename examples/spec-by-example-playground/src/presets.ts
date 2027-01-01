import draftSpec from './specs/free-shipping-draft.spec.md?raw';
import freeShippingSpec from './specs/free-shipping.spec.md?raw';
import refundsSpec from './specs/refunds.spec.md?raw';
import shippingRatesSpec from './specs/shipping-rates.spec.md?raw';

export type PresetId = 'free-shipping' | 'free-shipping-draft' | 'refunds' | 'shipping-rates' | 'empty';

export type Preset = {
  id: PresetId;
  label: string;
  specText: string;
};

export function createPresets(): Preset[] {
  return [
    { id: 'free-shipping', label: 'Free shipping', specText: freeShippingSpec },
    { id: 'free-shipping-draft', label: 'Free shipping, with mistakes', specText: draftSpec },
    { id: 'refunds', label: 'Refunds', specText: refundsSpec },
    { id: 'shipping-rates', label: 'Shipping rates', specText: shippingRatesSpec },
    { id: 'empty', label: 'Blank', specText: '' },
  ];
}
