module BddSpecAst

// Opaque atoms
sig Identifier {}
sig TextValue {}
sig FeatureTitle {}
sig FeatureDescription {}
sig ScenarioName {}
sig Row {}

// ExecutionMode enum
abstract sig ExecutionMode {}
one sig Sequential, Concurrent extends ExecutionMode {}

// Static and iterative tables
sig Table {
  columns: some Identifier,
  rows: set Row
}

sig LoopTable {
  name: lone Identifier,
  columns: some Identifier,
  rows: some Row
}

// ScopeBindings
sig ScopeBindings {
  data: Identifier -> lone Table,
  loop: lone LoopTable
}

// Unified segment hierarchy
abstract sig Segment {}
sig TextSegment extends Segment {
  value: one TextValue
}
sig ParamSegment extends Segment {
  name: one Identifier
}
sig VarRefSegment extends Segment {
  name: one Identifier
}
sig ScalarLiteralSegment extends Segment {}

// StepBlock and Step (`items` used because `steps` is a reserved keyword in Alloy 6)
sig StepBlock {
  mode: one ExecutionMode,
  items: seq Step
}

sig Step {
  text: seq (TextSegment + VarRefSegment + ScalarLiteralSegment),
  bindings: lone ScopeBindings,
  substeps: lone StepBlock
}

// Concept, Scenario, and Feature
sig Concept {
  signature: seq (TextSegment + ParamSegment),
  bindings: lone ScopeBindings,
  body: one StepBlock
}

sig Scenario {
  name: one ScenarioName,
  bindings: lone ScopeBindings,
  body: one StepBlock
}

sig Feature {
  title: one FeatureTitle,
  description: lone FeatureDescription,
  concepts: set Concept,
  bindings: lone ScopeBindings,
  scenarios: some Scenario
}

// --- Helper relations & functions ---

fun blockSteps: StepBlock -> Step {
  { sb: StepBlock, s: Step | s in sb.items.elems }
}

fun stepParent: Step -> Step {
  { child, parent: Step | child in parent.substeps.items.elems }
}

fun topBlock[s: Step]: StepBlock {
  blockSteps.(s.*stepParent - stepParent.Step)
}

fun ownerScenario[s: Step]: lone Scenario {
  (Scenario <: body).(topBlock[s])
}

fun ownerConcept[s: Step]: lone Concept {
  (Concept <: body).(topBlock[s])
}

fun boundNames[b: set ScopeBindings]: set Identifier {
  (b.data).Table + b.loop.(LoopTable <: columns)
}

fun conceptParams[c: Concept]: set Identifier {
  (c.signature.elems & ParamSegment).(ParamSegment <: name)
}

fun enclosingNames[s: Step]: set Identifier {
  let ancStepNames = boundNames[(s.^stepParent).(Step <: bindings)] |
  let sc = ownerScenario[s] |
  let c = ownerConcept[s] |
    some sc =>
      (ancStepNames + boundNames[sc.(Scenario <: bindings)] + boundNames[(scenarios.sc).(Feature <: bindings)])
    else
      (ancStepNames + boundNames[c.(Concept <: bindings)] + conceptParams[c])
}

pred matchesConcept[s: Step, c: Concept] {
  no s.substeps
  #s.text = #c.signature
  all i: c.signature.inds |
    let cs = c.signature[i], ss = s.text[i] |
      (cs in TextSegment implies (ss in TextSegment and ss.value = cs.value)) and
      (cs in ParamSegment implies ss in (VarRefSegment + ScalarLiteralSegment))
}

fun conceptCalls: Concept -> Concept {
  { caller, callee: Concept |
      concepts.caller = concepts.callee and
      some s: Step | ownerConcept[s] = caller and matchesConcept[s, callee] }
}

// --- Structural & Canonicalization Facts ---

fact TreeOwnershipAndNonEmpty {
  // Non-empty sequences
  all sb: StepBlock | some sb.items
  all s: Step | some s.text
  all c: Concept | some c.signature

  // No duplicate Step entries within a StepBlock
  all sb: StepBlock, i, j: sb.items.inds |
    i != j implies sb.items[i] != sb.items[j]

  // Strict tree ownership (no sharing, no orphans)
  all c: Concept | one concepts.c
  all sc: Scenario | one scenarios.sc
  all s: Step | one blockSteps.s
  all sb: StepBlock |
    one ((Concept <: body).sb + (Scenario <: body).sb + substeps.sb)
  all b: ScopeBindings {
    some b.data or some b.loop
    one ((Step <: bindings).b + (Concept <: bindings).b + (Scenario <: bindings).b + (Feature <: bindings).b)
  }
  all t: Table | one data.t
  all lt: LoopTable | one loop.lt

  // No cycles in nested steps
  no s: Step | s in s.^stepParent
}

fact CanonicalizationAndUniqueness {
  // Unique Scenario names per Feature
  all f: Feature, disj s1, s2: f.scenarios |
    s1.(Scenario <: name) != s2.(Scenario <: name)

  // Coalesced TextSegments in Step.text
  all s: Step, i: s.text.inds - s.text.lastIdx |
    not (s.text[i] in TextSegment and s.text[plus[i, 1]] in TextSegment)

  // Concept signature well-formedness
  all c: Concept {
    some (c.signature.elems & TextSegment)
    all i: c.signature.inds - c.signature.lastIdx {
      not (c.signature[i] in TextSegment and c.signature[plus[i, 1]] in TextSegment)
      not (c.signature[i] in ParamSegment and c.signature[plus[i, 1]] in ParamSegment)
    }
    all i, j: c.signature.inds |
      let a = c.signature[i], b = c.signature[j] |
        (i != j and a in ParamSegment and b in ParamSegment) implies
          a.(ParamSegment <: name) != b.(ParamSegment <: name)
  }

  // Unique canonical signature shapes per Feature
  all f: Feature, disj c1, c2: f.concepts |
    #c1.signature = #c2.signature implies
      some i: c1.signature.inds |
        let a = c1.signature[i], b = c2.signature[i] |
          not ((a in ParamSegment and b in ParamSegment) or
               (a in TextSegment and b in TextSegment and a.value = b.value))
}

// --- Scoping, Resolution & Call DAG ---

fact LexicalScopingAndCallDag {
  // Disjoint data keys and loop columns within a single ScopeBindings
  all b: ScopeBindings |
    no ((b.data).Table & b.loop.(LoopTable <: columns))

  // No shadowing across lexical chains
  all f: Feature, sc: f.scenarios |
    no (boundNames[f.(Feature <: bindings)] & boundNames[sc.(Scenario <: bindings)])
  all c: Concept |
    no (conceptParams[c] & boundNames[c.(Concept <: bindings)])
  all s: Step |
    no (boundNames[s.(Step <: bindings)] & enclosingNames[s])

  // Every VarRefSegment resolves in its visible lexical scope
  all s: Step |
    ((s.text.elems & VarRefSegment).(VarRefSegment <: name)) in
      (boundNames[s.(Step <: bindings)] + enclosingNames[s])

  // Acyclic Concept call graph (DAG)
  no c: Concept | c in c.^conceptCalls
}

// --- Assertions & Sanity Checks ---

// 1. Assert: No Step can ambiguously match two different Concepts in the same Feature
assert UnambiguousConceptDispatch {
  all f: Feature, s: Step, c1, c2: f.concepts |
    (matchesConcept[s, c1] and matchesConcept[s, c2]) implies c1 = c2
}
check UnambiguousConceptDispatch for 5

// 2. Sanity check: A Concept CAN reuse a name from Feature.bindings (lexical isolation)
run ConceptReusesFeatureVar {
  one Feature
  some f: Feature, c: Concept |
    some (boundNames[f.(Feature <: bindings)] & (conceptParams[c] + boundNames[c.(Concept <: bindings)]))
} for 4

// 3. Sanity check: A Concept can call another Concept (multi-hop DAG) with params and a LoopTable
run NestedConceptCall {
  one Feature
  some c1, c2: Concept | c1 -> c2 in conceptCalls
  some ParamSegment
  some LoopTable
} for 5
