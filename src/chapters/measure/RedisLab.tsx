import { DatabaseZap } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { Verdicts } from '../waiting/parts'
import { describeRedis, memoryRows, moveRows, redisViews, type RedisView } from '../../labs/measure/redis'

export function RedisLab({ view, select }: { view: RedisView; select: (v: RedisView) => void }) {
  return (
    <Lab
      title="Redisに入っているジョブを調べる"
      icon={DatabaseZap}
      badge="実行記録"
      options={<Choice label="試すこと" options={redisViews} value={view} onChange={select} />}
      tone={view === 'ordered' ? 'good' : 'bad'}
      result={describeRedis[view]}
    >
      {view === 'memory' ? (
        <Rows
          label="メモリの上限まで値を保存した結果"
          columns={['maxmemory-policy', '残ったジョブ（追加したのは10件）', 'キャッシュの保存', '新しいジョブの追加']}
          rows={memoryRows}
        />
      ) : (
        <Verdicts
          label="新しいRedisに切り替えてから30秒間の結果"
          columns={['ジョブの種類', '入れた数', '前のRedisに残った数', '実行した結果']}
          rows={moveRows(view)}
        />
      )}
    </Lab>
  )
}
