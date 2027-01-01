import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';

/**
 * The AST is read a keystroke behind the text, so it may report lines that
 * the text on screen no longer holds. Only the lines still holding the
 * reported text stay, so a red line number never points at another line.
 */
export function pointAtTextOnScreen(ast: SpecAst, specText: string): SpecAst {
  const lines = specText.split(/\r\n?|\n/);
  const unrecognized = ast.unrecognized.filter(({ line, text }) => lines[line - 1] === text);
  if (unrecognized.length === ast.unrecognized.length) return ast;

  return { ...ast, unrecognized };
}
