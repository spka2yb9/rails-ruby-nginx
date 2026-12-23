/* 1 回の入力 (端末の 1 行、またはまとめた複数行) を動かした流れの記録。C7 のビジュアライズ (パイプ、スクリプトの実行の流れ) が描く。
   CliShell.run が行の記録 (kind: 'line' の CommandRecord.shell) に残す。大きくならないよう、件数と出力の長さを切る */
import type { Word } from './types.js';

/** 書いた語 (展開の前) と、展開してできた argv の対応 (3-2 の「展開の前と後」) */
export interface WordTrace {
  /** 書いたとおりの語 (引用符も含む。引用符は付け直したもの) */
  text: string;
  /** 引用符: 全体が 1 種類ならそれ。'abc'def のように混ざれば mixed */
  quote: 'none' | 'single' | 'double' | 'mixed';
  /** この語からできた argv の範囲 [始め, 終わり) (終わりは含まない)。単語の分割やワイルドカードで 0 個にも、2 個以上にもなる */
  argv: [number, number];
}

/** パイプラインの 1 段 */
export interface StageTrace {
  argv: string[];
  /** この段が次の段へ (最後の段なら画面へ) 出したもの。STAGE_MAX 文字で切る */
  stdout: string;
  stderr: string;
  exitCode: number;
}

interface At {
  /** どのスクリプトの中か (ShellTrace.sources の名前)。'' は打った入力そのもの */
  source: string;
  /** source の中の行番号 (1 から) */
  line: number;
  /** 関数の中ならその名前 */
  func?: string;
}

export type ShellStep = At &
  (
    | { type: 'command'; argv: string[]; exitCode: number; words?: WordTrace[] }
    | { type: 'assign'; name: string; value: string }
    | { type: 'pipeline'; stages: StageTrace[]; exitCode: number }
    /** for / while / until / for ((;;)) の 1 回 (iteration は 1 から)。for なら変数とその回の値 */
    | { type: 'loop'; loop: 'for' | 'while' | 'until' | 'arith_for'; iteration: number; variable?: string; value?: string }
    /** スクリプトを動かし始めた (bash x.sh、./x.sh、source)。終わりは script-end */
    | { type: 'script'; name: string; args: string[] }
    | { type: 'script-end'; name: string; exitCode: number }
    /** set -e で止まった (止まったコマンドの場所) */
    | { type: 'errexit'; exitCode: number }
    /** exit で止まった */
    | { type: 'exit'; exitCode: number }
  );

export interface ShellTrace {
  /** 動かしたものの中身 (名前 → 中身)。'' は打った入力、ほかはスクリプトのパス。SOURCE_MAX 文字で切る */
  sources: Record<string, string>;
  /** 起きた順 */
  steps: ShellStep[];
  /** STEP_MAX を超えて、途中から記録をやめた */
  truncated?: true;
  /** 記録をやめたあとに動いた行 (source ごとの行番号。どの行まで動いたかは、上限のあとも描ける)。止まったところ (errexit、exit) は steps に残す */
  ranAfter?: Record<string, number[]>;
}

const STEP_MAX = 500;
const STAGE_MAX = 1000;
const SOURCE_MAX = 10_000;

export const clip = (s: string, max = STAGE_MAX) => (s.length > max ? s.slice(0, max) + '…' : s);

export function wordTrace(w: Word, from: number, to: number): WordTrace {
  const kinds = new Set(w.map((p) => p.quoted));
  const text = w.map((p) => (p.quoted === 'single' ? `'${p.text}'` : p.quoted === 'double' ? `"${p.text}"` : p.text)).join('');
  return { text: clip(text, 200), quote: kinds.size === 1 ? [...kinds][0] : 'mixed', argv: [from, to] };
}

export class Tracer {
  readonly trace: ShellTrace = { sources: {}, steps: [] };

  source(name: string, text: string): void {
    if (!(name in this.trace.sources)) this.trace.sources[name] = clip(text, SOURCE_MAX);
  }

  step(s: ShellStep): void {
    if (this.trace.steps.length < STEP_MAX || s.type === 'errexit' || s.type === 'exit') {
      this.trace.steps.push(s);
      return;
    }
    this.trace.truncated = true;
    const lines = ((this.trace.ranAfter ??= {})[s.source] ??= []);
    if (!lines.includes(s.line)) lines.push(s.line);
  }
}
