// Comparing what the checks compare: a city's bytes, its ground, lists of names.

// Integer typed arrays, whose elements are equal exactly when their bytes are.
const INTEGER_ARRAYS = [
  Uint8Array,
  Uint8ClampedArray,
  Int8Array,
  Uint16Array,
  Int16Array,
  Uint32Array,
  Int32Array,
];

// Whether two arrays (plain or typed) hold the same elements in the same order, by ===. Two integer
// typed arrays of one kind are compared as bytes, which gives the same answer as going through them
// one element at a time and is a hundred times faster on a city's few megabytes.
export function same(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  if (
    a.constructor === b.constructor &&
    INTEGER_ARRAYS.includes(a.constructor) &&
    ArrayBuffer.isView(a)
  ) {
    return Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(
      Buffer.from(b.buffer, b.byteOffset, b.byteLength),
    );
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}
