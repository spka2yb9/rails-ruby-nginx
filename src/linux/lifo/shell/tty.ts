/* 端末 (/dev/tty)。端末で打ったものを、実行中のコマンドへ渡す窓口 (TerminalController → CliShell → Lifo → ここ)。
   line: 端末が行を編集し、Enter で 1 行ずつ渡す (read、aws configure の質問、apt の確認、cat)。
   raw: キーをそのまま渡す (less、read -n)。echo が false なら、端末は打った文字を出さない (read -s) */
export class Tty {
  rows = 24;
  cols = 80;
  mode: 'line' | 'raw' = 'line';
  echo = true;
  /** the Terraform lesson screen's terminal tab (端末 1, 2 ...): the screens say which terminal's terraform took a lock.
   *  Not given: a terminal with no tab (the lessons of the other courses, the runner's and the teammate's PCs) */
  tab?: number;
  /** 打ったのに、まだ誰も読んでいないもの。null は Ctrl+D (入力の終わり) */
  private queue: Array<string | null> = [];
  private waiter: ((v: string | null) => void) | null = null;
  /** 先打ち: 誰も読んでいないときに打った、Enter の前の文字 (端末が持っている)。raw で読み始めたコマンド (less) は、これから先に読む */
  ahead: (() => string) | null = null;

  /** コマンドが端末から読もうとして待っている */
  get waiting(): boolean {
    return this.waiter !== null;
  }

  feed(data: string | null): void {
    const w = this.waiter;
    if (w) {
      this.waiter = null;
      w(data);
    } else this.queue.push(data);
  }

  /** 次に打たれるもの。Ctrl+C (signal、読んでいるコマンドの signal) なら null */
  read(...signals: AbortSignal[]): Promise<string | null> {
    if (!this.queue.length && this.mode === 'raw') this.queue.push(...(this.ahead?.() ?? ''));
    if (this.queue.length) return Promise.resolve(this.queue.shift()!);
    if (signals.some((s) => s.aborted)) return Promise.resolve(null);
    return new Promise((resolve) => {
      const done = (v: string | null) => {
        for (const s of signals) s.removeEventListener('abort', onAbort);
        resolve(v);
      };
      const onAbort = () => {
        this.waiter = null;
        done(null);
      };
      this.waiter = done;
      for (const s of signals) s.addEventListener('abort', onAbort, { once: true });
    });
  }

  /** コマンドを動かす前: 前のコマンドが残した入力と、端末のモードを戻す。後 (keepInput): モードだけ戻す (誰も読まなかった入力は、端末が drain で次の行にする) */
  reset(keepInput = false): void {
    if (!keepInput) this.queue = [];
    this.waiter = null;
    this.mode = 'line';
    this.echo = true;
  }

  /** 誰も読まなかった入力 (Enter で渡した行。Ctrl+D は除く) を取り出す */
  drain(): string {
    const left = this.queue.filter((s) => s !== null).join('');
    this.queue = [];
    return left;
  }
}
