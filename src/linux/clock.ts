/* 仮想Linuxの時計
   ------------------------------------------------------------------
   講座の回では本物の時計のまま。実践運用コースでは、シナリオの時刻に止めておき、
   操作やイベントに合わせて進める（読書の時間では進まない）。
   src/linux の中で「今」が要るところは Date.now() ではなくこれを使う。 */
let frozen: number | null = null;

export const now = (): number => frozen ?? Date.now();

/* 時計を ms に止める。null で本物の時計に戻す */
export function setClock(ms: number | null): void { frozen = ms; }

/* 止めた時計を進める（止めていなければ何もしない） */
export function advanceClock(ms: number): void { if (frozen !== null) frozen += ms; }

export const clockFrozen = () => frozen !== null;
