/** Serializador mínimo de plist XML (strings, números, booleanos, arrays, objetos). */
export type PlistValue = string | number | boolean | PlistValue[] | { [k: string]: PlistValue };

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function node(v: PlistValue, indent: string): string {
  if (typeof v === 'string') return `${indent}<string>${esc(v)}</string>`;
  if (typeof v === 'number') return Number.isInteger(v) ? `${indent}<integer>${v}</integer>` : `${indent}<real>${v}</real>`;
  if (typeof v === 'boolean') return `${indent}<${v ? 'true' : 'false'}/>`;
  if (Array.isArray(v)) {
    if (v.length === 0) return `${indent}<array/>`;
    return `${indent}<array>\n${v.map((x) => node(x, indent + '\t')).join('\n')}\n${indent}</array>`;
  }
  const keys = Object.keys(v);
  if (keys.length === 0) return `${indent}<dict/>`;
  const body = keys
    .map((k) => `${indent}\t<key>${esc(k)}</key>\n${node(v[k] as PlistValue, indent + '\t')}`)
    .join('\n');
  return `${indent}<dict>\n${body}\n${indent}</dict>`;
}

export function toPlistXml(root: { [k: string]: PlistValue }): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    node(root, ''),
    '</plist>',
    '',
  ].join('\n');
}
