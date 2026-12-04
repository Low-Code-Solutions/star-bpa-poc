/**
 * @ mentions in the chat (BPA-147 checkpoint 4; decision of the Build Lead, 4 Dec 2026): a picker that writes the persona's name after an `@`, and a highlight of the names in a shown message. Nothing is stored apart
 * from the text, and nobody is notified (ASSUMPTION: the first version is a picker and a highlight only). A mention is plain text `@Persona Name`.
 */

/** The `@` the caret is in: where it is and what has been typed after it, or null when the caret is not in a mention. An `@` inside a word (an e-mail address) is not a mention; the text after it may hold spaces (names do) but no line break. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const at = before.lastIndexOf('@');
  if (at < 0) {
    return null;
  }
  if (at > 0 && !/\s/.test(before[at - 1])) {
    return null;
  }
  const query = before.slice(at + 1);
  if (query.includes('\n') || query.length > 30) {
    return null;
  }
  return { start: at, query };
}

/** The names that match what was typed after the `@` (anywhere in the name, any case), in the order given. */
export function matching(names: string[], query: string): string[] {
  const q = query.trim().toLowerCase();
  return names.filter((n) => n.toLowerCase().includes(q));
}

export type Segment = { text: string; mention: boolean };

/** A message cut into plain pieces and the `@Name` pieces of known names (longest name first, so "Production Team" is not read as "Production"); a name must stand alone, not inside a longer word. */
export function splitMentions(body: string, names: string[]): Segment[] {
  const sorted = [...new Set(names)].sort((a, b) => b.length - a.length);
  if (sorted.length === 0) {
    return [{ text: body, mention: false }];
  }
  const escaped = sorted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])@(?:${escaped.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const segments: Segment[] = [];
  let last = 0;
  for (const m of body.matchAll(pattern)) {
    if (m.index > last) {
      segments.push({ text: body.slice(last, m.index), mention: false });
    }
    segments.push({ text: m[0], mention: true });
    last = m.index + m[0].length;
  }
  if (last < body.length) {
    segments.push({ text: body.slice(last), mention: false });
  }
  return segments;
}
