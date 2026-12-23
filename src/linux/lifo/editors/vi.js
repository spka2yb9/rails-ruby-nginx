/* lifo-pkg-vi 0.1.4 (MIT, Sanket Sahu). See ../LICENSE.
   配布された JavaScript に、検索順の修正と仮想シェルへの接続を適用した。 */
import { resolve as L } from '../utils/path.js';
import { VFSError as P } from '../kernel/vfs/index.js';
const m = "\x1B[", S = `${m}2J`, E = `${m}H`, U = `${m}?25l`, x = `${m}?25h`, N = `${m}2K`;
function R(e, o) {
  return `${m}${e + 1};${o + 1}H`;
}
function D(e) {
  if (e === "\r" || e === `
`) return { type: "enter" };
  if (e === "" || e === "\b") return { type: "backspace" };
  if (e === "	") return { type: "tab" };
  if (e === "") return { type: "ctrl-d" };
  if (e === "") return { type: "ctrl-u" };
  if (e === "") return { type: "ctrl-r" };
  if (e === "") return { type: "ctrl-c" };
  if (e === "\x1B") return { type: "escape" };
  if (e.startsWith("\x1B[")) {
    const o = e.slice(2);
    return o === "A" ? { type: "up" } : o === "B" ? { type: "down" } : o === "C" ? { type: "right" } : o === "D" ? { type: "left" } : o === "H" || o === "1~" || o === "7~" ? { type: "home" } : o === "F" || o === "4~" || o === "8~" ? { type: "end" } : o === "3~" ? { type: "delete" } : o === "5~" ? { type: "pageup" } : o === "6~" ? { type: "pagedown" } : { type: "unknown" };
  }
  return e.length >= 1 && e.charCodeAt(0) >= 32 ? { type: "char", char: e } : { type: "unknown" };
}
function K(e, o) {
  try {
    const t = new TextDecoder().decode(e.vfs.readFile(o)).split(`
`);
    return t.length > 1 && t[t.length - 1] === "" && t.pop(), { lines: t.length ? t : [""], isNew: !1 };
  } catch (r) {
    if (r instanceof P && r.code === "ENOENT") return { lines: [""], isNew: !0 };
    throw r;
  }
}
function W(e, o, r) {
  const t = r.join(`
`) + `
`;
  return e.vfs.writeFile(o, t), t.length;
}
function $(e) {
  return { lines: e.lines.slice(), cursorRow: e.cursorRow, cursorCol: e.cursorCol };
}
function f(e) {
  e.undo.push($(e)), e.undo.length > 200 && e.undo.shift(), e.redo = [];
}
function F(e, o) {
  e.lines = o.lines.slice(), e.cursorRow = Math.min(o.cursorRow, e.lines.length - 1), e.cursorCol = o.cursorCol, d(e, !1);
}
function u(e) {
  return e.lines[e.cursorRow] ?? "";
}
function d(e, o) {
  e.cursorRow < 0 && (e.cursorRow = 0), e.cursorRow > e.lines.length - 1 && (e.cursorRow = e.lines.length - 1);
  const r = u(e).length, t = o ? r : Math.max(0, r - 1);
  e.cursorCol > t && (e.cursorCol = t), e.cursorCol < 0 && (e.cursorCol = 0);
}
const B = (e) => /\w/.test(e);
function O(e) {
  let { cursorRow: o, cursorCol: r } = e;
  const t = () => e.lines[o] ?? "", n = (c) => c === void 0 || c === "" ? 0 : /\s/.test(c) ? 1 : B(c) ? 2 : 3, l = n(t()[r]);
  for (; r < t().length && n(t()[r]) === l && l !== 1; ) r++;
  for (; ; ) {
    if (r >= t().length)
      if (o < e.lines.length - 1)
        o++, r = 0;
      else break;
    if (n(t()[r]) === 1) r++;
    else break;
  }
  e.cursorRow = o, e.cursorCol = r;
}
function H(e) {
  let { cursorRow: o, cursorCol: r } = e;
  const t = () => e.lines[o] ?? "", n = (c) => c !== void 0 && !/\s/.test(c);
  for (r--; o > 0 || r >= 0; ) {
    if (r < 0) {
      if (o === 0) {
        r = 0;
        break;
      }
      o--, r = t().length - 1;
      continue;
    }
    if (n(t()[r])) break;
    r--;
  }
  const l = (c) => B(c) ? 2 : 3;
  if (r >= 0 && n(t()[r])) {
    const c = l(t()[r]);
    for (; r > 0 && n(t()[r - 1]) && l(t()[r - 1]) === c; ) r--;
  }
  e.cursorRow = o, e.cursorCol = Math.max(0, r);
}
function T(e) {
  let { cursorRow: o, cursorCol: r } = e;
  const t = () => e.lines[o] ?? "";
  for (r++; o < e.lines.length; ) {
    if (r >= t().length) {
      if (o === e.lines.length - 1) {
        r = t().length - 1;
        break;
      }
      o++, r = 0;
      continue;
    }
    if (/\s/.test(t()[r])) {
      r++;
      continue;
    }
    break;
  }
  const n = (c) => c !== void 0 && !/\s/.test(c), l = (c) => B(c) ? 2 : 3;
  if (r < t().length && n(t()[r])) {
    const c = l(t()[r]);
    for (; r < t().length - 1 && n(t()[r + 1]) && l(t()[r + 1]) === c; ) r++;
  }
  e.cursorRow = o, e.cursorCol = Math.max(0, r);
}
function h(e) {
  const o = e.match(/\S/);
  return o ? o.index : 0;
}
function j(e) {
  const o = e.rows - 1;
  e.cursorRow < e.scrollRow && (e.scrollRow = e.cursorRow), e.cursorRow >= e.scrollRow + o && (e.scrollRow = e.cursorRow - o + 1), e.cursorCol < e.scrollCol && (e.scrollCol = e.cursorCol), e.cursorCol >= e.scrollCol + e.cols && (e.scrollCol = e.cursorCol - e.cols + 1);
}
function q(e, o) {
  const r = e.rows - 1;
  let t = U;
  for (let n = 0; n < r; n++) {
    const l = e.scrollRow + n;
    t += R(n, 0) + N, l < e.lines.length ? t += e.lines[l].slice(e.scrollCol, e.scrollCol + e.cols) : t += "~";
  }
  if (t += R(e.rows - 1, 0) + N, e.mode === "command")
    t += ":" + e.promptBuf;
  else if (e.mode === "search")
    t += "/" + e.promptBuf;
  else {
    const n = e.mode === "insert" ? "-- INSERT --" : e.statusMsg || "", c = `${e.filePath.split("/").pop() || "[No Name]"}${e.modified ? " [+]" : ""}  ${e.cursorRow + 1},${e.cursorCol + 1}`, a = Math.max(1, e.cols - n.length - c.length);
    t += n + " ".repeat(a) + c;
  }
  e.mode === "command" || e.mode === "search" ? t += R(e.rows - 1, e.promptBuf.length + 1) : t += R(e.cursorRow - e.scrollRow, e.cursorCol - e.scrollCol), t += x, o.write(t);
}
function g(e) {
  const o = u(e);
  o.length && (f(e), e.register = { lines: [o[e.cursorCol] ?? ""], linewise: !1 }, e.lines[e.cursorRow] = o.slice(0, e.cursorCol) + o.slice(e.cursorCol + 1), e.modified = !0, d(e, !1));
}
function _(e, o) {
  f(e);
  const r = Math.min(e.lines.length, e.cursorRow + o);
  e.register = { lines: e.lines.slice(e.cursorRow, r), linewise: !0 }, e.lines.splice(e.cursorRow, r - e.cursorRow), e.lines.length === 0 && (e.lines = [""]), e.cursorRow > e.lines.length - 1 && (e.cursorRow = e.lines.length - 1), e.cursorCol = h(u(e)), e.modified = !0;
}
function v(e) {
  const o = u(e);
  f(e), e.register = { lines: [o.slice(e.cursorCol)], linewise: !1 }, e.lines[e.cursorRow] = o.slice(0, e.cursorCol), e.modified = !0, d(e, !1);
}
function V(e, o) {
  const r = e.cursorRow, t = e.cursorCol;
  o(e);
  const n = e.cursorRow, l = e.cursorCol;
  e.cursorRow = r, f(e);
  const c = e.lines[r];
  if (n === r) {
    const a = Math.min(t, l), w = Math.max(t, l);
    e.register = { lines: [c.slice(a, w)], linewise: !1 }, e.lines[r] = c.slice(0, a) + c.slice(w), e.cursorCol = a;
  } else
    e.register = { lines: [c.slice(t)], linewise: !1 }, e.lines[r] = c.slice(0, t), e.cursorCol = t;
  e.modified = !0, d(e, !1);
}
function I(e, o) {
  if (e.register.lines.length) {
    if (f(e), e.register.linewise) {
      const r = o ? e.cursorRow + 1 : e.cursorRow;
      e.lines.splice(r, 0, ...e.register.lines), e.cursorRow = r, e.cursorCol = h(u(e));
    } else {
      const r = u(e), t = e.register.lines.join(`
`), n = o ? Math.min(r.length, e.cursorCol + 1) : e.cursorCol;
      e.lines[e.cursorRow] = r.slice(0, n) + t + r.slice(n), e.cursorCol = n + t.length - 1;
    }
    e.modified = !0;
  }
}
function G(e, o) {
  const r = Math.min(e.lines.length, e.cursorRow + o);
  e.register = { lines: e.lines.slice(e.cursorRow, r), linewise: !0 }, e.statusMsg = `${r - e.cursorRow} line(s) yanked`;
}
function k(e, o) {
  f(e);
  const r = o ? e.cursorRow + 1 : e.cursorRow;
  e.lines.splice(r, 0, ""), e.cursorRow = r, e.cursorCol = 0, e.mode = "insert", e.modified = !0;
}
function M(e, o) {
  const r = u(e);
  e.lines[e.cursorRow] = r.slice(0, e.cursorCol) + o + r.slice(e.cursorCol), e.cursorCol += o.length, e.modified = !0;
}
function A(e) {
  const o = u(e), r = o.slice(e.cursorCol);
  e.lines[e.cursorRow] = o.slice(0, e.cursorCol), e.lines.splice(e.cursorRow + 1, 0, r), e.cursorRow++, e.cursorCol = 0, e.modified = !0;
}
function J(e) {
  if (e.cursorCol > 0) {
    const o = u(e);
    e.lines[e.cursorRow] = o.slice(0, e.cursorCol - 1) + o.slice(e.cursorCol), e.cursorCol--;
  } else if (e.cursorRow > 0) {
    const o = e.lines[e.cursorRow - 1];
    e.cursorCol = o.length, e.lines[e.cursorRow - 1] = o + u(e), e.lines.splice(e.cursorRow, 1), e.cursorRow--;
  }
  e.modified = !0;
}
function y(e, o, r = !0) {
  if (!o) return !1;
  e.lastSearch = o;
  const t = e.lines.length;
  for (let n = 0; n <= t; n++) {
    const l = ((e.cursorRow + (r ? n : -n)) % t + t) % t;
    const c = n > 0 ? (r ? e.lines[l].indexOf(o) : e.lines[l].lastIndexOf(o)) : r ? e.lines[l].indexOf(o, e.cursorCol + 1) : e.cursorCol > 0 ? e.lines[l].lastIndexOf(o, e.cursorCol - 1) : -1;
    if (c >= 0)
      return e.cursorRow = l, e.cursorCol = c, !0;
  }
  return e.statusMsg = `E486: Pattern not found: ${o}`, !1;
}
function X(e, o) {
  e.statusMsg = "";
  const r = Math.max(1, parseInt(e.count || "1", 10));
  if (e.pending === "r") {
    if (e.pending = null, e.count = "", o.type === "char" && o.char) {
      const n = u(e);
      n.length && (f(e), e.lines[e.cursorRow] = n.slice(0, e.cursorCol) + o.char + n.slice(e.cursorCol + 1), e.modified = !0);
    }
    return;
  }
  if (o.type !== "char") {
    switch (e.pending = null, e.count = "", o.type) {
      case "left":
        e.cursorCol -= r;
        break;
      case "right":
        e.cursorCol += r;
        break;
      case "up":
        e.cursorRow -= r, e.cursorCol = Math.min(e.preferredCol, Math.max(0, u(e).length - 1));
        break;
      case "down":
        e.cursorRow += r, e.cursorCol = Math.min(e.preferredCol, Math.max(0, u(e).length - 1));
        break;
      case "home":
        e.cursorCol = 0;
        break;
      case "end":
        e.cursorCol = Math.max(0, u(e).length - 1);
        break;
      case "pageup":
      case "ctrl-u":
        e.cursorRow -= Math.floor(e.rows / 2);
        break;
      case "pagedown":
      case "ctrl-d":
        e.cursorRow += Math.floor(e.rows / 2);
        break;
      case "delete":
        g(e);
        break;
      case "backspace":
        e.cursorCol -= 1;
        break;
      case "enter":
        e.cursorRow += 1, e.cursorCol = h(u(e));
        break;
    }
    d(e, !1), e.preferredCol = e.cursorCol;
    return;
  }
  const t = o.char;
  if (/[0-9]/.test(t) && !(t === "0" && !e.count)) {
    e.count += t;
    return;
  }
  if (e.pending) {
    const n = e.pending;
    e.pending = null;
    const l = r;
    if (e.count = "", n === "g") {
      t === "g" && (e.cursorRow = 0, e.cursorCol = h(u(e)));
      return;
    }
    if (n === "d" && t === "d" || n === "c" && t === "c" || n === "y" && t === "y") {
      n === "y" ? G(e, l) : (_(e, l), n === "c" && k(e, !1));
      return;
    }
    const c = z(t);
    if (c) {
      if (n === "y")
        return;
      for (let a = 0; a < l; a++) V(e, c);
      n === "c" && (e.mode = "insert");
    }
    return;
  }
  switch (e.count = "", t) {
    // motions
    case "h":
      e.cursorCol -= r;
      break;
    case "l":
    case " ":
      e.cursorCol += r;
      break;
    case "k":
      e.cursorRow -= r, e.cursorCol = Math.min(e.preferredCol, Math.max(0, u(e).length - 1));
      break;
    case "j":
      e.cursorRow += r, e.cursorCol = Math.min(e.preferredCol, Math.max(0, u(e).length - 1));
      break;
    case "w":
      for (let n = 0; n < r; n++) O(e);
      break;
    case "b":
      for (let n = 0; n < r; n++) H(e);
      break;
    case "e":
      for (let n = 0; n < r; n++) T(e);
      break;
    case "0":
      e.cursorCol = 0;
      break;
    case "^":
      e.cursorCol = h(u(e));
      break;
    case "$":
      e.cursorCol = Math.max(0, u(e).length - 1);
      break;
    case "G":
      e.cursorRow = e.count === "" && r === 1 ? e.lines.length - 1 : Math.min(e.lines.length - 1, r - 1), e.cursorCol = h(u(e));
      break;
    case "g":
      e.pending = "g";
      return;
    // enter insert
    case "i":
      f(e), e.mode = "insert";
      break;
    case "a":
      f(e), e.mode = "insert", e.cursorCol = Math.min(u(e).length, e.cursorCol + 1);
      break;
    case "I":
      f(e), e.mode = "insert", e.cursorCol = h(u(e));
      break;
    case "A":
      f(e), e.mode = "insert", e.cursorCol = u(e).length;
      break;
    case "o":
      k(e, !0);
      break;
    case "O":
      k(e, !1);
      break;
    // edits
    case "x":
      for (let n = 0; n < r; n++) g(e);
      break;
    case "X":
      for (let n = 0; n < r; n++)
        e.cursorCol > 0 && (e.cursorCol--, g(e));
      break;
    case "s":
      g(e), e.mode = "insert";
      break;
    case "D":
      v(e);
      break;
    case "C":
      v(e), e.mode = "insert", e.cursorCol = u(e).length;
      break;
    case "d":
      e.pending = "d", e.count = String(r === 1 ? "" : r);
      return;
    case "c":
      e.pending = "c", e.count = String(r === 1 ? "" : r);
      return;
    case "y":
      e.pending = "y", e.count = String(r === 1 ? "" : r);
      return;
    case "r":
      e.pending = "r";
      return;
    case "p":
      for (let n = 0; n < r; n++) I(e, !0);
      break;
    case "P":
      for (let n = 0; n < r; n++) I(e, !1);
      break;
    case "u":
      for (let n = 0; n < r; n++) {
        const l = e.undo.pop();
        l ? (e.redo.push($(e)), F(e, l), e.modified = !0) : e.statusMsg = "Already at oldest change";
      }
      break;
    case "n":
      y(e, e.lastSearch, !0);
      break;
    case "N":
      y(e, e.lastSearch, !1);
      break;
    case "/":
      e.mode = "search", e.promptBuf = "";
      return;
    case ":":
      e.mode = "command", e.promptBuf = "";
      return;
  }
  d(e, e.mode === "insert"), e.preferredCol = e.cursorCol;
}
function z(e) {
  switch (e) {
    case "w":
      return O;
    case "e":
      return (o) => {
        T(o), o.cursorCol++;
      };
    // dw/de are exclusive-ish; include the end char
    case "b":
      return H;
    case "$":
      return (o) => {
        o.cursorCol = u(o).length;
      };
    case "0":
      return (o) => {
        o.cursorCol = 0;
      };
    default:
      return null;
  }
}
function Q(e, o) {
  switch (o.type) {
    case "escape":
      e.mode = "normal", e.cursorCol = Math.max(0, e.cursorCol - 1), d(e, !1);
      break;
    case "enter":
      A(e);
      break;
    case "backspace":
      J(e);
      break;
    case "delete":
      g(e);
      break;
    case "tab":
      M(e, "  ");
      break;
    case "left":
      e.cursorCol = Math.max(0, e.cursorCol - 1);
      break;
    case "right":
      e.cursorCol = Math.min(u(e).length, e.cursorCol + 1);
      break;
    case "up":
      e.cursorRow = Math.max(0, e.cursorRow - 1), d(e, !0);
      break;
    case "down":
      e.cursorRow = Math.min(e.lines.length - 1, e.cursorRow + 1), d(e, !0);
      break;
    case "home":
      e.cursorCol = 0;
      break;
    case "end":
      e.cursorCol = u(e).length;
      break;
    case "char":
      o.char && M(e, o.char);
      break;
  }
  e.preferredCol = e.cursorCol;
}
function Y(e, o) {
  const r = e.promptBuf.trim();
  e.mode = "normal", e.promptBuf = "";
  const t = r.match(/^(wq!|wq|w!|q!|x|w|q)\s*(.*)$/);
  if (!t)
    return /^\d+$/.test(r) ? (e.cursorRow = Math.min(e.lines.length - 1, parseInt(r, 10) - 1), e.cursorCol = h(u(e)), !1) : (e.statusMsg = `E492: Not an editor command: ${r}`, !1);
  const [, n, l] = t, c = () => {
    const a = l ? L(o.cwd, l) : e.filePath, w = W(o, a, e.lines);
    e.filePath = a, e.modified = !1, e.statusMsg = `"${a.split("/").pop()}" ${e.lines.length}L, ${w}B written`;
  };
  try {
    if (n === "w" || n === "w!")
      return c(), !1;
    if (n === "q")
      return e.modified ? (e.statusMsg = "E37: No write since last change (add ! to override)", !1) : "quit";
    if (n === "q!") return "quit";
    if (n === "wq" || n === "x" || n === "wq!")
      return c(), "quit";
  } catch (a) {
    e.statusMsg = `E212: Can't open file for writing: ${a instanceof Error ? a.message : String(a)}`;
  }
  return !1;
}
const re = async (e) => {
  var n, l, c;
  if (e.args.length === 0)
    return e.stderr.write(`Usage: vi <filename>
`), 1;
  const o = L(e.cwd, e.args[0]), r = parseInt(e.env.LINES || "24", 10), t = parseInt(e.env.COLUMNS || "80", 10);
  (n = e.setRawMode) == null || n.call(e, !0);
  try {
    const { lines: a, isNew: w } = K(e, o), i = {
      lines: a,
      modified: !1,
      filePath: o,
      isNewFile: w,
      cursorRow: 0,
      cursorCol: 0,
      preferredCol: 0,
      scrollRow: 0,
      scrollCol: 0,
      rows: r,
      cols: t,
      mode: "normal",
      pending: null,
      count: "",
      promptBuf: "",
      register: { lines: [], linewise: !1 },
      undo: [],
      redo: [],
      lastSearch: "",
      statusMsg: w ? `"${o.split("/").pop()}" [New]` : `"${o.split("/").pop()}" ${a.length}L`
    };
    e.stdout.write(S + E), q(i, e.stdout);
    let b = !1;
    for (; !b; ) {
      const p = await ((l = e.stdin) == null ? void 0 : l.read());
      if (p == null) break;
      if (p.startsWith("\x1B") || p.length === 1) {
        const s = D(p);
        if (i.mode === "normal")
          if (s.type === "ctrl-c")
            i.statusMsg = "Type :q! and press Enter to quit";
          else if (s.type === "ctrl-r") {
            const C = i.redo.pop();
            C && (i.undo.push($(i)), F(i, C));
          } else X(i, s);
        else if (i.mode === "insert")
          Q(i, s);
        else if (i.mode === "command" || i.mode === "search")
          if (s.type === "escape")
            i.mode = "normal", i.promptBuf = "";
          else if (s.type === "backspace")
            i.promptBuf ? i.promptBuf = i.promptBuf.slice(0, -1) : i.mode = "normal";
          else if (s.type === "enter")
            if (i.mode === "command")
              Y(i, e) === "quit" && (b = !0);
            else {
              const C = i.promptBuf;
              i.mode = "normal", i.promptBuf = "", y(i, C, !0);
            }
          else s.type === "char" && s.char && (i.promptBuf += s.char);
      } else if (i.mode === "insert")
        for (const s of p)
          s === "\r" || s === `
` ? A(i) : s.charCodeAt(0) >= 32 && M(i, s);
      if (b) break;
      j(i), q(i, e.stdout);
    }
    e.stdout.write(S + E + x);
  } finally {
    (c = e.setRawMode) == null || c.call(e, !1);
  }
  return 0;
};
export {
  re as default
};
