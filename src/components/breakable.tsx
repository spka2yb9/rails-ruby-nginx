/** 幅の狭い欄に出す識別子やパスを、語の途中ではなく、区切りの記号の後で改行できるようにする。 */
export const breakable = (text: string) =>
  text.split(/(?<=::|[._/([])(?=[a-z])/i).flatMap((part, i) => (i ? [<wbr key={i} />, part] : [part]))
