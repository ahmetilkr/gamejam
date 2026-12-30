/** Selamlamada kullanılan ilk ad; "Dr." gibi unvanlar atlanır. */
export function firstName(fullName: string) {
  const words = fullName.trim().split(/\s+/);
  return words.find((word) => !word.endsWith(".")) ?? words[0];
}
