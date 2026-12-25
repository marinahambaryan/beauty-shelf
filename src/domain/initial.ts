/**
 * The letter for a name's circle: its first letter or number, so "🌸 Mané" gives M. A name of only
 * emoji gives the first one, whole: charAt(0) cut it in half and showed a "?".
 */
export function initialOf(name: string): string {
  const letter = /[\p{L}\p{N}]\p{M}*/u.exec(name)?.[0];
  return (letter ?? [...name.trim()][0] ?? '').toUpperCase();
}
