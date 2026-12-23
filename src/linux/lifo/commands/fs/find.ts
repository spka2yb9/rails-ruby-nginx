import type { Command } from '../types.js';
import { resolve } from '../../utils/path.js';
import { globMatch } from '../../utils/glob.js';
import { VFSError } from '../../kernel/vfs/index.js';

/** A file entry the predicate is evaluated against. */
interface Entry {
  name: string;
  type: string; // 'file' | 'directory' | 'symlink'
}

type Pred = (e: Entry) => boolean;

/**
 * Parse a find expression (subset): `( )` grouping, `-o` (OR), implicit AND,
 * `-type f|d|l`, `-name`/`-iname` (glob, iname case-insensitive), `!`/`-not`.
 * Unknown flags are treated as always-true so we don't reject unfamiliar tests.
 * Metro's node crawler drives this: `( ( -type f ( -iname *.js -o … ) ) -o -type l )`.
 */
function parseExpression(tokens: string[]): Pred {
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const parseTerm = (): Pred => {
    const t = peek();
    if (t === '(') {
      next();
      const inner = parseOr();
      if (peek() === ')') next();
      return inner;
    }
    if (t === '!' || t === '-not') {
      next();
      const inner = parseTerm();
      return (e) => !inner(e);
    }
    if (t === '-type') {
      next();
      const kind = next();
      return (e) => (kind === 'f' ? e.type === 'file' : kind === 'd' ? e.type === 'directory' : kind === 'l' ? e.type === 'symlink' : true);
    }
    if (t === '-name' || t === '-iname') {
      const ci = t === '-iname';
      next();
      const pat = next() ?? '';
      return (e) => globMatch(ci ? pat.toLowerCase() : pat, ci ? e.name.toLowerCase() : e.name);
    }
    // Unknown flag: consume its value if it looks like it takes one, treat as true.
    next();
    if (peek() && !peek().startsWith('-') && peek() !== ')' && peek() !== '(' && peek() !== '-o') next();
    return () => true;
  };

  const parseAnd = (): Pred => {
    let pred = parseTerm();
    while (pos < tokens.length && peek() !== '-o' && peek() !== ')') {
      if (peek() === '-a') next();
      const rhs = parseTerm();
      const lhs = pred;
      pred = (e) => lhs(e) && rhs(e);
    }
    return pred;
  };

  function parseOr(): Pred {
    let pred = parseAnd();
    while (peek() === '-o') {
      next();
      const rhs = parseAnd();
      const lhs = pred;
      pred = (e) => lhs(e) || rhs(e);
    }
    return pred;
  }

  if (tokens.length === 0) return () => true;
  return parseOr();
}

const command: Command = async (ctx) => {
  const roots: string[] = [];
  let maxDepth = Infinity;
  const exprTokens: string[] = [];

  // Roots come first (paths), then the expression. Also pull out -maxdepth
  // (affects traversal, not the predicate).
  let i = 0;
  for (; i < ctx.args.length; i++) {
    const a = ctx.args[i];
    if (a === '' ) continue; // expression.split(' ') can yield empties
    if (a === '(' || a.startsWith('-')) break;
    roots.push(a);
  }
  for (; i < ctx.args.length; i++) {
    const a = ctx.args[i];
    if (a === '') continue;
    if (a === '-maxdepth') { maxDepth = parseInt(ctx.args[++i] ?? '', 10) || Infinity; continue; }
    exprTokens.push(a);
  }
  if (roots.length === 0) roots.push('.');

  // -exec CMD {} ; / -exec CMD {} + / -delete / -print は、ほかの条件に当たったものへの動作として取り出す
  const actions: Array<{ kind: 'exec' | 'execAll' | 'delete' | 'print'; argv?: string[] }> = [];
  const rest: string[] = [];
  for (let k = 0; k < exprTokens.length; k++) {
    const t = exprTokens[k];
    if (t === '-exec' || t === '-execdir') {
      const end = exprTokens.findIndex((x, j) => j > k && (x === ';' || (x === '+' && exprTokens[j - 1] === '{}')));
      if (end < 0) {
        ctx.stderr.write("find: missing argument to `-exec'\n");
        return 1;
      }
      actions.push({ kind: exprTokens[end] === '+' ? 'execAll' : 'exec', argv: exprTokens.slice(k + 1, end) });
      k = end;
    } else if (t === '-delete' || t === '-print') actions.push({ kind: t === '-delete' ? 'delete' : 'print' });
    else rest.push(t);
  }
  if (actions.some((a) => a.kind !== 'print' && a.kind !== 'delete') && !ctx.exec) return 1;
  const pred = parseExpression(rest);
  const matched: string[] = [];

  /** shown は書いたとおりのパス (find p なら p/a.txt、find . なら ./a.txt) */
  const emit = (shown: string, e: Entry) => {
    if (pred(e)) matched.push(shown);
  };

  const walk = (dirPath: string, shown: string, depth: number): void => {
    if (depth > maxDepth) return;
    let entries: Entry[];
    try {
      entries = ctx.vfs.readdir(dirPath) as Entry[];
    } catch {
      return; // skip inaccessible dirs
    }
    for (const entry of entries) {
      const fullPath = dirPath === '/' ? '/' + entry.name : dirPath + '/' + entry.name;
      const show = shown.endsWith('/') ? shown + entry.name : `${shown}/${entry.name}`;
      emit(show, entry);
      if (entry.type === 'directory') walk(fullPath, show, depth + 1);
    }
  };

  let exitCode = 0;
  for (const root of roots) {
    const absPath = resolve(ctx.cwd, root);
    try {
      const stat = ctx.vfs.stat(absPath);
      // find prints the root itself too (tested against the predicate).
      emit(root, { name: absPath.slice(absPath.lastIndexOf('/') + 1), type: stat.type });
      if (stat.type === 'directory') walk(absPath, root, 1);
    } catch (e) {
      if (e instanceof VFSError) {
        ctx.stderr.write(`find: '${root}': ${e.message}\n`);
        exitCode = 1;
      } else {
        throw e;
      }
    }
  }

  if (!actions.length || actions.some((a) => a.kind === 'print')) for (const p of matched) ctx.stdout.write(p + '\n');
  for (const a of actions) {
    if (a.kind === 'exec') {
      for (const p of matched) if ((await ctx.exec!(a.argv!.map((x) => x.split('{}').join(p)))) !== 0) exitCode = 1;
    } else if (a.kind === 'execAll' && matched.length) {
      if ((await ctx.exec!(a.argv!.flatMap((x) => (x === '{}' ? matched : [x])))) !== 0) exitCode = 1;
    } else if (a.kind === 'delete') {
      for (const p of [...matched].reverse()) {
        const abs = resolve(ctx.cwd, p);
        try {
          if (ctx.vfs.stat(abs).type === 'directory') ctx.vfs.rmdir(abs);
          else ctx.vfs.unlink(abs);
        } catch (e) {
          if (!(e instanceof VFSError)) throw e;
          ctx.stderr.write(`find: cannot delete '${p}': ${e.message}\n`);
          exitCode = 1;
        }
      }
    }
  }
  return exitCode;
};

export default command;
