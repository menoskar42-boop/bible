import fs from "fs";
import path from "path";

interface TafsirEntry {
  book: string;
  chapter: number;
  verse: number;
  tafsir: string;
}

const tafsirCache: Record<string, TafsirEntry[]> = {};
const cacheOrder: string[] = [];
const MAX_CACHE_SIZE = 5;

function evictCache() {
  while (cacheOrder.length > MAX_CACHE_SIZE) {
    const oldest = cacheOrder.shift();
    if (oldest) delete tafsirCache[oldest];
  }
}

function getTafsirDir(): string {
  if (process.env.NODE_ENV === "production") {
    return path.resolve(__dirname, "public", "tafsir");
  }
  return path.resolve(process.cwd(), "client", "public", "tafsir");
}

function parseCSV(text: string): TafsirEntry[] {
  const entries: TafsirEntry[] = [];
  const lines = text.split("\n");
  if (lines.length < 2) return entries;

  let i = 1;
  while (i < lines.length) {
    let line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    let inQuotes = false;
    let fields: string[] = [];
    let current = "";

    for (let j = 0; j < line.length; j++) {
      const ch = line[j];
      if (ch === '"') {
        if (inQuotes && j + 1 < line.length && line[j + 1] === '"') {
          current += '"';
          j++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        fields.push(current);
        current = "";
      } else {
        current += ch;
      }
    }

    while (inQuotes && i + 1 < lines.length) {
      i++;
      current += "\n" + lines[i];
      for (let j = 0; j < lines[i].length; j++) {
        if (lines[i][j] === '"') {
          inQuotes = !inQuotes;
        }
      }
    }

    fields.push(current);
    i++;

    if (fields.length >= 4) {
      const chapter = parseInt(fields[1], 10);
      const verse = parseInt(fields[2], 10);
      if (!isNaN(chapter) && !isNaN(verse)) {
        entries.push({
          book: fields[0].trim(),
          chapter,
          verse,
          tafsir: fields[3].replace(/\r/g, "").trim(),
        });
      }
    }
  }

  return entries;
}

function loadEntries(csvName: string): TafsirEntry[] | null {
  if (tafsirCache[csvName]) {
    const idx = cacheOrder.indexOf(csvName);
    if (idx > -1) { cacheOrder.splice(idx, 1); cacheOrder.push(csvName); }
    return tafsirCache[csvName];
  }

  const tafsirDir = getTafsirDir();
  const filePath = path.join(tafsirDir, `${csvName}.csv`);

  if (!fs.existsSync(filePath)) {
    console.log(`[tafsir] File not found: ${filePath}`);
    return null;
  }

  try {
    evictCache();
    const text = fs.readFileSync(filePath, "utf-8");
    const entries = parseCSV(text);
    tafsirCache[csvName] = entries;
    cacheOrder.push(csvName);
    console.log(`[tafsir] Loaded ${entries.length} entries for ${csvName} (cache: ${cacheOrder.length})`);
    return entries;
  } catch (err) {
    console.error(`[tafsir] Error reading ${filePath}:`, err);
    return null;
  }
}

export function getBookIntro(csvName: string): string | null {
  const entries = loadEntries(csvName);
  if (!entries) return null;

  const v1Entry = entries.find((e) => e.chapter === 1 && e.verse === 1);
  if (!v1Entry) return null;

  if (
    v1Entry.tafsir.startsWith("مقدمة عن العهد القديم") ||
    v1Entry.tafsir.startsWith("مقدمة عن العهد الجديد")
  ) {
    const v2Entry = entries.find((e) => e.chapter === 1 && e.verse === 2);
    return v2Entry ? v2Entry.tafsir : v1Entry.tafsir;
  }

  return v1Entry.tafsir;
}

export function getChapterTafsir(
  csvName: string,
  chapter: number
): string | null {
  const entries = loadEntries(csvName);
  if (!entries) return null;

  const chapterEntries = entries.filter((e) => e.chapter === chapter);
  if (chapterEntries.length === 0) return null;

  if (chapter === 1) {
    const v1Entry = chapterEntries.find((e) => e.verse === 1);
    const hasTestamentIntro =
      v1Entry &&
      (v1Entry.tafsir.startsWith("مقدمة عن العهد القديم") ||
        v1Entry.tafsir.startsWith("مقدمة عن العهد الجديد"));

    let skipVerses = [1];
    if (hasTestamentIntro) skipVerses = [1, 2];

    const chapterTafsir = chapterEntries.find(
      (e) => !skipVerses.includes(e.verse)
    );
    if (chapterTafsir) return chapterTafsir.tafsir;
  }

  const nonIntro = chapterEntries.find((e) => e.verse !== 1);
  if (nonIntro) return nonIntro.tafsir;

  const uniqueTexts = Array.from(
    new Set(chapterEntries.map((e) => e.tafsir))
  );
  if (uniqueTexts.length === 1) {
    return uniqueTexts[0];
  }

  return chapterEntries[chapterEntries.length - 1].tafsir;
}

function extractVerseTafsir(fullText: string, verse: number, chapter?: number): string | null {
  interface VerseSection {
    startVerse: number;
    endVerse: number;
    startIndex: number;
    headerEnd: number;
    isPrimary: boolean;
  }

  const sections: VerseSection[] = [];

  const bookRefLineStartPattern =
    /(?:^|\n)\s*\(\s*[\u0600-\u06FF\s]+(\d+):(\d+)(?:\s*[-–]\s*(\d+))?\s*\)\s*:?/g;

  let match: RegExpExecArray | null;
  while ((match = bookRefLineStartPattern.exec(fullText)) !== null) {
    const refChapter = parseInt(match[1], 10);
    const startVerse = parseInt(match[2], 10);
    const endVerse = match[3] ? parseInt(match[3], 10) : startVerse;
    if (isNaN(startVerse) || startVerse > 176) continue;

    if (chapter && refChapter !== chapter) continue;

    const lineStart = match[0].match(/^[\n\s]*/)?.[0] || "";
    const beforeMatch = fullText.substring(Math.max(0, match.index - 1), match.index);
    const isLineStart = match.index === 0 || beforeMatch === "\n" || lineStart.includes("\n");
    if (!isLineStart) continue;

    const actualStart = match.index + lineStart.length;
    sections.push({
      startVerse,
      endVerse,
      startIndex: actualStart,
      headerEnd: match.index + match[0].length,
      isPrimary: true,
    });
  }

  const bookRefInlinePattern =
    /\(\s*[\u0600-\u06FF\s]+(\d+):(\d+)(?:\s*[-–]\s*(\d+))?\s*\)\s*[:""]/g;

  while ((match = bookRefInlinePattern.exec(fullText)) !== null) {
    const refChapter = parseInt(match[1], 10);
    const startVerse = parseInt(match[2], 10);
    const endVerse = match[3] ? parseInt(match[3], 10) : startVerse;
    if (isNaN(startVerse) || startVerse > 176) continue;

    if (chapter && refChapter !== chapter) continue;

    const alreadyCovered = sections.some(
      (s) => Math.abs(s.startIndex - match!.index) < 10
    );
    if (alreadyCovered) continue;

    const prevNewline = fullText.lastIndexOf("\n", match.index);
    const sectionStart = prevNewline >= 0 ? prevNewline + 1 : match.index;

    sections.push({
      startVerse,
      endVerse,
      startIndex: sectionStart,
      headerEnd: match.index + match[0].length,
      isPrimary: true,
    });
  }

  const versePattern =
    /(?:^|\n)\s*\(?(?:ال)?[أآ]ي[ةات]+\s*(\d+)\s*\)?[:：]/g;

  while ((match = versePattern.exec(fullText)) !== null) {
    const verseNum = parseInt(match[1], 10);
    if (isNaN(verseNum) || verseNum < 1 || verseNum > 200) continue;

    const alreadyCovered = sections.some(
      (s) => Math.abs(s.startIndex - match!.index) < 5
    );
    if (alreadyCovered) continue;

    const actualStart = match.index + (match[0].match(/^[\n\s]*/)?.[0].length || 0);
    sections.push({
      startVerse: verseNum,
      endVerse: verseNum,
      startIndex: actualStart,
      headerEnd: match.index + match[0].length,
      isPrimary: false,
    });
  }

  sections.sort((a, b) => a.startIndex - b.startIndex);

  if (sections.length === 0) return null;

  let parentSection: { idx: number; section: VerseSection } | null = null;
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    if (section.isPrimary && verse >= section.startVerse && verse <= section.endVerse) {
      if (!parentSection || section.startIndex < parentSection.section.startIndex) {
        parentSection = { idx: i, section };
      }
    }
  }

  if (parentSection) {
    const nextPrimaryIdx = sections.findIndex(
      (s, idx) => idx > parentSection!.idx && s.isPrimary
    );
    const parentEnd = nextPrimaryIdx >= 0
      ? sections[nextPrimaryIdx].startIndex
      : fullText.length;

    for (let i = parentSection.idx + 1; i < sections.length; i++) {
      if (sections[i].startIndex >= parentEnd) break;
      const section = sections[i];
      if (verse >= section.startVerse && verse <= section.endVerse) {
        const start = section.startIndex;
        const end = i + 1 < sections.length
          ? sections[i + 1].startIndex
          : fullText.length;
        const content = fullText.substring(start, end).trim();
        if (content.length >= 30) return content;
      }
    }

    const pStart = parentSection.section.startIndex;
    return fullText.substring(pStart, parentEnd).trim();
  }

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    if (verse >= section.startVerse && verse <= section.endVerse) {
      const start = section.startIndex;
      const end =
        i + 1 < sections.length ? sections[i + 1].startIndex : fullText.length;
      return fullText.substring(start, end).trim();
    }
  }

  if (sections.length > 0) {
    const firstSection = sections[0];
    if (verse < firstSection.startVerse && firstSection.startIndex > 50) {
      return fullText.substring(0, firstSection.startIndex).trim();
    }
  }

  return fullText.length > 50 ? fullText : null;
}

export function getVerseTafsir(
  csvName: string,
  chapter: number,
  verse: number
): string | null {
  const entries = loadEntries(csvName);
  if (!entries) return null;

  const verseEntry = entries.find((e) => e.chapter === chapter && e.verse === verse);
  if (verseEntry && verseEntry.tafsir) {
    const extracted = extractVerseTafsir(verseEntry.tafsir, verse, chapter);
    if (extracted && extracted.length >= 30) return extracted;
    if (verseEntry.tafsir.length >= 30) return verseEntry.tafsir;
  }

  const chapterText = getChapterTafsir(csvName, chapter);
  if (!chapterText) return null;

  return extractVerseTafsir(chapterText, verse, chapter);
}

export function listAvailableBooks(): string[] {
  const tafsirDir = getTafsirDir();
  if (!fs.existsSync(tafsirDir)) return [];

  return fs
    .readdirSync(tafsirDir)
    .filter((f) => f.endsWith(".csv"))
    .map((f) => f.replace(".csv", ""));
}
