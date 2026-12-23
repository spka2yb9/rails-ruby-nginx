import type { CommandOutputStream, CommandInputStream } from '../commands/types.js';
import type { Tty } from './tty.js';

/** 読む側が先に終わった (head -1 など) のに書いた。書いた側は SIGPIPE で終わる (終了コード 141) */
export class PipeClosed extends Error {}

export class PipeChannel {
  private buffer: string[] = [];
  private closed = false;
  private readerGone = false;
  private waiting: ((value: string | null) => void) | null = null;

  readonly writer: CommandOutputStream = {
    write: (text: string) => {
      if (this.readerGone) throw new PipeClosed('Broken pipe');
      if (this.waiting) {
        const resolve = this.waiting;
        this.waiting = null;
        resolve(text);
      } else {
        this.buffer.push(text);
      }
    },
  };

  readonly reader: CommandInputStream = {
    read: () => this.read(),
    readAll: () => this.readAll(),
  };

  private read(): Promise<string | null> {
    if (this.buffer.length > 0) {
      return Promise.resolve(this.buffer.shift()!);
    }
    if (this.closed) {
      return Promise.resolve(null);
    }
    return new Promise<string | null>((resolve) => {
      this.waiting = resolve;
    });
  }

  private async readAll(): Promise<string> {
    const parts: string[] = [];
    while (true) {
      const chunk = await this.read();
      if (chunk === null) break;
      parts.push(chunk);
    }
    return parts.join('');
  }

  close(): void {
    this.closed = true;
    if (this.waiting) {
      const resolve = this.waiting;
      this.waiting = null;
      resolve(null);
    }
  }

  closeRead(): void {
    this.readerGone = true;
    this.buffer = [];
  }
}

/** 行単位で読める入力 (read が 1 行ずつ取り、残りは次のコマンドへ渡る)。null の元は何も来ない入力 */
export class Input {
  private buf = '';
  private eof = false;
  /** 端末から読む入力 (read -p のプロンプト、read -s / -n が端末のモードを変える) */
  tty?: Tty;

  constructor(private src: CommandInputStream | null) {
    if (!src) this.eof = true;
  }

  static of(text: string): Input {
    const i = new Input(null);
    i.buf = text;
    return i;
  }

  /** 端末から読む。Ctrl+D は入力の終わりだが、端末なので次に読めばまた待つ (bash と同じ) */
  static fromTty(tty: Tty, signal: AbortSignal): Input {
    const i = new Input({
      read: (cmd) => (cmd ? tty.read(signal, cmd) : tty.read(signal)),
      readAll: async () => {
        let s = '';
        for (let c = await tty.read(signal); c !== null; c = await tty.read(signal)) s += c;
        return s;
      },
    });
    i.tty = tty;
    return i;
  }

  private async fill(signal?: AbortSignal): Promise<boolean> {
    if (this.eof) return false;
    const chunk = await this.src!.read(signal);
    if (chunk === null) {
      if (!this.tty) this.eof = true;
      return false;
    }
    this.buf += chunk;
    return true;
  }

  /** delim まで (delim は含めない)。found は delim が見つかったか。何も無ければ null */
  async readUntil(delim: string): Promise<{ text: string; found: boolean } | null> {
    for (;;) {
      const at = delim ? this.buf.indexOf(delim) : this.buf.indexOf('\0');
      if (at >= 0) {
        const text = this.buf.slice(0, at);
        this.buf = this.buf.slice(at + (delim || '\0').length);
        return { text, found: true };
      }
      if (!(await this.fill())) {
        if (!this.buf) return null;
        const text = this.buf;
        this.buf = '';
        return { text, found: false };
      }
    }
  }

  /** n 文字 (delim があればそこまで。delim も取る) */
  async readChars(n: number, delim = ''): Promise<string | null> {
    const enough = () => [...this.buf].length >= n || (!!delim && this.buf.includes(delim));
    while (!enough() && (await this.fill()));
    if (!this.buf) return null;
    const chars = [...this.buf];
    let take = Math.min(n, chars.length);
    const at = delim ? chars.indexOf(delim) : -1;
    if (at >= 0 && at < take) take = at + 1;
    this.buf = chars.slice(take).join('');
    return chars.slice(0, take).join('');
  }

  async readAll(): Promise<string> {
    while (await this.fill());
    const text = this.buf;
    this.buf = '';
    return text;
  }

  /** コマンドに渡す形。signal: そのコマンドの Ctrl+C (端末から読んでいる途中でも止まる) */
  stream(signal?: AbortSignal): CommandInputStream {
    return {
      read: async () => {
        if (this.buf) {
          const t = this.buf;
          this.buf = '';
          return t;
        }
        return (await this.fill(signal)) ? this.read() : null;
      },
      readAll: () => this.readAll(),
    };
  }

  private read(): string {
    const t = this.buf;
    this.buf = '';
    return t;
  }
}
