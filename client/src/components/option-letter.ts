/**
 * The letter shown next to an option: 0 is "A", 1 is "B", and so on.
 *
 * @param option - A zero-based option number.
 */
export function optionLetter(option: number): string {
  return String.fromCharCode("A".charCodeAt(0) + option);
}
