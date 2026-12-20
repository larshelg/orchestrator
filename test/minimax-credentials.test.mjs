import assert from "node:assert/strict";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { miniMaxCredential } from "../dist/minimax-credentials.js";

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), "coord-credential-"));
  const { HOME, COORDINATOR_MINIMAX_CREDENTIAL_SOURCE: source } = process.env;
  t.after(() => {
    if (HOME === undefined) delete process.env.HOME;
    else process.env.HOME = HOME;
    if (source === undefined)
      delete process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE;
    else process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE = source;
    rmSync(home, { recursive: true, force: true });
  });
  process.env.HOME = home;
  assert.equal(homedir(), home);
  delete process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE;
  const dir = join(home, ".local/share/opencode");
  mkdirSync(dir, { recursive: true });
  return join(dir, "auth.json");
}

test("the default is environment-only even with a saved MiniMax key", (t) => {
  const file = fixture(t);
  writeFileSync(
    file,
    JSON.stringify({ minimax: { type: "api", key: "saved" } }),
    { mode: 0o600 },
  );
  assert.equal(miniMaxCredential("private"), "private");
  for (const invalid of [undefined, "", " ", "a\rb", "bad\n"])
    assert.throws(() => miniMaxCredential(invalid), /Provide MINIMAX_API_KEY/);
  process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE = "opencode";
  assert.equal(miniMaxCredential("ignored"), "saved");
  assert.equal(miniMaxCredential(undefined), "saved");
  assert.equal(miniMaxCredential("override", "env"), "override");
  assert.throws(() => miniMaxCredential("ignored", "typo"), /env or opencode/);
});

test("OpenCode fails closed without exposing the credential file or falling back", (t) => {
  const file = fixture(t);
  const rejected = () =>
    assert.throws(
      () => miniMaxCredential("fallback", "opencode"),
      (error) => {
        assert.match(error.message, /Cannot load the MiniMax API key/);
        assert.doesNotMatch(error.stack, /sensitive|fallback/);
        assert.equal(error.cause, undefined);
        return true;
      },
    );
  rejected();
  for (const content of [
    '{"sensitive":',
    '{"another":{"type":"api","key":"sensitive"}}',
    '{"minimax":{"type":"oauth","key":"sensitive"}}',
    '{"minimax":{"type":"api","key":12}}',
    '{"minimax":{"type":"api","key":" "}}',
    JSON.stringify({ minimax: { type: "api", key: "sensitive\nheader" } }),
  ]) {
    writeFileSync(file, content, { mode: 0o600 });
    rejected();
  }
  writeFileSync(file, '{"minimax":{"type":"api","key":"sensitive"}}');
  chmodSync(file, 0o666);
  rejected();
  chmodSync(file, 0o600);
  assert.equal(miniMaxCredential(undefined, "opencode"), "sensitive");
  const other = `${file}.other`;
  writeFileSync(other, '{"minimax":{"type":"api","key":"sensitive"}}', {
    mode: 0o600,
  });
  rmSync(file);
  symlinkSync(other, file);
  rejected();
});
