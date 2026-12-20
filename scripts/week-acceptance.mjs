// Stage 8 external-objective oracle. Only run on a reviewed, disposable ms 2.1.3 tree.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const [, , project, phase] = process.argv;
assert(project && ["baseline", "integrated"].includes(phase));
const load = createRequire(resolve(project, "package.json"));
assert.equal(load("./package.json").version, "2.1.3");
const ms = load("./index.js");
const week = 604800000;
let aliases = 0,
  compatibility = 0;
for (const number of ["0", "1", "2", "-1", "0.5", "-1.25", ".5"]) {
  for (const gap of ["", " ", "   "]) {
    const value = Number(number) * week;
    assert.equal(ms(`${number + gap}w`), value);
    for (const unit of ["wk", "wks", "WK", "WKS", "Wk", "wKs"]) {
      const input = number + gap + unit;
      assert.equal(ms(input), phase === "baseline" ? undefined : value, input);
      aliases++;
    }
  }
}
for (const [units, scale] of [
  [["w", "week", "weeks"], week],
  [["d", "day", "days"], 86400000],
  [["h", "hr", "hours"], 3600000],
  [["m", "min", "minutes"], 60000],
  [["s", "sec", "seconds"], 1000],
  [["ms", "msec", "milliseconds"], 1],
  [["y", "yr", "years"], 31557600000],
  [["W", "Week", "WEEKS"], week],
]) {
  for (const unit of units) {
    assert.equal(ms(`-2 ${unit}`), -2 * scale);
    compatibility++;
  }
}
for (const input of ["wk", "1wkss", "2 w k", "1weekks", "1wk ", "1wks!"]) {
  assert.equal(ms(input), undefined);
  compatibility++;
}
for (const [value, short, long] of [
  [week, "7d", "7 days"],
  [-week, "-7d", "-7 days"],
  [3600000, "1h", "1 hour"],
  [500, "500ms", "500 ms"],
]) {
  assert.equal(ms(value), short);
  assert.equal(ms(value, { long: true }), long);
  compatibility += 2;
}
for (const invalid of ["", null, {}, Number.NaN]) {
  assert.throws(() => ms(invalid));
  compatibility++;
}
assert.deepEqual([aliases, compatibility], [126, 42]);
console.log({ phase, aliases, compatibility, twoWeeks: ms("2 wks") });
