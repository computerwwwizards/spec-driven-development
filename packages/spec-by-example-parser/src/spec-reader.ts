/**
 * A piece of visible text. An `escaped` piece was written so that it reads
 * literally, so it never starts a variable or a literal.
 */
export type SpecWord = { kind: 'text' | 'escaped'; text: string };

export type SpecLines = readonly number[];

export type SpecListOrder = 'ordered' | 'unordered';

export interface SpecListItem {
  words: SpecWord[];
  children: SpecNode[];
}

/**
 * A node's `lines` leave out its children's lines, so a child that no rule
 * recognizes is reported even when its parent is recognized.
 */
export type SpecNode =
  | { kind: 'title'; words: SpecWord[]; lines: SpecLines }
  | { kind: 'section'; words: SpecWord[]; lines: SpecLines; children: SpecNode[] }
  | { kind: 'paragraph'; words: SpecWord[]; lines: SpecLines }
  | { kind: 'list'; order: SpecListOrder; items: SpecListItem[]; lines: SpecLines }
  | { kind: 'table'; caption: string; header: string[]; rows: string[][]; lines: SpecLines }
  | { kind: 'other'; lines: SpecLines };

/** Only the reader knows how a format writes each part, so the same rules serve every format. */
export type SpecReader = (specText: string) => SpecNode[];
