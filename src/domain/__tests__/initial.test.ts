import { initialOf } from '../initial';

test.each([
  ['Mané', 'M'],
  ['  anna', 'A'],
  ['🌸 Mané', 'M'],
  ['🌸', '🌸'],
  ['“Dr.” Jart', 'D'],
  ['3CE', '3'],
  ['մարինա', 'Մ'],
  ['', ''],
])('%s → %s', (name, letter) => expect(initialOf(name)).toBe(letter));
