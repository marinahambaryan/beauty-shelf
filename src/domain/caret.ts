/** About how many letters fit on one line of a note or a review. */
const PER_LINE = 36;

const lines = (text: string) => text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / PER_LINE)), 0);

/**
 * How far down a long text the cursor is, from just above 0 to 1 at the end. React Native gives the
 * cursor's place in the text, not on the screen; this is close enough to scroll to it.
 */
export function caretShare(text: string, caret: number): number {
  return caret >= text.length ? 1 : lines(text.slice(0, caret)) / lines(text);
}
