export const version = "zh-Hant-v1";
export const cssHash = "49382af19893ec4b0536478d89c902714a9c2d43d7189b58a61302da2c6683e0";
export const cssGroupCount = 108;

export const coreRanges = [
	[0x0000, 0x036f], // Basic Latin, U+0020, Latin extensions, IPA and combining marks
	[0x1ab0, 0x1aff], // Combining Diacritical Marks Extended
	[0x1d00, 0x1eff], // Phonetic Extensions, Combining Diacritical Marks Supplement, Latin Extended Additional
	[0x20d0, 0x20ff], // Combining Diacritical Marks for Symbols
	[0x2c60, 0x2c7f], // Latin Extended-C
	[0xa720, 0xa7ff], // Latin Extended-D
	[0xab30, 0xab6f], // Latin Extended-E
	[0xfe20, 0xfe2f], // Combining Half Marks
	[0x10780, 0x107bf], // Latin Extended-F
	[0x1df00, 0x1dfff] // Latin Extended-G
] as const;
