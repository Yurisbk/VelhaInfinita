import { Fragment, ReactNode } from 'react';

/**
 * Renders a dictionary string, wrapping each `<tag>chunk</tag>` with `tags[tag](chunk)`.
 * Only for dictionary strings: user input (names) must never reach `text`.
 */
export function Rich({ text, tags }: { text: string; tags: Record<string, (chunk: string) => ReactNode> }) {
  const parts: ReactNode[] = [];
  const re = /<(\w+)>(.*?)<\/\1>/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    parts.push(text.slice(last, m.index));
    const render = tags[m[1]];
    parts.push(<Fragment key={m.index}>{render ? render(m[2]) : m[2]}</Fragment>);
    last = re.lastIndex;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}
