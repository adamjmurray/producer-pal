// time.mjs - Producer Pal's bar|beat positions and durations, as quarter notes.

const NOTE = String.raw`n(\d*(?:\.\d+)?)\/(\d+)([dt])?`;
const POSITION = new RegExp(
  String.raw`^(\d+)\|(-?\d+(?:\.\d+)?)(?:([+-])${NOTE})?$`,
);
const LENGTH = new RegExp(String.raw`^(?:(\d+)bar)?(?:\+?${NOTE})?$`);

/**
 * @param {string | undefined} position - "5|1", "5|2.5" or "5|1+n/12".
 * @param {{num: number, den: number}} meter - The meter it is spelled in.
 * @returns {number | null} Quarter notes from 1|1, or null for any other form.
 */
export function positionInQuarters(position, { num, den }) {
  const m = POSITION.exec(position ?? "");
  if (m == null) {
    return null;
  }
  const [, bar, beat, sign, count, unit, modifier] = m;
  const offset = unit == null ? 0 : noteInQuarters(count, unit, modifier);
  return (
    ((bar - 1) * num + (beat - 1)) * (4 / den) +
    (sign === "-" ? -offset : offset)
  );
}

/**
 * @param {string | undefined} length - "2bar", "2bar+n/8", "n8.05/4", "n3/8d".
 * @param {{num: number, den: number}} meter - The meter it is spelled in.
 * @returns {number | null} Quarter notes, or null for any other form.
 */
export function lengthInQuarters(length, { num, den }) {
  const m = length ? LENGTH.exec(length) : null;
  if (m == null) {
    return null;
  }
  const [, bars = 0, count, unit, modifier] = m;
  const note = unit == null ? 0 : noteInQuarters(count, unit, modifier);
  return bars * num * (4 / den) + note;
}

/**
 * @param {number} quarters - A length in quarter notes.
 * @returns {string} The duration, spelled so it means the same in any meter.
 */
export function quartersAsLength(quarters) {
  return `n${Number(quarters.toFixed(4))}/4`;
}

/**
 * @param {number} quarters - A position, in quarter notes from 1|1.
 * @param {{num: number, den: number}} meter - The song's time signature.
 * @returns {number} How many bars in it is: 0 for 1|1, 4 for 5|1.
 */
export function barsAt(quarters, { num, den }) {
  return quarters / ((num * 4) / den);
}

/**
 * @param {string} timeSignature - "4/4".
 * @returns {{num: number, den: number}} The meter.
 */
export function meterOf(timeSignature) {
  const [num, den] = timeSignature.split("/").map(Number);
  return { num, den };
}

function noteInQuarters(count, unit, modifier) {
  const mod = { d: 1.5, t: 2 / 3 }[modifier] ?? 1;
  return (Number(count || 1) * 4 * mod) / unit;
}
