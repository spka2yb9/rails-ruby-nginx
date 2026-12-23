import less from './lifo/commands/text/less';
import type { Command } from './lifo/commands/types';
import vi from './lifo/editors/vi.js';

export const vendorCommands = {
  vi({ args, cwd, env, stdout, stderr, vfs, terminal }) {
    return vi({ args, cwd, env, stdout, stderr, vfs, stdin: { read: () => terminal?.readKey() ?? Promise.resolve(null) } });
  },
  less(ctx) {
    // 教材では短いファイルは画面を開かず、そのまま表示する。
    const input = Object.create(ctx) as typeof ctx;
    input.args = ['-F', ...ctx.args];
    return less(input);
  },
} satisfies Record<'vi' | 'less', Command>;
