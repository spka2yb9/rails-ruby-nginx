/* 字句と構文木。Lifo の types.ts を、bash の文法 (ヒアドキュメント、配列、[[ ]]、(( ))、サブシェル、time) が載るように作り直した */

/** 単語の一片。single = 展開しない文字 (引用符の中、\ で逃がした文字)、double = "..." の中 (展開するが分けない)、none = 引用符の外 (展開して分ける) */
export interface WordPart {
  text: string;
  quoted: 'none' | 'single' | 'double';
}
export type Word = WordPart[];

export interface HereDoc {
  delim: string;
  /** <<- (行頭のタブを取る) */
  strip: boolean;
  /** 区切りを引用符で囲んだ (<<'EOF'): 中身を展開しない */
  quoted: boolean;
  body: string;
  done: boolean;
}

export type TokenKind = 'word' | 'op' | 'newline' | 'arith' | 'eof';

export interface Token {
  kind: TokenKind;
  /** word は引用符を外す前の文字そのまま、op は演算子、arith は (( )) の中身 */
  value: string;
  pos: number;
  end: number;
  line: number;
  parts?: Word;
  /** リダイレクトの前に書いた番号 (2> の 2) */
  fd?: number;
  heredoc?: HereDoc;
}

// ─── 構文木 ───

export interface Script {
  type: 'script';
  body: AndOr[];
}

export interface AndOr {
  type: 'andor';
  first: Pipeline;
  rest: Array<{ op: '&&' | '||'; pipeline: Pipeline }>;
  background: boolean;
  /** & の直前までの入力。ジョブの表示に使う */
  backgroundText?: string;
}

export interface Pipeline {
  type: 'pipeline';
  commands: Command[];
  /** |& (標準エラーもパイプへ) — commands[i] と commands[i+1] の間 */
  stderrToo: boolean[];
  negated: boolean;
  time: false | 'bash' | 'posix';
}

export interface Redirect {
  /** 書いた番号。null なら演算子の既定 (< は 0、> は 1) */
  fd: number | null;
  op: '<' | '>' | '>>' | '>|' | '<>' | '<&' | '>&' | '&>' | '&>>' | '<<' | '<<-' | '<<<';
  target: Word;
  heredoc?: HereDoc;
}

export interface Assign {
  name: string;
  /** a[i]=v の i */
  index?: Word;
  append: boolean;
  value: Word;
  /** a=(x y) の要素 */
  array?: Word[];
}

export interface SimpleCommand {
  type: 'simple';
  assigns: Assign[];
  words: Word[];
  redirects: Redirect[];
  line: number;
  /** declare / local / export などの引数に書いた a=(x y) (words の番号 → 要素) */
  arrays?: Map<number, Word[]>;
}

interface Base {
  redirects: Redirect[];
  line: number;
}

export interface If extends Base {
  type: 'if';
  clauses: Array<{ cond: AndOr[]; body: AndOr[] }>;
  elseBody: AndOr[] | null;
}

export interface For extends Base {
  type: 'for';
  variable: string;
  /** null なら "$@" */
  words: Word[] | null;
  body: AndOr[];
}

export interface ArithFor extends Base {
  type: 'arith_for';
  init: string;
  cond: string;
  step: string;
  body: AndOr[];
}

export interface While extends Base {
  type: 'while' | 'until';
  cond: AndOr[];
  body: AndOr[];
}

export interface Case extends Base {
  type: 'case';
  word: Word;
  items: Array<{ patterns: Word[]; body: AndOr[]; fallthrough: ';;' | ';&' | ';;&' }>;
}

export interface Group extends Base {
  type: 'group' | 'subshell';
  body: AndOr[];
}

export interface FunctionDef extends Base {
  type: 'function';
  name: string;
  body: Command;
}

export interface ArithCommand extends Base {
  type: 'arith';
  expr: string;
}

export type CondExpr =
  | { kind: 'and' | 'or'; left: CondExpr; right: CondExpr }
  | { kind: 'not'; expr: CondExpr }
  | { kind: 'unary'; op: string; arg: Word }
  | { kind: 'binary'; op: string; left: Word; right: Word }
  | { kind: 'word'; word: Word };

export interface CondCommand extends Base {
  type: 'cond';
  expr: CondExpr;
}

export type Command = SimpleCommand | If | For | ArithFor | While | Case | Group | FunctionDef | ArithCommand | CondCommand;

/** 構文の誤り。incomplete は「まだ続きがある」(閉じていない引用符や if)。端末はこのとき続きの行を読む */
export class ShellSyntaxError extends Error {
  constructor(message: string, public incomplete = false, public line = 1) {
    super(message);
    this.name = 'ShellSyntaxError';
  }
}
