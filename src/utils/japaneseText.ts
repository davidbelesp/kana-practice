/** Mark Japanese quiz content without changing the font of instructions or romaji. */
export function japaneseTextLanguage(text: string): "ja" | undefined {
  return /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff66-\uff9f]/u.test(text) ? "ja" : undefined;
}
