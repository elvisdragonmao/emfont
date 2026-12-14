export { coreRanges, cssGroupCount, cssHash, samePackPairs } from "../v2/plan.ts";
export const version = "zh-Hant-v3";

// The two connected components of non-zero GPOS pairs in GenYoGothicTW 2.100.
// Source SHA-256: 425f22fe1e7cf51d6afb5a6a0608f6c6e45b69a71ca3a1f73f13fedc5253f3c3.
export const positioningGroups = [
	[
		0x0041,
		"!\"'()*,-./:;?ABCDEFGJKLOPQRSTUVWXYZ[\\]abcdefghijklmnopqrstuvwxyz{}¡«\u00AD®»¿ÀÁÂÃÄÅÆÇÈÉÊËÐÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïñòóôõöøùúûüýþÿĀāĂăĐđĒēĚěĩīńňŌōŎŏŒœŨũŪūŬŭƠơƯưǍǎǐǑǒǓǔǕǖǗǘǙǚǛǜǹɑɡʻΑΒΓΔΕΖΘΚΛΞΟΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψωЁАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюяёḿẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặẸẹẺẻẼẽẾếỀềỂểỄễỆệỉịỌọỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợỤụỦủỨứỪừỬửỮữỰựỲỳỴỵỶỷỸỹ‑‒–—‘’‚“”„‹›‼⁇⁈⁉™ﬀﬁﬂ"
	],
	[
		0x3042,
		"·•‧あぃいぅうぇえぉおかがきぎくぐこごさざしすずせぜそぞただちぢっつづてでとどなにぬのはばぱひびぴふぶぷへべぺぽまみもゃやゅゆょよらりるれろわをんァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパビフブプヘベペマミムメャヤュユヨラルレワヰンヺ・ー"
	],
	// GenYo ccmp/dlig phonetic combinations and ChenYuluoyan's slash logo ligature.
	[0x0041, "\u3164\uFFA0ㆴㆵㆶㆷㆻℓ辰宇落雁體"]
] as const;

export const positioningRanges = [
	[0x0041, 0xff21, 0xff3a], // ChenYuluoyan mark-to-base positioning for fullwidth Latin
	[0x0041, 0xff41, 0xff5a],
	[0x3042, 0x3040, 0x30ff], // Kana composition and its combining voiced marks
	[0x3042, 0x31f0, 0x31ff]
] as const;
