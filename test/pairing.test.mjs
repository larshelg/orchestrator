import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("rotated pairing codes can be redeemed only once by the intended identity", (t) => {
  const store = new Store(":memory:");
  t.after(() => store.db.close());

  const previous = store.issuePairingCode("lead", "Lead").pairingCode;
  const current = store.issuePairingCode("lead", "Lead").pairingCode;
  const rejected = /Invalid, consumed or mismatched pairing code/;

  assert.throws(() => store.register("lead", previous, "Lead"), rejected);
  assert.throws(() => store.register("other", current, "Other"), rejected);
  assert.equal(store.register("lead", current, "Lead").id, "lead");
  assert.throws(() => store.register("lead", current, "Lead"), rejected);
});
