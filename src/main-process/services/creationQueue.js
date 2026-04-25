const MAX_FINISHED_JOBS = 50

export class CreationQueue {
  constructor({ runJob, onChange } = {}) {
    this.runJob = runJob
    this.onChange = onChange
    this.jobs = []
    this.running = false
    this.nextId = 1
  }

  enqueue(payload = {}) {
    const now = new Date().toISOString()
    const toolKey = String(payload.toolKey || '').trim()

    if (!toolKey) {
      throw new Error('A creation tool is required.')
    }

    const job = {
      id: this.nextId,
      toolKey,
      memoryId: payload.memoryId ?? null,
      status: 'queued',
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      result: null,
      error: null
    }

    this.nextId += 1
    this.jobs.unshift(job)
    this.trimFinishedJobs()
    this.notify()
    this.runNext()

    return this.list()
  }

  list() {
    return this.jobs.map(serializeJob)
  }

  clear() {
    this.jobs = this.jobs.filter((job) => job.status === 'running')
    this.notify()

    return this.list()
  }

  async runNext() {
    if (this.running) {
      return
    }

    const job = [...this.jobs].reverse().find((candidate) => candidate.status === 'queued')

    if (!job) {
      return
    }

    this.running = true
    job.status = 'running'
    job.startedAt = new Date().toISOString()
    this.notify()

    try {
      const result = await this.runJob({
        toolKey: job.toolKey,
        memoryId: job.memoryId
      })

      job.status = 'complete'
      job.result = compactCreationResult(result)
    } catch (error) {
      job.status = 'failed'
      job.error = error?.message || 'The creation job failed.'
    } finally {
      job.finishedAt = new Date().toISOString()
      this.running = false
      this.trimFinishedJobs()
      this.notify()
      this.runNext()
    }
  }

  trimFinishedJobs() {
    const finishedJobs = this.jobs.filter((job) => job.status === 'complete' || job.status === 'failed')

    if (finishedJobs.length <= MAX_FINISHED_JOBS) {
      return
    }

    const removableIds = new Set(finishedJobs.slice(MAX_FINISHED_JOBS).map((job) => job.id))
    this.jobs = this.jobs.filter((job) => !removableIds.has(job.id))
  }

  notify() {
    this.onChange?.(this.list())
  }
}

function serializeJob(job) {
  return {
    id: job.id,
    toolKey: job.toolKey,
    memoryId: job.memoryId,
    status: job.status,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    result: job.result,
    error: job.error
  }
}

function compactCreationResult(result) {
  if (!result || typeof result !== 'object') {
    return result ?? null
  }

  const { providerResponse, ...compactResult } = result

  return compactResult
}
