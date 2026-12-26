import { Fragment, type ReactNode } from 'react';

const LINK = /(https?:\/\/[^\s()<>]+[^\s()<>.,;:]|www\.[^\s()<>]+[^\s()<>.,;:]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/;

/** Macht Adressen im Text zu Links, alles andere bleibt reiner Text */
function inline(text: string): ReactNode[] {
  return text.split(LINK).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.includes('@') && !part.startsWith('http')) return <a key={i} href={`mailto:${part}`}>{part}</a>;
    const href = part.startsWith('http') ? part : `https://${part}`;
    return <a key={i} href={href} target="_blank" rel="noopener noreferrer">{part.replace(/^https?:\/\//, '')}</a>;
  });
}

/** Anschriften bestehen nur aus kurzen Zeilen und behalten ihre Umbrüche, Fließtext nicht */
const isAddress = (lines: string[]) => lines.length > 1 && lines.slice(0, -1).every(l => l.length < 50);

function block(source: string, key: number): ReactNode {
  const lines = source.split('\n').map(l => l.trimEnd());
  const heading = /^(#{1,4}) (.+)$/.exec(lines[0] ?? '');
  if (heading) {
    const rest = lines.slice(1).join('\n').trim();
    // Der Seitentitel steht schon im Kopf
    const title = heading[1] === '#' ? null : <h3>{inline(heading[2] ?? '')}</h3>;
    return <Fragment key={key}>{title}{rest && block(rest, 0)}</Fragment>;
  }
  if (lines[0]?.startsWith('- ')) {
    const items = source.split(/\n(?=- )/).map(item => item.replace(/^- /, '').replace(/\s*\n\s*/g, ' '));
    return <ul key={key}>{items.map((item, i) => <li key={i}>{inline(item)}</li>)}</ul>;
  }
  if (isAddress(lines)) return <p key={key}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l)}</Fragment>)}</p>;
  return <p key={key}>{inline(lines.join(' '))}</p>;
}

/** Kleiner Renderer für docs/rechtliches: Überschriften, Absätze, Listen und Links */
export function Markdown({ source }: { source: string }) {
  return <>{source.replace(/\r\n/g, '\n').trim().split(/\n{2,}/).map(block)}</>;
}
