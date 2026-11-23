package main

import (
	"encoding/binary"
	"fmt"
	"log"
	"os"

	"github.com/boxesandglue/textshape/ot"
	"github.com/boxesandglue/textshape/subset"
	woff2 "github.com/pgaskin/go-woff2"
)

func main() {
	data, _ := os.ReadFile("Cubic-400.ttf")
	font, _ := ot.ParseFont(data, 0)
	shaper, _ := ot.NewShaper(font)

	buf := ot.NewBuffer()
	buf.AddString("m̆")
	buf.GuessSegmentProperties()
	shaper.Shape(buf, nil)

	for i, info := range buf.Info {
		fmt.Printf("shaped glyph=%d (%s) advance=%d\n", info.GlyphID, font.GetGlyphName(info.GlyphID), buf.Pos[i].XAdvance)
	}
	cmapData, _ := font.TableData(ot.TagCmap)
	cmap, _ := ot.ParseCmap(cmapData)
	for _, cp := range []rune{'m', 0x0306} {
		if gid, ok := cmap.Lookup(ot.Codepoint(cp)); ok {
			fmt.Printf("cmap U+%04X → %d (%s)\n", cp, gid, font.GetGlyphName(gid))
		} else {
			fmt.Printf("cmap U+%04X → (none)\n", cp)
		}
	}
	// 另存新檔：subset 成只含這些字的字型檔
	// shortcut: retain GIDs + pass-through GSUB/GPOS；textshape 的 GSUB/GPOS subsetting
	// 只保留 liga/kern，會丟掉 ccmp 組合與 mark 定位，GID 不變時直接原表複製才正確
	input := subset.NewInput()
	input.AddString("m̆")
	input.Flags |= subset.FlagRetainGIDs
	// 瀏覽器的 OTS 檢查要求字型必須有 name table，缺了會整顆拒載、直接 fallback。
	// post 不可原表複製：post 2.0 的 numberOfGlyphs 與 subset 後的 maxp.numGlyphs 不一致會被 OTS 拒載，
	// 改注入 post 3.0（無 glyph 名稱，不隨 glyph 數改變）。
	input.PassThroughTable(ot.TagName)
	plan, err := subset.CreatePlan(font, input)
	if err != nil {
		log.Fatal(err)
	}
	subsetData, err := plan.Execute()
	if err != nil {
		log.Fatal(err)
	}

	// textshape 不會輸出 GSUB/GPOS（只支援 liga/kern），原表複製回 subset（GID 未變所以有效）
	layoutTables := map[ot.Tag][]byte{}
	for _, tag := range []ot.Tag{ot.TagGSUB, ot.TagGPOS} {
		if data, err := font.TableData(tag); err == nil {
			layoutTables[tag] = data
		}
	}
	// post 3.0：保留來源 header 欄位（underline 等），version 改 3.0、去掉 glyph 名稱資料
	if srcPost, err := font.TableData(ot.TagPost); err == nil && len(srcPost) >= 32 {
		post3 := make([]byte, 32)
		copy(post3, srcPost[:32])
		binary.BigEndian.PutUint32(post3[0:], 0x00030000) // version 3.0，去掉 glyph 名稱資料
		layoutTables[ot.TagPost] = post3
	}
	subsetData, err = injectTables(subsetData, layoutTables)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("原檔 %d bytes → subset %d bytes", len(data), len(subsetData))

	woff2Data, err := woff2.Encode(subsetData, nil)
	if err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile("Cubic-400-subset.woff2", woff2Data, 0644); err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile("Cubic-400-subset.ttf", subsetData, 0644); err != nil {
		log.Fatal(err)
	}
	log.Printf("woff2 %d bytes", len(woff2Data))


	//讀取 subfont 字型檔，並列出字型資訊
	subFont, err := ot.ParseFont(subsetData, 0)
	if err != nil {
		log.Fatal(err)
	}

	for gid := 0; gid < subFont.NumGlyphs(); gid++ {
		fmt.Printf(
			"GID %d: %s\n",
			gid,
			subFont.GetGlyphName(ot.GlyphID(gid)),
		)
	}

	for _, tag := range []ot.Tag{ot.TagGSUB, ot.TagGPOS, ot.TagGDEF} {
		fmt.Printf("subset has table %s: %v\n", tag.String(), subFont.HasTable(tag))
	}

	// 用 subset 字型重新 shape 同一個字串
	subShaper, err := ot.NewShaper(subFont)
	if err != nil {
		log.Fatal(err)
	}
	buf2 := ot.NewBuffer()
	buf2.AddString("m̆")
	buf2.GuessSegmentProperties()
	subShaper.Shape(buf2, nil)
	for i, info := range buf2.Info {
		fmt.Printf(
			"subset shaped glyph=%d (%s) advance=%d xoff=%d yoff=%d\n",
			info.GlyphID,
			subFont.GetGlyphName(info.GlyphID),
			buf2.Pos[i].XAdvance,
			buf2.Pos[i].XOffset,
			buf2.Pos[i].YOffset,
		)
	}

	// 驗證最終交付的 woff2：decode 回 TTF 再 shape 一次
	roundTrip, err := woff2.DecodeBytes(woff2Data)
	if err != nil {
		log.Fatal(err)
	}
	rtFont, err := ot.ParseFont(roundTrip, 0)
	if err != nil {
		log.Fatal(err)
	}
	rtShaper, err := ot.NewShaper(rtFont)
	if err != nil {
		log.Fatal(err)
	}
	buf3 := ot.NewBuffer()
	buf3.AddString("m̆")
	buf3.GuessSegmentProperties()
	rtShaper.Shape(buf3, nil)
	fmt.Printf("woff2 round-trip shaped glyphs: %d\n", len(buf3.Info))
	for i, info := range buf3.Info {
		fmt.Printf("  glyph=%d advance=%d\n", info.GlyphID, buf3.Pos[i].XAdvance)
	}
}
