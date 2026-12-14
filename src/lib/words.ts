// Small pieces of English the features share. Pure.

/** "A", "A and B", "A, B and C"; '' for none. */
export function listInWords(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The first character a person would see of a name, in capitals: "T" for Tom, "É" for élan. */
export function initialOf(name: string): string {
  const first = /^\P{M}\p{M}*/u.exec(name.trim().normalize('NFC'));
  return (first?.[0] ?? '').toLocaleUpperCase();
}
