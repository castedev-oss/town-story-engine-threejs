// A tiny test runner for the browser. Test files call test(...); run.html calls runAll().
const tests = [];

export function test(name, fn) {
  tests.push({ name, fn });
}

export function ok(cond, msg) {
  if (!cond) throw new Error(msg || 'expected a true value');
}

export function eq(a, b, msg) {
  if (!Object.is(a, b) && JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error((msg ? msg + ': ' : '') + 'expected ' + JSON.stringify(b) + ' but got ' + JSON.stringify(a));
  }
}

export function near(a, b, eps = 1e-6, msg) {
  if (!(Math.abs(a - b) <= eps)) {
    throw new Error((msg ? msg + ': ' : '') + 'expected ' + b + ' (within ' + eps + ') but got ' + a);
  }
}

export async function runAll() {
  const passed = [];
  const failed = [];
  for (const t of tests) {
    try {
      await t.fn();
      passed.push(t.name);
    } catch (e) {
      failed.push({ name: t.name, error: String((e && e.stack) || e) });
    }
  }
  return { passed, failed };
}
