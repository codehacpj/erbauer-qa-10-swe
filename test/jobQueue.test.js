import test from "node:test";
import assert from "node:assert/strict";
import { JobQueue } from "../src/jobQueue.js";

test("jobs run in FIFO order", async () => {
  const queue = new JobQueue();
  const order = [];
  queue.register("t", (p) => {
    order.push(p);
  });
  queue.enqueue("t", "a");
  queue.enqueue("t", "b");
  queue.enqueue("t", "c");
  await queue.drain();
  assert.deepEqual(order, ["a", "b", "c"]);
});

test("job ids are unique", () => {
  const queue = new JobQueue();
  const ids = new Set([queue.enqueue("t", 1), queue.enqueue("t", 2), queue.enqueue("t", 3)]);
  assert.equal(ids.size, 3);
});

test("status moves through queued, running and done", async () => {
  const queue = new JobQueue();
  let seen;
  let id;
  queue.register("t", () => {
    seen = queue.getJob(id).status;
  });
  id = queue.enqueue("t", {});
  assert.equal(queue.getJob(id).status, "queued");
  await queue.processNext();
  assert.equal(seen, "running");
  const job = queue.getJob(id);
  assert.equal(job.status, "done");
  assert.equal(job.attempts, 1);
});

test("handler that fails once then succeeds ends done with 2 attempts", async () => {
  const queue = new JobQueue();
  let calls = 0;
  queue.register("t", () => {
    calls += 1;
    if (calls === 1) throw new Error("boom");
  });
  const id = queue.enqueue("t", {});
  await queue.drain();
  const job = queue.getJob(id);
  assert.equal(job.status, "done");
  assert.equal(job.attempts, 2);
});

test("handler that always fails ends failed after maxAttempts", async () => {
  const queue = new JobQueue({ maxAttempts: 3 });
  queue.register("t", () => {
    throw new Error("always");
  });
  const id = queue.enqueue("t", {});
  await queue.drain();
  const job = queue.getJob(id);
  assert.equal(job.status, "failed");
  assert.equal(job.attempts, 3);
  assert.equal(job.error, "always");
});

test("unknown type ends failed", async () => {
  const queue = new JobQueue();
  const id = queue.enqueue("nope", {});
  await queue.drain();
  const job = queue.getJob(id);
  assert.equal(job.status, "failed");
  assert.ok(job.error);
});

test("processNext returns null on an empty queue", async () => {
  const queue = new JobQueue();
  assert.equal(await queue.processNext(), null);
});

test("getJob returns null for unknown id", () => {
  assert.equal(new JobQueue().getJob("job_999"), null);
});
