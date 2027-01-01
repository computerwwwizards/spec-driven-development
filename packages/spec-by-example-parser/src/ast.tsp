
/**
 * Format-agnostic, self-contained BDD Specification AST.
 * This are asssumptions that need validation and implemenations could vary,i s ainitial draft, AI LLMs have to be carefull not locking in if this assumptions will harm the implementation
 *
 * PRE-AST LEXICAL FIREWALL (FRONTEND REQUIREMENT):
 * - Frontends (Markdown, AsciiDoc, etc.) MUST ONLY parse recognized executable
 *   sections (`Concepts` and `Scenarios`).
 * - All prose, lists, variables, and tables outside those sections MUST be
 *   discarded before emitting this AST—even if they use valid syntax. The one
 *   exception is the paragraph right under the title, kept as
 *   `Feature.description`.
 * - Inside executable sections, any table not explicitly marked as `Data` or
 *   `Loop` is human-only documentation and MUST be omitted.
 * - No external I/O, cross-file imports, tags, teardown hooks, host formatting
 *   metadata (styles, hyperlinks), or source-location spans belong in this core
 *   AST; those live in parallel or higher toolchain layers.
 *
 * FRONTEND CANONICALIZATION RULES:
 * - Strip host-format inline styling and hyperlink wrappers (bold, italic,
 *   links, etc.), keeping only their visible text and discarding targets before
 *   segment tokenization.
 * - Collapse internal whitespace runs (spaces, tabs, soft line breaks) inside
 *   `TextSegment.value` to a single ASCII space (" ").
 * - Coalesce adjacent `TextSegment`s into a single `TextSegment`.
 * - Trim leading whitespace on the first `TextSegment` and trailing whitespace
 *   on the last `TextSegment` of `Step.text` and `Concept.signature`; drop any
 *   `TextSegment` that becomes empty.
 * - Trim leading and trailing whitespace on `Feature.title` and `Scenario.name`
 *   (both MUST contain at least one non-whitespace character).
 * - Omit empty `ScopeBindings` objects rather than emitting `{}` / `{ data: {} }`.
 */
namespace BddSpecAst;

/**
 * Valid symbol name for parameters, variables, `Data` table keys, and `Table`
 * columns.
 */
@minLength(1)
@pattern("^[A-Za-z_][A-Za-z0-9_]*$")
scalar Identifier extends string;

/**
 * Execution semantics for all direct children of a `StepBlock`.
 * Owned by the block (not individual steps) so siblings cannot contradict.
 */
enum ExecutionMode {
  /** Direct child steps execute strictly in array order. */
  sequential,

  /** Direct child steps execute concurrently; block finishes when all complete. */
  concurrent,
}

/**
 * Static structured tabular data used for `ScopeBindings.data`.
 * Zero rows are permitted (e.g., representing an empty collection fixture).
 *
 * VALIDATOR INVARIANTS (not expressible in TypeSpec):
 * - `columns` MUST contain unique identifiers (no duplicate column names).
 * - Rectangular invariant: for every `row` in `rows`,
 *   `row.length === columns.length`.
 * - Cell values are literal strings; frontends MUST NOT interpolate variables
 *   inside table cells.
 */
model Table {
  @minItems(1)
  columns: Identifier[];
  rows: string[][];
}

/**
 * Iterative tabular data used for `ScopeBindings.loop`.
 * Structurally requires at least one row to prevent silent false-green skips.
 *
 * VALIDATOR INVARIANTS:
 * - Inherits all `Table` invariants (unique `columns`, rectangular `rows`,
 *   literal cell values).
 */
model LoopTable {
  /** Label of the table, taken from its caption (e.g. `: Loop: orders`). */
  name?: Identifier;

  @minItems(1)
  columns: Identifier[];
  @minItems(1)
  rows: string[][];
}

/**
 * Data and iteration bindings attached uniformly to any scope node
 * (`Feature`, `Concept`, `Scenario`, or `Step`).
 *
 * VALIDATOR INVARIANTS:
 * - Single loop per scope is enforced structurally via `loop?: LoopTable`.
 *   Frontends encountering multiple `Loop` tables on the same node MUST emit
 *   an error rather than computing an implicit Cartesian product.
 * - Valid keys: every key in `data` MUST match `Identifier`.
 * - Disjoint names: keys in `data` MUST NOT collide with `loop.columns`.
 * - No shadowing within a lexical chain: binding any name already visible in
 *   an enclosing lexical scope (including a `Concept`'s own `ParamSegment`
 *   declarations) MUST be rejected as a validation error.
 * - Isolated `Concept` boundary: a `Concept` establishes a fresh lexical root.
 *   Caller-to-callee argument passing is NOT shadowing—a `Concept`'s
 *   `ParamSegment` declarations and internal `bindings` MAY freely reuse names
 *   that exist in `Feature.bindings` or the calling `Scenario`/`Step` scope.
 *
 * EXECUTION SEMANTICS:
 * - Each entry in `data` binds its map key as a static `Table` value visible
 *   across the owning node and its descendants (constant across `loop` rows).
 * - `loop` unrolls its owning node strictly sequentially row-by-row, binding
 *   each column in `loop.columns` as a scalar `string` for that iteration.
 *   - Attaching `loop` to a `Step` that calls a `Concept` unrolls and invokes
 *     that `Concept` once per row with the current row's bound scalar columns.
 *   - Runners MAY parallelize independent unrolled `Scenario` instances
 *     (produced by `Feature.bindings.loop` or `Scenario.bindings.loop`) only
 *     when each instance executes in isolation, just as separate `Scenario`s
 *     may run in parallel; `Step`-level and `Concept`-level loops MUST always
 *     iterate sequentially.
 * - `loop` only accepts an inline `LoopTable` (never a `VarRefSegment`),
 *   keeping every scope's bound column names statically analyzable.
 */
model ScopeBindings {
  /** Static structured tables keyed by unique `Identifier` (0..N). */
  data?: Record<Table>;

  /** Optional non-empty iteration table (0..1). */
  loop?: LoopTable;
}

/** Plain prose fragment inside a `Step.text` or `Concept.signature`. */
model TextSegment {
  kind: "text";
  @minLength(1)
  value: string;
}

/**
 * Formal parameter declaration slot inside a `Concept.signature`.
 * Declares an input name bound positionally when the `Concept` is invoked;
 * does NOT perform a variable lookup.
 */
model ParamSegment {
  kind: "param";
  name: Identifier;
}

/**
 * Variable reference inside a `Step.text`.
 * Resolves to either a scalar `string` (from a `loop` column or scalar argument)
 * or a static `Table` (from a `data` binding or table argument).
 *
 * VALIDATOR INVARIANTS:
 * - Inside `Scenarios`, lookup walks outward:
 *   `Step` -> enclosing `Step`(s) -> `Scenario` -> `Feature`.
 * - Inside `Concepts`, lookup is strictly pure and stops at the `Concept`
 *   boundary (its own `ParamSegment` declarations and local/descendant
 *   `bindings`).
 */
model VarRefSegment {
  kind: "var";
  name: Identifier;
}

/**
 * Inline singular scalar value explicitly marked in a `Step.text`.
 * Empty string `""` is permitted to stay consistent with `Table` cells.
 */
model ScalarLiteralSegment {
  kind: "literal";
  value: string;
}

/** Allowed tokens inside a `Step`'s prose (strictly references and literals). */
@discriminated(#{ envelope: "none", discriminatorPropertyName: "kind" })
union Segment {
  text: TextSegment,
  var: VarRefSegment,
  literal: ScalarLiteralSegment,
}

/**
 * Allowed tokens inside a `Concept`'s formal signature (strictly prose and
 * parameter declarations—structurally excludes variable lookups and literals).
 */
@discriminated(#{ envelope: "none", discriminatorPropertyName: "kind" })
union ConceptSignatureSegment {
  text: TextSegment,
  param: ParamSegment,
}

/** Homogeneous list of sibling steps sharing a single execution mode. */
model StepBlock {
  mode: ExecutionMode;
  @minItems(1)
  steps: Step[];
}

/**
 * A single executable leaf step, concept invocation, or structural step group.
 *
 * VALIDATOR & EXECUTION INVARIANTS:
 * - Structural group (`substeps` present): acts as a lexical scope and
 *   grouping container. Its `text` MUST NOT be matched against `Concept`s or
 *   runner step code; `VarRefSegment`s and `ScalarLiteralSegment`s in its
 *   `text` are evaluated strictly for test-report interpolation using this
 *   step's scope (including its own `bindings`).
 * - Concept call (`substeps` omitted and `text` matches a `Concept`):
 *   token-structural positional matching applies—`Step.text` and
 *   `Concept.signature` MUST have the same length, each `TextSegment` MUST
 *   match identically at the same index, and each `ParamSegment` slot in
 *   `Concept.signature` binds to the `ScalarLiteralSegment` or `VarRefSegment`
 *   at that exact index. File-local `Concept`s take precedence over runner
 *   leaf steps. If this `Step` (or an enclosing scope) owns a `loop`, the
 *   `Concept` is invoked once per iteration using that iteration's bound values.
 * - Executable leaf (`substeps` omitted and not a `Concept` call): binds
 *   directly to executable runner code using `text` and resolved argument
 *   values.
 */
model Step {
  @minItems(1)
  text: Segment[];
  bindings?: ScopeBindings;
  substeps?: StepBlock;
}

/**
 * Pure, file-local reusable procedure parameterized by its signature.
 *
 * VALIDATOR INVARIANTS:
 * - Strict purity & lexical isolation: a `Concept` defines an independent
 *   lexical root. It MUST ONLY resolve `VarRefSegment`s declared as
 *   `ParamSegment`s in its own `signature` plus its own/descendant `bindings`,
 *   and MUST NOT read `Feature.bindings` or any caller's scope. Because its
 *   scope is isolated, its `ParamSegment` names and internal `bindings` MAY
 *   reuse names that appear in `Feature.bindings` or a calling scope without
 *   triggering a shadowing error.
 * - Signature well-formedness:
 *   - MUST contain at least one `TextSegment` with non-whitespace characters.
 *   - MUST NOT contain two adjacent `ParamSegment`s (token boundaries must be
 *     separated by a `TextSegment`).
 *   - All `ParamSegment.name` entries in `signature` MUST be unique.
 * - Uniqueness: no two `Concept`s in the same `Feature` may share the same
 *   canonical signature shape (identical `TextSegment` values and
 *   `ParamSegment` slot positions, ignoring parameter names).
 * - Looping & table arguments:
 *   - Callers MAY iterate a `Concept` invocation by attaching a `LoopTable` to
 *     the calling `Step` or an enclosing `Step`/`Scenario`.
 *   - A `Concept` MAY declare its own inline `LoopTable` on `Concept.bindings`
 *     or on steps inside `Concept.body`.
 *   - Callers MAY pass a `Data` `Table` via a `VarRefSegment` argument; the
 *     `Concept` receives it as a read-only parameter (forwardable to leaf steps
 *     or nested concept calls, but never usable as a `loop`).
 * - Acyclic graph (DAG): concepts may call other concepts, but direct or
 *   indirect cycles (`A -> A`, `A -> B -> A`) MUST be rejected.
 */
model Concept {
  @minItems(1)
  signature: ConceptSignatureSegment[];
  bindings?: ScopeBindings;
  body: StepBlock;
}

/** Minimum independently executable unit inside a `Feature`. */
model Scenario {
  @minLength(1)
  name: string;
  bindings?: ScopeBindings;
  body: StepBlock;
}

/**
 * Root AST node representing the executable sections of a single specification.
 *
 * VALIDATOR INVARIANTS:
 * - Every `Scenario.name` within `scenarios` MUST be unique (after trimming
 *   leading/trailing whitespace).
 */
model Feature {
  @minLength(1)
  title: string;

  /** The paragraph right under the title, saying what the spec is about. */
  description?: string;

  concepts: Concept[];
  bindings?: ScopeBindings;
  @minItems(1)
  scenarios: Scenario[];
}
