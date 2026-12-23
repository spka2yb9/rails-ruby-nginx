import type { VFS } from '../kernel/vfs/index.js';

export interface CommandOutputStream {
  write(text: string): void;
}

export interface CommandInputStream {
  /** signal: 読んでいるコマンドの Ctrl+C (端末から読むとき) */
  read(signal?: AbortSignal): Promise<string | null>;   // null = EOF
  readAll(): Promise<string>;
}

/** 端末 (全画面のコマンド less が使う)。標準出力が端末のときだけある */
export interface TerminalHandle {
  rows: number;
  cols: number;
  /** キーを 1 つずつ読む (端末を raw にし、打った文字は画面に出さない)。Ctrl+C なら null */
  readKey(): Promise<string | null>;
}

export interface CommandContext {
  args: string[];
  /** export した環境変数 */
  env: Record<string, string>;
  cwd: string;
  vfs: VFS;
  stdout: CommandOutputStream;
  stderr: CommandOutputStream;
  signal: AbortSignal;
  /** パイプかリダイレクトの入力。端末から (何も来ない) なら undefined */
  stdin?: CommandInputStream;
  /** 標準出力が端末 (パイプでもファイルでもない)。ls が色と並べ方を変える */
  tty?: boolean;
  /** 標準入力が端末 (学習者が打った行が来る。打った文字は端末が画面に出している) */
  stdinTty?: boolean;
  /** 端末 (標準出力が端末のときだけ)。標準入力をパイプにしても、less はここからキーを読む */
  terminal?: TerminalHandle;
  /** the tab of the terminal the line was typed in (Tty.tab), also with the output redirected */
  tab?: number;
  /** 現在のシェルの状態で起動ファイルを読む。 */
  execShell?: (src: string) => Promise<number>;
  /**
   * 別のコマンドを動かす (xargs、env、sudo、time のように、引数のコマンドを実行するもの)。
   * シェルの関数は呼ばない。出力はこのコマンドの stdout / stderr へ出る。戻り値は終了コード
   */
  exec?: (argv: string[], opts?: { stdin?: string; env?: Record<string, string>; stdout?: CommandOutputStream; stderr?: CommandOutputStream }) => Promise<number>;
}

export type Command = (ctx: CommandContext) => Promise<number>;
