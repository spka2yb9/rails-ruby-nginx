import type { Command } from '../types.js';
import { resolve } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';
import { getMimeType, isBinaryMime } from '../../utils/mime.js';

/**
 * Shell-style glob to RegExp, for --include / --exclude / --exclude-dir.
 *
 * Only the subset those options actually use: `*`, `?`, and character classes. A pattern without a
 * slash matches the BASENAME, which is what `--include="*.ts"` means.
 */
function globToRegExp(glob: string): RegExp {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*') out += '[^/]*';
    else if (ch === '?') out += '[^/]';
    else if (ch === '[') {
      const end = glob.indexOf(']', i + 1);
      if (end === -1) out += '\\[';
      else {
        out += glob.slice(i, end + 1);
        i = end;
      }
    } else out += ch.replace(/[.+^${}()|\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`);
}

/**
 * Translate a POSIX basic regular expression (BRE) into JavaScript regex source.
 *
 * WHY THIS EXISTS
 * grep's DEFAULT dialect is BRE, and the pattern used to be handed straight to `new RegExp`, which is
 * ERE. Those two dialects are not a subset of one another — they are inverted for the most useful
 * metacharacters:
 *
 *   BRE            meaning              ERE / JS
 *   \|             alternation           |
 *   |              literal pipe          alternation
 *   \( \)          group                 ( )
 *   ( )            literal parens        group
 *   \{n,m\}        interval              {n,m}
 *   \+  \?         one-or-more, optional (GNU extensions)  +  ?
 *   +   ?          literal chars         quantifiers
 *
 * So `grep "createClient\|supabase-js"` — the most natural way to search for two things at once, and
 * valid GNU grep — compiled to the LITERAL text `createClient|supabase-js` and matched nothing. It
 * exited 1 with no output, indistinguishable from a genuine absence, and callers acted on the empty
 * result. Silent wrong answers are the worst failure mode a search tool has.
 *
 * The positional rules too (GNU sed 4.9 and grep on Ubuntu 26.04): `^` is an anchor only at the start of
 * the pattern or right after `\(` / `\|`, `$` only at the end or right before `\)` / `\|`, and a `*` there
 * (or after that `^`) is literal. Elsewhere they are ordinary characters: `/Name = "${x}-vpc"/` matches
 * the text as written. JS treats `^` and `$` as anchors everywhere, which is what ERE does, so -E needs
 * no translation.
 */
export function breToJs(pattern: string): string {
  let out = '';
  // at the start of the pattern, a group or an alternative: where `^` anchors and `*` is literal (also right after that `^`)
  let start = true;
  let caret = false;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    const atStart = start;
    const anchors: boolean = start && !caret;
    start = caret = false;

    // Inside a bracket expression everything is literal — copy it through untouched, or `[+?]` would
    // get mangled into `[\+\?]`. Handles a `]` as the first member, which POSIX allows.
    if (ch === '[') {
      let end = i + 1;
      if (pattern[end] === '^') end++;
      if (pattern[end] === ']') end++;
      while (end < pattern.length && pattern[end] !== ']') end++;
      if (end >= pattern.length) {
        out += '\\[';           // unterminated — treat as a literal bracket
        continue;
      }
      out += pattern.slice(i, end + 1);
      i = end;
      continue;
    }

    if (ch === '\\') {
      const next = pattern[i + 1];
      if (next === undefined) {
        out += '\\\\';
        continue;
      }
      // The escapes that MEAN something in BRE become bare metacharacters in JS.
      if ('(){}|+?'.includes(next)) {
        out += next;
        start = next === '(' || next === '|';
        i++;
        continue;
      }
      // GNU word-boundary escapes.
      if (next === '<' || next === '>') {
        out += '\\b';
        i++;
        continue;
      }
      // Everything else (\. \* \\ \[ \w \s \1 …) means the same in both dialects.
      out += ch + next;
      i++;
      continue;
    }

    // Bare ERE metacharacters are LITERAL in BRE.
    if ('(){}|+?'.includes(ch)) {
      out += '\\' + ch;
      continue;
    }

    if (ch === '^') {
      out += anchors ? '^' : '\\^';
      start = caret = anchors;
      continue;
    }
    if (ch === '$') {
      out += i === pattern.length - 1 || pattern.startsWith('\\)', i + 1) || pattern.startsWith('\\|', i + 1) ? '$' : '\\$';
      continue;
    }

    // A `*` with nothing to repeat is literal in BRE (e.g. `*foo`).
    if (ch === '*' && atStart) {
      out += '\\*';
      continue;
    }

    out += ch;
  }
  return out;
}

/** Escape a string so it matches literally — for -F / --fixed-strings. */
export function escapeLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function basename(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? path : path.slice(idx + 1);
}

const command: Command = async (ctx) => {
  const args = ctx.args;
  let ignoreCase = false;
  let invert = false;
  let lineNumbers = false;
  let countOnly = false;
  let filesWithMatches = false;
  let recursive = false;
  let wordMatch = false;
  let quiet = false;
  let onlyMatching = false;
  let maxCount = Infinity;
  let withName: boolean | null = null;
  let silent = false;
  let failed = false;
  /**
   * Pattern dialect. BRE is grep's default, matching GNU — see breToJs for why that matters.
   * The last of -E/-F/-G on the command line wins, as in GNU grep.
   */
  let mode: 'bre' | 'ere' | 'fixed' = 'bre';
  let pattern = '';
  const files: string[] = [];
  const includeGlobs: RegExp[] = [];
  const excludeGlobs: RegExp[] = [];
  const excludeDirGlobs: RegExp[] = [];

  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    if (arg === '--') {
      // End of options. The pattern may still be ahead of us: `grep -- -pattern file` is the whole
      // point of `--`. Breaking straight out left `pattern` empty and every remaining argument —
      // including the pattern itself — was pushed into `files`, so the command failed with
      // "missing pattern".
      i++;
      if (!pattern && i < args.length) {
        pattern = args[i++];
      }
      break;
    }

    // Long options. Previously these fell through to the file loop, so `--include=*.ts` was treated
    // as a filename: grep printed "no such file or directory" to stderr and still exited 0 because
    // other files matched. Silently searching the wrong set is worse than refusing.
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
      const inlineValue = eq === -1 ? undefined : arg.slice(eq + 1);
      const takeValue = (): string | undefined => {
        if (inlineValue !== undefined) return inlineValue;
        // GNU also accepts `--include GLOB`.
        return args[++i];
      };

      switch (name) {
        case 'include': {
          const value = takeValue();
          if (value) includeGlobs.push(globToRegExp(value));
          break;
        }
        case 'exclude': {
          const value = takeValue();
          if (value) excludeGlobs.push(globToRegExp(value));
          break;
        }
        case 'exclude-dir': {
          const value = takeValue();
          if (value) excludeDirGlobs.push(globToRegExp(value.replace(/\/$/, '')));
          break;
        }
        case 'ignore-case': ignoreCase = true; break;
        case 'invert-match': invert = true; break;
        case 'line-number': lineNumbers = true; break;
        case 'count': countOnly = true; break;
        case 'files-with-matches': filesWithMatches = true; break;
        case 'recursive': recursive = true; break;
        case 'word-regexp': wordMatch = true; break;
        case 'quiet':
        case 'silent': quiet = true; break;
        case 'only-matching': onlyMatching = true; break;
        case 'no-messages': silent = true; break;
        case 'with-filename': withName = true; break;
        case 'no-filename': withName = false; break;
        case 'max-count': maxCount = Number(takeValue()); break;
        case 'regexp': pattern = takeValue() ?? ''; break;
        case 'color':
        case 'colour': break;
        // -P (PCRE) は JavaScript の正規表現で動かす。後読み (?<=…) や \d はそのまま通る (HashiCorp の手順の grep -oP)
        case 'extended-regexp':
        case 'perl-regexp': mode = 'ere'; break;
        case 'basic-regexp': mode = 'bre'; break;
        case 'fixed-strings': mode = 'fixed'; break;
        default:
          ctx.stderr.write(`grep: unrecognized option '${arg}'\n`);
          return 2;
      }
      i++;
      continue;
    }

    if (arg.startsWith('-') && arg.length > 1 && arg[1] !== '-') {
      for (let j = 1; j < arg.length; j++) {
        switch (arg[j]) {
          case 'i': ignoreCase = true; break;
          case 'v': invert = true; break;
          case 'n': lineNumbers = true; break;
          case 'c': countOnly = true; break;
          case 'l': filesWithMatches = true; break;
          case 'r': recursive = true; break;
          case 'R': recursive = true; break;
          case 'E':
          case 'P': mode = 'ere'; break;
          case 'G': mode = 'bre'; break;
          case 'F': mode = 'fixed'; break;
          case 'w': wordMatch = true; break;
          case 'q': quiet = true; break;
          case 'o': onlyMatching = true; break;
          case 's': silent = true; break;
          case 'H': withName = true; break;
          case 'h': withName = false; break;
          case 'm':
          case 'e': {
            // 値は残りの文字か次の引数 (-m1、-e PATTERN)
            const v = arg.slice(j + 1) || args[++i] || '';
            if (arg[j] === 'm') maxCount = Number(v);
            else pattern = v;
            j = arg.length;
            break;
          }
        }
      }
      i++;
    } else if (!pattern) {
      pattern = arg;
      i++;
    } else {
      break;
    }
  }

  while (i < args.length) {
    files.push(args[i++]);
  }

  if (!pattern) {
    ctx.stderr.write('grep: missing pattern\n');
    return 2;
  }

  let regexPattern =
    mode === 'fixed' ? escapeLiteral(pattern) : mode === 'bre' ? breToJs(pattern) : pattern;
  if (wordMatch) {
    regexPattern = `\\b${regexPattern}\\b`;
  }

  let regex: RegExp;
  try {
    regex = new RegExp(regexPattern, ignoreCase ? 'i' : '');
  } catch {
    ctx.stderr.write(`grep: invalid regex: ${pattern}\n`);
    return 2;
  }

  let matched = false;
  const multiFile = withName ?? (files.length > 1 || recursive);

  /** --include / --exclude, matched against the basename as GNU grep does. */
  function fileIsSearchable(path: string): boolean {
    const name = basename(path);
    if (excludeGlobs.some((re) => re.test(name))) return false;
    if (includeGlobs.length && !includeGlobs.some((re) => re.test(name))) return false;
    return true;
  }

  async function grepLines(lines: string[], fileName: string | null): Promise<void> {
    let count = 0;
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      if (count >= maxCount) break;
      const matches = regex.test(line);
      if (matches !== invert) {
        matched = true;
        count++;
        if (quiet) return;
        if (filesWithMatches) {
          if (fileName) ctx.stdout.write(fileName + '\n');
          return;
        }
        if (!countOnly) {
          let head = '';
          if (multiFile && fileName) head += fileName + ':';
          if (lineNumbers) head += (idx + 1) + ':';
          if (onlyMatching && !invert) {
            const g = new RegExp(regex.source, regex.flags + 'g');
            for (const m of line.matchAll(g)) if (m[0]) ctx.stdout.write(head + m[0] + '\n');
          } else ctx.stdout.write(head + line + '\n');
        }
      }
    }
    if (countOnly && !quiet) {
      let output = '';
      if (multiFile && fileName) output += fileName + ':';
      output += count + '\n';
      ctx.stdout.write(output);
    }
  }

  function walkDir(dirPath: string): string[] {
    const result: string[] = [];
    try {
      const entries = ctx.vfs.readdir(dirPath);
      for (const entry of entries) {
        const fullPath = dirPath === '/' ? '/' + entry.name : dirPath + '/' + entry.name;
        if (entry.type === 'file') {
          result.push(fullPath);
        } else if (entry.type === 'directory') {
          // Pruned during the walk, not filtered afterwards: --exclude-dir exists to avoid
          // descending into node_modules, and filtering later would still read every file in it.
          if (excludeDirGlobs.some((re) => re.test(entry.name))) continue;
          result.push(...walkDir(fullPath));
        }
      }
    } catch {
      // skip inaccessible dirs
    }
    return result;
  }

  if (files.length === 0) {
    if (ctx.stdin) {
      const content = await ctx.stdin.readAll();
      const lines = content === '' ? [] : content.replace(/\n$/, '').split('\n');
      await grepLines(lines, '(standard input)');
    } else {
      ctx.stderr.write('grep: missing file operand\n');
      return 2;
    }
  } else {
    for (const file of files) {
      const path = resolve(ctx.cwd, file);
      try {
        const stat = ctx.vfs.stat(path);
        if (stat.type === 'directory') {
          if (recursive) {
            const dirFiles = walkDir(path);
            for (const f of dirFiles) {
              try {
                if (!fileIsSearchable(f)) {
                  continue;
                }
                if (isBinaryMime(getMimeType(f))) {
                  continue;
                }
                const content = ctx.vfs.readFileString(f);
                const lines = content.replace(/\n$/, '').split('\n');
                await grepLines(lines, f);
              } catch {
                // skip unreadable files
              }
            }
          } else {
            ctx.stderr.write(`grep: ${file}: Is a directory\n`);
          }
          continue;
        }
        if (!fileIsSearchable(path)) {
          continue;
        }
        if (isBinaryMime(getMimeType(path))) {
          ctx.stderr.write(`grep: ${file}: binary file, skipping\n`);
          continue;
        }
        const content = ctx.vfs.readFileString(path);
        const lines = content.replace(/\n$/, '').split('\n');
        await grepLines(lines, multiFile ? file : null);
      } catch (e) {
        if (e instanceof VFSError) {
          if (!silent) ctx.stderr.write(`grep: ${file}: ${e.message}\n`);
          failed = true;
        } else {
          throw e;
        }
      }
    }
  }

  if (failed && !(quiet && matched)) return 2;
  return matched ? 0 : 1;
};

export default command;
