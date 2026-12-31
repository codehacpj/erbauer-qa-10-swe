export class MemoryMailer {
  constructor() {
    this.sent = [];
  }
  send({ to, subject, body }) {
    const msg = { to, subject, body };
    this.sent.push(msg);
    return msg;
  }
}
