/* 学習者の PC のタイムゾーン (date と ls -l が使う)。ブラウザのタイムゾーンではなく、TZ が無ければ Ubuntu の既定の Etc/UTC。
   TZ=Asia/Tokyo のような地域の名前 (Intl で引く) と、TZ=JST-9 のような POSIX の形が使える。読めない名前は glibc と同じく、
   UTC のまま、名前の頭を略称にする (TZ=Foo/Bar → Foo +0000) */

/** off は UTC からの分 (東京は +540)、abbr は %Z の略称 */
export function zoneAt(tz: string | undefined, t: number): { off: number; abbr: string } {
  const name = (tz ?? '').replace(/^:/, '');
  if (!name || /^(Etc\/)?(UTC|UCT|GMT)0?$/.test(name)) return { off: 0, abbr: 'UTC' };
  const posix = /^([A-Za-z]{3,})([+-]?)(\d{1,2})(?::(\d{2}))?$/.exec(name);
  if (posix) return { off: (posix[2] === '-' ? 1 : -1) * (Number(posix[3]) * 60 + Number(posix[4] ?? 0)), abbr: posix[1] };
  try {
    const part = (style: 'short' | 'shortOffset') =>
      new Intl.DateTimeFormat('en-US', { timeZone: name, timeZoneName: style }).formatToParts(t).find((p) => p.type === 'timeZoneName')!.value;
    const m = /^GMT(?:([+-])(\d+)(?::(\d{2}))?)?$/.exec(part('shortOffset'))!;
    const off = m[1] ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
    // en-US の略称は東京を GMT+9 と書く。glibc の略称 (JST) に寄せる。ほかの略称の無いところは glibc と同じく +05 のように書く
    const short = part('short');
    const abbr = /^[A-Z]{3,4}$/.test(short) ? short : off === 540 ? 'JST' : `${off < 0 ? '-' : '+'}${String(Math.floor(Math.abs(off) / 60)).padStart(2, '0')}`;
    return { off, abbr };
  } catch {
    return { off: 0, abbr: name.split(/[/:]/)[0] };
  }
}

/** t をそのタイムゾーンの壁時計に直した Date (UTC の getter で読む) */
export const wallClock = (tz: string | undefined, t: number) => new Date(t + zoneAt(tz, t).off * 60_000);
