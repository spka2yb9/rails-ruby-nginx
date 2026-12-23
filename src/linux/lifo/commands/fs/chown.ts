import type { Command } from '../types.js';
import { parseArgs } from '../../utils/args.js';
import { resolve } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';

const spec = {
  recursive: { type: 'boolean' as const, short: 'R' },
};

const USERS = new Set(['root', 'learner']);

const command: Command = async (ctx) => {
  const { positional, flags } = parseArgs(ctx.args, spec);

  if (positional.length < 2) {
    ctx.stderr.write('chown: missing operand\n');
    return 1;
  }

  // First positional is OWNER[:GROUP], rest are files. グループは持ち主と同じ名前のものとして扱う (ls -l は持ち主を 2 回出す)
  const owner = positional[0].split(/[:.]/)[0];
  if (owner && !USERS.has(owner)) {
    ctx.stderr.write(`chown: invalid user: '${positional[0]}'\n`);
    return 1;
  }
  const files = positional.slice(1);
  const me = ctx.env.USER || 'learner';
  let exitCode = 0;

  for (const file of files) {
    const path = resolve(ctx.cwd, file);
    try {
      const st = ctx.vfs.stat(path);
      if (!owner) continue;
      // 持ち主を変えられるのは root だけ (自分のファイルを自分にするのは変わらないので通る)
      if (me !== 'root' && (st.owner !== me || owner !== me)) {
        ctx.stderr.write(`chown: changing ownership of '${file}': Operation not permitted\n`);
        exitCode = 1;
        continue;
      }
      ctx.vfs.chown(path, owner, !!flags.recursive);
    } catch (e) {
      if (e instanceof VFSError) {
        ctx.stderr.write(`chown: ${file}: ${e.message}\n`);
        exitCode = 1;
      } else {
        throw e;
      }
    }
  }

  return exitCode;
};

export default command;
