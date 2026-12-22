// A typed +number is an absolute tempo. Reject exponents, fractions and partial input.
export function readTempo(value: string) {
  const decimal = value.trim();
  if (!/^\+?\d+$/.test(decimal)) return NaN;
  const bpm = Number(decimal);
  return bpm >= 40 && bpm <= 240 ? bpm : NaN;
}
