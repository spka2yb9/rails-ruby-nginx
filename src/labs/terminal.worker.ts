import { createLab } from './terminal'
import { createPuma } from './puma'
import { createService } from './service'
import { createVisit, type VisitJob } from './visit'
import type { Job, Scenario } from './deploy'
let lab: Awaited<ReturnType<typeof createLab>>
let visit: Awaited<ReturnType<typeof createVisit | typeof createPuma | typeof createService>>
self.onmessage = async ({ data }: MessageEvent<Job | { setup: Scenario } | VisitJob>) => {
  try {
    if ('visit' in data) {
      if (data.visit === 'start') {
        if (data.mode === 'service') visit = await createService(data.checkpoint)
        else if (data.mode === 'puma') visit = await createPuma()
        else visit = await createVisit((page) => self.postMessage({ page }))
        self.postMessage(visit.snapshot())
      } else if (data.visit === 'change') {
        if ('change' in visit) self.postMessage(visit.change(data.action))
      } else if (data.visit === 'launch') {
        if ('start' in visit) self.postMessage(visit.start())
      } else if (data.visit === 'key') {
        if ('key' in visit) visit.key(data.key)
      } else self.postMessage(await visit.run(data.command))
      return
    }
    if ('setup' in data) {
      lab = await createLab(data.setup)
      self.postMessage(lab.snapshot())
    } else self.postMessage(await lab.run(data))
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
