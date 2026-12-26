import records from '../../examples/id_limit/records.json'

/** 第43章と第83章　Rails 5.0の書き方で作ったテーブルを、今の書き方で参照する、使い切る、変える。 */
export const idData = records

const shown = (error: { class: string; message: string }, breaks: [string, string][] = []) =>
  breaks.reduce((text, [from, to]) => text.replace(from, to), `${error.class}\n  ${error.message.split('\n')[0]}`)

export const mismatch = shown(records.mismatch, [
  ['`events`, which', '`events`,\n  which'],
  ['column on', 'column\n  on'],
])
export const orphan = shown(records.orphan, [
  [' (`rails_lab_recording`.`…`, ', '\n  (…, '],
  [' REFERENCES', '\n  REFERENCES'],
])
export const outOfRange = shown(records.stale)
