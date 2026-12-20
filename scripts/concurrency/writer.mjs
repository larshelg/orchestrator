import assert from "node:assert/strict";
import { clock } from "./fixture.mjs";

// Admission belongs to the trusted driver. Exactly one request at a time
// crosses into the Store process. Reserve two slots for operator actions.
export class Queue {
  normal = [];
  urgent = [];
  streak = 0;
  active = false;
  peak = 0;
  constructor(writer, limit = 128) {
    assert(limit >= 3);
    this.writer = writer;
    this.limit = limit;
  }
  submit(command) {
    const urgent = ["cancel", "revoke"].includes(command.op);
    const pending = this.normal.length + this.urgent.length;
    if (pending >= this.limit - (urgent ? 0 : 2))
      return Promise.resolve({ id: command.id, error: "overload" });
    const item = { ...Promise.withResolvers(), command, arrived: clock() };
    (urgent ? this.urgent : this.normal).push(item);
    this.peak = Math.max(this.peak, pending + 1);
    if (!this.active) void this.drain();
    return item.promise;
  }
  async drain() {
    this.active = true;
    while (this.normal.length || this.urgent.length) {
      const urgent =
        this.urgent.length && (this.streak < 2 || !this.normal.length);
      this.streak = urgent ? this.streak + 1 : 0;
      const item = (urgent ? this.urgent : this.normal).shift();
      try {
        const queued = clock() - item.arrived;
        const result = await this.writer.request(item.command);
        item.resolve({ ...result, id: item.command.id, writerQueue: queued });
      } catch (error) {
        item.reject(error);
        for (const waiting of [...this.normal, ...this.urgent])
          waiting.reject(error);
        this.normal = [];
        this.urgent = [];
        break;
      }
    }
    this.active = false;
  }
}
