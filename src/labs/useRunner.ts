import { useEffect, useRef, useState } from 'react'
import type { Result, Run } from './run.worker'

export function useRunner(active = true) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>()
  const running = useRef<Worker | null>(null)
  const timer = useRef<number | undefined>(undefined)
  function cancel() {
    running.current?.terminate()
    running.current = null
    window.clearTimeout(timer.current)
  }
  useEffect(
    () => () => {
      cancel()
      setBusy(false)
    },
    [active],
  )
  function finish(data?: Result) {
    cancel()
    setBusy(false)
    setResult(data)
  }
  function run(request: Run, onSuccess?: (result: Result) => void) {
    cancel()
    const worker = new Worker(new URL('./run.worker.ts', import.meta.url), { type: 'module' })
    running.current = worker
    setBusy(true)
    setResult(undefined)
    worker.onmessage = ({ data }: MessageEvent<Result>) => {
      if (running.current !== worker) return
      finish(data)
      if (!data.error) onSuccess?.(data)
    }
    worker.onerror = () => finish({ error: '実行環境を読み込めませんでした。再実行してください。' })
    timer.current = window.setTimeout(
      () => finish({ error: '実行に時間がかかりすぎたため、停止しました。コードの条件を確認してください。' }),
      request.lang === 'Ruby' ? 30000 : 6000,
    )
    worker.postMessage(request)
  }
  return { busy, result, run, finish, setResult }
}
