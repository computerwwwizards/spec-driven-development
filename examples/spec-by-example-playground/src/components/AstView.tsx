import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { Check, ChevronRight, Copy } from 'lucide-react';
import { useState } from 'react';
import { IconButton, SegmentedControl } from './ui.tsx';

type AstFormat = 'tree' | 'json';

export function AstView({ ast }: { ast: SpecAst }) {
  const [format, setFormat] = useState<AstFormat>('tree');
  const [copied, setCopied] = useState(false);
  const astJson = JSON.stringify(ast, null, 2);

  const copyJson = async () => {
    await navigator.clipboard.writeText(astJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <SegmentedControl<AstFormat>
          label="AST format"
          size="sm"
          value={format}
          onChange={setFormat}
          options={[
            { value: 'tree', label: 'Tree' },
            { value: 'json', label: 'JSON' },
          ]}
        />
        <IconButton aria-label="Copy AST as JSON" title="Copy JSON" onClick={copyJson} className="size-7">
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-3 py-3 font-mono text-[12.5px] leading-6">
        {format === 'tree' ? <JsonNode value={ast} /> : <HighlightedJson json={astJson} />}
      </div>
    </div>
  );
}

type JsonNodeProps = {
  name?: string;
  value: unknown;
  isLast?: boolean;
};

function JsonNode({ name, value, isLast = true }: JsonNodeProps) {
  const [open, setOpen] = useState(true);
  const comma = isLast ? '' : ',';
  const key = name !== undefined && (
    <>
      <span className="text-syntax-key">{name}</span>
      <span className="text-muted-foreground">: </span>
    </>
  );

  if (value === null || typeof value !== 'object') {
    return (
      <div className="pl-5 whitespace-pre">
        {key}
        <Primitive value={value} />
        <span className="text-muted-foreground">{comma}</span>
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries = Object.entries(value);
  const [opening, closing] = isArray ? ['[', ']'] : ['{', '}'];
  const isEmpty = entries.length === 0;
  const itemNoun = entries.length === 1 ? 'item' : 'items';
  const summary = isArray ? `${entries.length} ${itemNoun}` : `${entries.length} keys`;

  const inline = inlineForm(value, entries);

  if (isEmpty || inline) {
    return (
      <div className="pl-5 whitespace-pre">
        {key}
        {inline ?? (
          <span className="text-muted-foreground">
            {opening}
            {closing}
          </span>
        )}
        <span className="text-muted-foreground">{comma}</span>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="group flex w-full items-center rounded text-left whitespace-pre hover:bg-accent"
      >
        <ChevronRight
          className={`mr-1 size-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`}
        />
        {key}
        <span className="text-muted-foreground">{opening}</span>
        {!open && (
          <>
            <span className="mx-1 rounded border px-1 text-[11px] text-muted-foreground">{summary}</span>
            <span className="text-muted-foreground">
              {closing}
              {comma}
            </span>
          </>
        )}
      </button>
      {open && (
        <>
          <div className="ml-[7px] border-l pl-2.5">
            {entries.map(([entryName, entryValue], index) => (
              <JsonNode
                key={entryName}
                name={isArray ? undefined : entryName}
                value={entryValue}
                isLast={index === entries.length - 1}
              />
            ))}
          </div>
          <div className="pl-5 text-muted-foreground">
            {closing}
            {comma}
          </div>
        </>
      )}
    </div>
  );
}

function Primitive({ value }: { value: unknown }) {
  if (typeof value === 'string') return <span className="text-syntax-string">'{value}'</span>;
  if (typeof value === 'number') return <span className="text-syntax-number">{value}</span>;

  return <span className="text-syntax-literal">{String(value)}</span>;
}

function HighlightedJson({ json }: { json: string }) {
  const token = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?)|(true|false|null)/g;
  const jsonLines = json.split('\n');

  return (
    <pre className="whitespace-pre">
      {jsonLines.map((line, lineIndex) => {
        const parts = [];
        let cursor = 0;

        for (const match of line.matchAll(token)) {
          const [whole, quoted, colon, number, keyword] = match;
          const before = line.slice(cursor, match.index);
          parts.push(<span key={`${cursor}-p`} className="text-muted-foreground">{before}</span>);
          const style = tokenStyle({ isKey: Boolean(colon), isString: Boolean(quoted), isNumber: Boolean(number) });
          parts.push(<span key={`${cursor}-t`} className={style}>{quoted ?? number ?? keyword}</span>);
          if (colon) parts.push(<span key={`${cursor}-c`} className="text-muted-foreground">{colon}</span>);
          cursor = match.index + whole.length;
        }
        const rest = line.slice(cursor);
        parts.push(<span key="rest" className="text-muted-foreground">{rest}</span>);

        return <div key={lineIndex}>{parts}</div>;
      })}
    </pre>
  );
}

function tokenStyle({ isKey, isString, isNumber }: { isKey: boolean; isString: boolean; isNumber: boolean }): string {
  if (isKey) return 'text-syntax-key';
  if (isString) return 'text-syntax-string';
  if (isNumber) return 'text-syntax-number';

  return 'text-syntax-literal';
}

const enum Inline {
  MaxCharacters = 72,
}

/**
 * Prints small containers of plain values on one line, the way the RFC prints
 * its AST, so segments and table rows read like `{ kind: 'var', name: 'total' }`.
 */
function inlineForm(value: object, entries: [string, unknown][]) {
  const hasOnlyPrimitives = entries.every(([, entry]) => entry === null || typeof entry !== 'object');
  if (entries.length === 0 || !hasOnlyPrimitives) return undefined;
  const isArray = Array.isArray(value);
  const printed = entries.map(([name, entry]) => {
    const printedValue = typeof entry === 'string' ? `'${entry}'` : String(entry);

    return isArray ? printedValue : `${name}: ${printedValue}`;
  });
  const joined = printed.join(', ');
  const wrapped = isArray ? `[${joined}]` : `{ ${joined} }`;
  if (wrapped.length > Inline.MaxCharacters) return undefined;
  const [opening, closing] = isArray ? ['[', ']'] : ['{ ', ' }'];

  return (
    <>
      <span className="text-muted-foreground">{opening}</span>
      {entries.map(([name, entry], index) => (
        <span key={name}>
          {!isArray && (
            <>
              <span className="text-syntax-key">{name}</span>
              <span className="text-muted-foreground">: </span>
            </>
          )}
          <Primitive value={entry} />
          {index < entries.length - 1 && <span className="text-muted-foreground">, </span>}
        </span>
      ))}
      <span className="text-muted-foreground">{closing}</span>
    </>
  );
}
