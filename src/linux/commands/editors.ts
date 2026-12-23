/* vi と less に仮想端末のキー入力と画面サイズを渡す。 */
import { vendorCommands, type Command } from '../lifoAdapter';
import type { LinuxRuntime } from '../runtime';
import { fail, type Ctx } from './util';

const DIM = '\x1b[2m', R = '\x1b[0m';

export async function fullScreen(rt: LinuxRuntime, cmd: Command, ctx: Ctx): Promise<number> {
  /* 画面の無い実行（再生・テスト）では入力を待てないので、すぐ戻る */
  if (!rt.isInteractive()) return fail(ctx, `${DIM}[学習環境] この実行では全画面のコマンドは使えません${R}`);
  let input: ReturnType<LinuxRuntime['openInput']> | undefined;
  const close = () => rt.closeInput();
  const { cols, rows } = rt.viewport();
  const sub: Ctx = Object.create(ctx);
  sub.env = { ...ctx.env, LINES: String(rows), COLUMNS: String(cols) };
  sub.terminal = {
    cols,
    rows,
    readKey() {
      if (ctx.signal.aborted) return Promise.resolve(null);
      if (!input) {
        input = rt.openInput();
        ctx.signal.addEventListener('abort', close, { once: true });
      }
      return input.read();
    },
  };
  try {
    return await cmd(sub);
  } catch (e) {
    if (ctx.signal.aborted) return 130;
    return fail(ctx, `${ctx.args[0] ?? ''}: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    if (input) {
      ctx.signal.removeEventListener('abort', close);
      close();
    }
  }
}

export async function registerEditors(rt: LinuxRuntime): Promise<void> {
  const a = rt.adapter;
  const editor: Command = (ctx) => {
    if (!ctx.args.length) return Promise.resolve(fail(ctx, 'Usage: vi <filename>'));
    return fullScreen(rt, vendorCommands.vi, ctx);
  };
  ['vi', 'vim', 'view'].forEach((n) => a.define(n, editor));
  /* visudo: root が /etc/sudoers を vi で開く。ponytail: 保存前の文法チェックは無い（書き間違えても sudo は壊れない） */
  a.define('visudo', (ctx) => {
    if (rt.identity()?.uid !== 0) return Promise.resolve(fail(ctx, 'visudo: /etc/sudoers: Permission denied'));
    const sub: Ctx = Object.create(ctx);
    sub.args = ['/etc/sudoers'];
    return fullScreen(rt, vendorCommands.vi, sub);
  });

  // パイプの内容と画面のキーは別々に渡す。リダイレクト先にはそのまま書き出す。
  const pager: Command = (ctx) => rt.isTty(ctx)
    ? fullScreen(rt, vendorCommands.less, ctx)
    : vendorCommands.less(ctx);
  ['less', 'more'].forEach((n) => a.define(n, pager));
}
