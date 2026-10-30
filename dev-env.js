export function parseEnv(contents) {
  const values = {};
  for (const [index, rawLine] of contents.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) throw new Error(`Invalid .env entry on line ${index + 1}`);
    let value = match[2].trim();
    if (value.startsWith('"') || value.startsWith("'")) {
      const quote = value[0];
      let closingQuote = -1;
      for (let position = 1; position < value.length; position += 1) {
        if (value[position] !== quote) continue;
        if (/^\s*(?:#.*)?$/.test(value.slice(position + 1))) {
          closingQuote = position;
          break;
        }
      }
      if (closingQuote < 0) throw new Error(`Unclosed quote in .env on line ${index + 1}`);
      if (quote === '"') {
        try {
          value = JSON.parse(value.slice(0, closingQuote + 1));
        } catch {
          throw new Error(`Invalid quoted value in .env on line ${index + 1}`);
        }
      } else {
        value = value.slice(1, closingQuote);
      }
    } else {
      value = value.replace(/\s+#.*$/, '').trim();
    }
    values[match[1]] = value;
  }
  return values;
}
