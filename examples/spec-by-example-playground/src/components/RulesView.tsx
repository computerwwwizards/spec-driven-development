type RulesViewProps = {
  ruleSources: string[];
  fileName: string;
};

export function RulesView({ ruleSources, fileName }: RulesViewProps) {
  return (
    <div className="absolute inset-0 overflow-auto px-4 py-4">
      <p className="mb-3 text-[13px] text-muted-foreground">
        The rules that read <span className="font-mono text-foreground">{fileName}</span>. The first rule whose part
        fits wins; a line no rule reads goes to <span className="font-mono text-foreground">unrecognized</span>.
      </p>
      <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-[12.5px] leading-6">
        <span className="text-syntax-var">const</span> specRules = [{'\n'}
        {ruleSources.map((source) => (
          <span key={source}>
            {'  '}
            <RuleSource source={source} />,{'\n'}
          </span>
        ))}
        ];{'\n'}
        <span className="text-syntax-var">const</span> parseSpec = <span className="text-syntax-number">createSpecParser</span>
        {'({ rules: specRules });'}
      </pre>
    </div>
  );
}

function RuleSource({ source }: { source: string }) {
  const call = /^(\.\.\.)?(\w+)(.*)$/.exec(source);
  if (!call) return <>{source}</>;
  const [, spread = '', name, rest] = call;

  return (
    <>
      <span className="text-muted-foreground">{spread}</span>
      <span className="text-syntax-number">{name}</span>
      <StringsHighlighted text={rest ?? ''} />
    </>
  );
}

function StringsHighlighted({ text }: { text: string }) {
  const pieces = text.split(/('[^']*')/);

  return (
    <>
      {pieces.map((piece, index) => {
        const isString = piece.startsWith("'");

        return (
          <span key={index} className={isString ? 'text-syntax-string' : 'text-muted-foreground'}>
            {piece}
          </span>
        );
      })}
    </>
  );
}
