/** Reads the parts of a TrueType file needed to measure text and spot missing characters. */
export interface FontMetrics {
  covers(char: string): boolean;
  /** Width of text at the given size, in the size's own unit. */
  width(text: string, size: number): number;
}

export interface FontPair {
  regular: Uint8Array;
  bold: Uint8Array;
}

export interface LoadedFonts {
  files: FontPair;
  regular: FontMetrics;
  bold: FontMetrics;
}

export function readFont(bytes: Uint8Array): FontMetrics {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = new Map<string, number>();
  for (let index = 0; index < view.getUint16(4); index += 1) {
    const at = 12 + index * 16;
    const tag = String.fromCharCode(...bytes.subarray(at, at + 4));
    tables.set(tag, view.getUint32(at + 8));
  }
  const need = (tag: string): number => {
    const offset = tables.get(tag);
    if (offset === undefined) throw new Error(`Font is missing its ${tag} table`);
    return offset;
  };
  const unitsPerEm = view.getUint16(need("head") + 18);
  const metricCount = view.getUint16(need("hhea") + 34);
  const hmtx = need("hmtx");
  const advance = (glyph: number) => view.getUint16(hmtx + Math.min(glyph, metricCount - 1) * 4);

  // Format 4 covers the Basic Multilingual Plane, which is all jsPDF can encode.
  const cmap = need("cmap");
  const glyphs = new Map<number, number>();
  for (let index = 0; index < view.getUint16(cmap + 2); index += 1) {
    const table = cmap + view.getUint32(cmap + 4 + index * 8 + 4);
    if (view.getUint16(table) !== 4) continue;
    const segments = view.getUint16(table + 6) / 2;
    const ends = table + 14;
    const starts = ends + segments * 2 + 2;
    const deltas = starts + segments * 2;
    const ranges = deltas + segments * 2;
    for (let segment = 0; segment < segments; segment += 1) {
      const end = view.getUint16(ends + segment * 2);
      const start = view.getUint16(starts + segment * 2);
      const delta = view.getUint16(deltas + segment * 2);
      const range = view.getUint16(ranges + segment * 2);
      for (let code = start; code <= end && code !== 0xffff; code += 1) {
        let glyph: number;
        if (range === 0) glyph = (code + delta) & 0xffff;
        else {
          glyph = view.getUint16(ranges + segment * 2 + range + (code - start) * 2);
          if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
        }
        if (glyph !== 0) glyphs.set(code, glyph);
      }
    }
    break;
  }

  const widths = new Map<string, number>();
  const charWidth = (char: string): number => {
    let value = widths.get(char);
    if (value === undefined) {
      value = advance(glyphs.get(char.codePointAt(0)!) ?? 0) / unitsPerEm;
      widths.set(char, value);
    }
    return value;
  };
  return {
    covers: (char) => glyphs.has(char.codePointAt(0)!),
    width: (text, size) => {
      let total = 0;
      for (const char of text) total += charWidth(char);
      return total * size;
    },
  };
}

export const loadFonts = (files: FontPair): LoadedFonts => ({
  files,
  regular: readFont(files.regular),
  bold: readFont(files.bold),
});

/** Characters the PDF font can't draw, such as Chinese or emoji. */
export function missingCharacters(values: Iterable<string>, font: FontMetrics): string[] {
  const missing = new Set<string>();
  for (const value of values) {
    for (const char of value.normalize("NFC"))
      if (char > "~" && !font.covers(char)) missing.add(char);
  }
  return [...missing];
}

export function printable(text: string, font: FontMetrics): string {
  let result = "";
  for (const char of text.normalize("NFC")) {
    if (char === "\n" || char === "\t") result += char === "\t" ? " " : char;
    else result += font.covers(char) ? char : "?";
  }
  return result;
}

/** Wraps on spaces, and inside a word only when the word alone is too wide. Never drops text. */
export function wrapText(text: string, width: number, size: number, font: FontMetrics): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const candidate = line === "" ? word : `${line} ${word}`;
      if (font.width(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line !== "") lines.push(line);
      line = "";
      for (const char of word) {
        if (line !== "" && font.width(line + char, size) > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}
