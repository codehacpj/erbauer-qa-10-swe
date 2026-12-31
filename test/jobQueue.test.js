import test from "node:test";
import assert from "node:assert/strict";
import { JobQueue } from "../src/jobQueue.js";

test("enqueue returns unique sequential ids", () => {
  const queue = new JobQueue();
  const ids = [queue.enqueue({ n: 1 }), queue.enqueue({ n: 2 }), queue.enqueue({ n: 3 })];
  assert.deepEqual(ids, ["job_1", "job_2", "job_3"]);
  assert.equal(new Set(ids).size, 3);
});

test("new jobs are pending with zero attempts", () => {
  const queue = new JobQueue();
  const id = queue.enqueue({ a: 1 });
  assert.deepEqual(queue.getJob(id), {
    id,
    payload: { a: 1 },
    status: "pending",
    attempts: 0,
    error: null,
  });
});

test("job goes pending -> running -> done", async () => {
  const queue = new JobQueue();
  const seen = [];
  let id;
  queue.setHandler(async (payload) => {
    seen.push(queue.getJob(id).status);
    return payload;
  });
  id = queue.enqueue({});
  assert.equal(queue.getJob(id).status, "pending");
  await queue.drain();
  assert.deepEqual(seen, ["running"]);
  const job = queue.getJob(id);
  assert.equal(job.status, "done");
  assert.equal(job.attempts, 1);
  assert.equal(job.error, null);
});

test("failing handler is retried until it succeeds", async () => {
  const queue = new JobQueue();
  let calls = 0;
  queue.setHandler(async () => {
    calls += 1;
    if (calls < 3) throw new Error(`boom ${calls}`);
  });
  const id = queue.enqueue({});
  await queue.drain();
  assert.equal(calls, 3);
  assert.equal(queue.getJob(id).status, "done");
  assert.equal(queue.getJob(id).attempts, 3);
});

test("job fails after maxAttempts and keeps the last error", async () => {
  const queue = new JobQueue({ maxAttempts: 2 });
  let calls = 0;
  queue.setHandler(async () => {
    calls += 1;
    throw new Error(`boom ${calls}`);
  });
  const id = queue.enqueue({});
  await queue.drain();
  const job = queue.getJob(id);
  assert.equal(calls, 2);
  assert.equal(job.status, "failed");
  assert.equal(job.attempts, 2);
  assert.equal(job.error.message, "boom 2");
});

test("default maxAttempts is 3", async () => {
  const queue = new JobQueue();
  let calls = 0;
  queue.setHandler(async () => {
    calls += 1;
    throw new Error("nope");
  });
  queue.enqueue({});
  await queue.drain();
  assert.equal(calls, 3);
});

test("jobs are processed sequentially in order", async () => {
  const queue = new JobQueue();
  const events = [];
  let active = 0;
  let maxActive = 0;
  queue.setHandler(async ({ n }) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    events.push(`start ${n}`);
    await new Promise((resolve) => setTimeout(resolve, 5 - n));
    events.push(`end ${n}`);
    active -= 1;
  });
  queue.enqueue({ n: 1 });
  queue.enqueue({ n: 2 });
  queue.enqueue({ n: 3 });
  await queue.drain();
  assert.equal(maxActive, 1);
  assert.deepEqual(events, ["start 1", "end 1", "start 2", "end 2", "start 3", "end 3"]);
});

test("a failed job does not block later jobs", async () => {
  const queue = new JobQueue({ maxAttempts: 1 });
  queue.setHandler(async ({ fail }) => {
    if (fail) throw new Error("bad");
  });
  const a = queue.enqueue({ fail: true });
  const b = queue.enqueue({ fail: false });
  await queue.drain();
  assert.equal(queue.getJob(a).status, "failed");
  assert.equal(queue.getJob(b).status, "done");
});

test("getJob returns null for an unknown id", () => {
  const queue = new JobQueue();
  assert.equal(queue.getJob("job_999"), null);
});

test("jobs enqueued before a handler is set stay pending, then run", async () => {
  const queue = new JobQueue();
  const a = queue.enqueue({ n: 1 });
  const b = queue.enqueue({ n: 2 });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(queue.getJob(a).status, "pending");
  assert.equal(queue.getJob(b).status, "pending");

  const processed = [];
  queue.setHandler(async ({ n }) => {
    processed.push(n);
  });
  await queue.drain();
  assert.deepEqual(processed, [1, 2]);
  assert.equal(queue.getJob(a).status, "done");
  assert.equal(queue.getJob(b).status, "done");
});

test("drain resolves immediately when there is no work", async () => {
  const queue = new JobQueue();
  queue.setHandler(async () => {});
  await queue.drain();
});
