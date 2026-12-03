export function scaled(value, places) {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(String(value));
  if (!match) return 0n;
  const fraction = (match[2] || '').padEnd(places + 1, '0');
  return (
    BigInt(match[1] + fraction.slice(0, places)) +
    (fraction[places] >= '5' ? 1n : 0n)
  );
}
export const rounded = (numerator, denominator) =>
  (numerator + denominator / 2n) / denominator;
export const cents = (value) => Number(scaled(value, 2));
export const decimal = (value) => {
  const integer = BigInt(value);
  const absolute = integer < 0n ? -integer : integer;
  return (
    (integer < 0n ? '-' : '') +
    absolute / 100n +
    '.' +
    String(absolute % 100n).padStart(2, '0')
  );
};
