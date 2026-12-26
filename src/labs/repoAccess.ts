import record from '../../examples/repo_access/records.json'

const { none } = record.cases
/** web01 がリポジトリを読めず、deploy:check が止まったときの出力の抜粋。長い1行は折り返す。 */
export const denied = [
  ...none.output
    .slice(none.output.findIndex((line) => line.includes('git:check')))
    .filter((line) => /git:check|ls-remote|denied|fatal/.test(line)),
  '（中略）',
  none.aborted[0],
  none.aborted[1].replace('deploy@web01: ', 'deploy@web01:\n'),
  none.tasks,
].join('\n')
