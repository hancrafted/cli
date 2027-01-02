const ONE_TEXT = `'[^'\\n]*'|"[^"\\n]*"|[^\\s'"#]\\S*`;

export function withoutTopLevelText(text: string, pointer: string): string {
  return text.replace(new RegExp(`^(${pointer.slice(1)}:[ \\t]+)(?:${ONE_TEXT})`, 'm'), '$1');
}
