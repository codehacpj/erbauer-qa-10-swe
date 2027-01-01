export class JobQueue {
  constructor({ maxAttempts = 3 } = {}) {
    this.maxAttempts = maxAttempts;
    this.handlers = new Map();
    this.jobs = new Map();
    this.pending = [];
    this.nextId = 1;
  }

  register(type, handler) {
    this.handlers.set(type, handler);
  }

  enqueue(type, payload) {
    const id = `job_${this.nextId++}`;
    const job = { id, type, payload, status: "queued", attempts: 0, error: null };
    this.jobs.set(id, job);
    this.pending.push(job);
    return id;
  }

  getJob(id) {
    return this.jobs.get(id) || null;
  }

  async processNext() {
    const job = this.pending.shift();
    if (!job) return null;
    const handler = this.handlers.get(job.type);
    job.status = "running";
    job.attempts += 1;
    try {
      if (!handler) throw new Error(`No handler registered for job type "${job.type}"`);
      await handler(job.payload);
      job.status = "done";
      job.error = null;
    } catch (err) {
      job.error = err && err.message ? err.message : String(err);
      if (handler && job.attempts < this.maxAttempts) {
        job.status = "queued";
        this.pending.push(job);
      } else {
        job.status = "failed";
      }
    }
    return job;
  }

  async drain() {
    while (await this.processNext()) {
      // keep processing until the queue is empty
    }
  }
}
