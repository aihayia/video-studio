export function parseSettings(input) {
  // ruleid: javascript-eval
  eval(input);

  // ok: javascript-eval
  return JSON.parse(input);
}
