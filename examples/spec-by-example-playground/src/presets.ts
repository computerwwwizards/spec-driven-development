import complexSpec from './specs/complex.spec.md?raw';
import simpleSpec from './specs/simple.spec.md?raw';

export type PresetId = 'simple' | 'complex' | 'empty';

export type Preset = {
  id: PresetId;
  label: string;
  specText: string;
};

export function createPresets(): Preset[] {
  return [
    { id: 'simple', label: 'Simple', specText: simpleSpec },
    { id: 'complex', label: 'Complex', specText: complexSpec },
    { id: 'empty', label: 'Empty', specText: '' },
  ];
}
