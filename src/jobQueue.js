export class JobQueue {
  constructor({ maxAttempts = 3 } = {}) {
    this.maxAttempts = maxAttempts;
    this.handler = null;
    this.jobs = new Map();
    this.pending = [];
    this.nextId = 1;
    this.scheduled = false;
    this.running = false;
    this.waiters = [];
  }

  enqueue(payload) {
    const id = `job_${this.nextId++}`;
    const job = { id, payload, status: "pending", attempts: 0, error: null };
    this.jobs.set(id, job);
    this.pending.push(job);
    this.schedule();
    return id;
  }

  setHandler(fn) {
    this.handler = fn;
    this.schedule();
  }

  getJob(id) {
    return this.jobs.get(id) ?? null;
  }

  drain() {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  isIdle() {
    if (this.running) return false;
    if (!this.handler) return true;
    return this.pending.length === 0 && !this.scheduled;
  }

  schedule() {
    if (!this.handler || this.scheduled || this.running || this.pending.length === 0) return;
    this.scheduled = true;
    setImmediate(() => {
      this.scheduled = false;
      this.run();
    });
  }

  async run() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.handler && this.pending.length > 0) {
        const job = this.pending.shift();
        job.status = "running";
        job.attempts += 1;
        try {
          await this.handler(job.payload, job);
          job.status = "done";
          job.error = null;
        } catch (err) {
          job.error = err;
          if (job.attempts >= this.maxAttempts) {
            job.status = "failed";
          } else {
            job.status = "pending";
            this.pending.unshift(job);
          }
        }
      }
    } finally {
      this.running = false;
      this.notify();
    }
  }

  notify() {
    if (!this.isIdle()) return;
    const waiters = this.waiters;
    this.waiters = [];
    for (const resolve of waiters) resolve();
  }
}
