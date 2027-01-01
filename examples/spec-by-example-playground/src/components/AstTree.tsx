import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

/** Which branches the reader opened or closed, by path. The page keeps it, so it outlives the tree while a reader loads. */
export type FlippedBranches = Record<string, boolean>;

type AstTreeProps = {
  ast: SpecAst;
  flipped: FlippedBranches;
  onFlippedChange: (flipped: FlippedBranches) => void;
};

type Row =
  | { kind: 'branch'; path: string; name: string; depth: number; open: boolean; note: string }
  | { kind: 'leaf'; path: string; name: string; depth: number; value: ReactNode };

/**
 * Small objects such as a text segment or a table row print on one line, so
 * the tree shows the shape of the spec instead of every brace. After three
 * scenarios the rest start closed, so a long spec opens on its outline.
 */
export function AstTree({ ast, flipped, onFlippedChange }: AstTreeProps) {
  const rows = toRows(ast, flipped);
  const flip = (path: string) => onFlippedChange({ ...flipped, [path]: !flipped[path] });

  return (
    <div className="font-mono text-[14px] leading-6">
      {rows.map((row) => (
        <div key={row.path} className="flex items-start" style={{ paddingLeft: row.depth * 18 }}>
          {row.kind === 'branch' ? (
            <button
              type="button"
              aria-expanded={row.open}
              onClick={() => flip(row.path)}
              className="flex min-h-6 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 pr-1.5 text-left font-[inherit] text-ink"
            >
              {row.open ? <ChevronDown aria-hidden className="size-3 shrink-0 text-soft" /> : <ChevronRight aria-hidden className="size-3 shrink-0 text-soft" />}
              <span>
                {row.name} <span className="text-soft">{row.note}</span>
              </span>
            </button>
          ) : (
            <span className="pl-5 wrap-anywhere">
              {row.name}
              <span className="text-soft">: </span>
              {row.value}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function toRows(ast: SpecAst, flipped: FlippedBranches): Row[] {
  const rows: Row[] = [];
  const startsClosed = (path: string) => /^scenarios\.[3-9]$|^scenarios\.\d{2,}$/.test(path);

  const add = (name: string, value: unknown, depth: number, path: string) => {
    if (typeof value !== 'object' || value === null) {
      rows.push({ kind: 'leaf', path, name, depth, value: <Literal value={value} /> });
      return;
    }
    const entries = Object.entries(value);
    const isList = Array.isArray(value);
    if (entries.length === 0) {
      rows.push({ kind: 'leaf', path, name, depth, value: <span className="text-soft">{isList ? '[]' : '{}'}</span> });
      return;
    }
    if (isFlat(value)) {
      rows.push({ kind: 'leaf', path, name, depth, value: <Inline value={value} /> });
      return;
    }
    const open = startsClosed(path) === Boolean(flipped[path]);
    const itemNoun = entries.length === 1 ? 'item' : 'items';
    const closedName = 'name' in value && typeof value.name === 'string' ? value.name : '';
    const note = isList ? `${entries.length} ${itemNoun}` : open ? '' : closedName;
    rows.push({ kind: 'branch', path, name, depth, open, note });
    if (open) for (const [key, each] of entries) add(key, each, depth + 1, `${path}.${key}`);
  };

  for (const [key, value] of Object.entries(ast)) add(key, value, 0, key);

  return rows;
}

function isFlat(value: object): boolean {
  const values = Object.values(value);

  return values.every((each) => typeof each !== 'object' || each === null);
}

function Literal({ value }: { value: unknown }) {
  return <span className="whitespace-pre-wrap text-lit">{JSON.stringify(value)}</span>;
}

/** A segment's variable or parameter name is tinted as it is in the editor. */
function Inline({ value }: { value: object }) {
  const isList = Array.isArray(value);
  const isName = 'kind' in value && (value.kind === 'var' || value.kind === 'param');
  const entries = Object.entries(value);

  return (
    <>
      <span className="text-soft">{isList ? '[' : '{ '}</span>
      {entries.map(([key, each], index) => {
        const separator = index === 0 ? '' : ', ';
        const label = isList ? '' : `${key}: `;
        const tint = isName && key === 'name' ? 'text-var' : 'text-lit';

        return (
          <span key={key}>
            <span className="text-soft">{`${separator}${label}`}</span>
            <span className={`whitespace-pre-wrap ${tint}`}>{JSON.stringify(each)}</span>
          </span>
        );
      })}
      <span className="text-soft">{isList ? ']' : ' }'}</span>
    </>
  );
}
