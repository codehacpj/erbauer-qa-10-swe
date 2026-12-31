export class MemoryStorage {
  constructor() {
    this.files = new Map();
  }
  save(key, buffer) {
    this.files.set(key, buffer);
    return `https://files.acme.example/${key}`;
  }
  get(key) {
    return this.files.get(key) || null;
  }
}
