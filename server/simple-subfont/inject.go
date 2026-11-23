package main

import (
	"encoding/binary"
	"fmt"
	"sort"

	"github.com/boxesandglue/textshape/ot"
)

// injectTables 把原始 table 資料（如來源字型的 GSUB/GPOS）插入 subfont 並重排 table directory。
// 只有在 subset 保留原 glyph ID（FlagRetainGIDs）時才合法：GSUB/GPOS 以未重映射的 GID 引用字形。
func injectTables(sfnt []byte, extra map[ot.Tag][]byte) ([]byte, error) {
	if len(extra) == 0 {
		return sfnt, nil
	}
	if len(sfnt) < 12 {
		return nil, fmt.Errorf("sfnt too short")
	}
	numTables := int(binary.BigEndian.Uint16(sfnt[4:]))

	type rec struct {
		tag  ot.Tag
		data []byte
	}
	tables := make([]rec, 0, numTables+len(extra))
	for i := 0; i < numTables; i++ {
		off := 12 + i*16
		tag := ot.Tag(binary.BigEndian.Uint32(sfnt[off:]))
		start := binary.BigEndian.Uint32(sfnt[off+8:])
		length := binary.BigEndian.Uint32(sfnt[off+12:])
		if int(start)+int(length) > len(sfnt) {
			return nil, fmt.Errorf("table %s out of range", tag)
		}
		tables = append(tables, rec{tag: tag, data: sfnt[start : start+length]})
	}
	for tag, data := range extra {
		tables = append(tables, rec{tag: tag, data: data})
	}
	sort.Slice(tables, func(i, j int) bool { return tables[i].tag < tables[j].tag })

	numOut := len(tables)
	maxPow2 := 1
	entrySelector := 0
	for maxPow2*2 <= numOut {
		maxPow2 *= 2
		entrySelector++
	}
	searchRange := maxPow2 * 16
	rangeShift := numOut*16 - searchRange

	out := make([]byte, 12+16*numOut)
	copy(out[0:4], sfnt[0:4]) // sfnt version（0x00010000 或 'OTTO'）
	binary.BigEndian.PutUint16(out[4:], uint16(numOut))
	binary.BigEndian.PutUint16(out[6:], uint16(searchRange))
	binary.BigEndian.PutUint16(out[8:], uint16(entrySelector))
	binary.BigEndian.PutUint16(out[10:], uint16(rangeShift))

	type slot struct {
		tag      ot.Tag
		offset   uint32
		length   uint32
		checksum uint32
	}
	slots := make([]slot, numOut)
	headBlockOff := -1

	for i, t := range tables {
		for len(out)%4 != 0 {
			out = append(out, 0)
		}
		blockOff := len(out)
		data := t.data
		if t.tag == ot.TagHead && len(data) >= 12 {
			// head 的 table checksum 依 spec 以 checkSumAdjustment=0 計算
			patched := make([]byte, len(data))
			copy(patched, data)
			binary.BigEndian.PutUint32(patched[8:], 0)
			data = patched
			headBlockOff = blockOff
		}
		out = append(out, data...)
		slots[i] = slot{
			tag:      t.tag,
			offset:   uint32(blockOff),
			length:   uint32(len(t.data)),
			checksum: tableChecksum(data),
		}
	}

	for i, s := range slots {
		off := 12 + i*16
		binary.BigEndian.PutUint32(out[off:], uint32(s.tag))
		binary.BigEndian.PutUint32(out[off+4:], s.checksum)
		binary.BigEndian.PutUint32(out[off+8:], s.offset)
		binary.BigEndian.PutUint32(out[off+12:], s.length)
	}

	// 整體 font checksum 補到 0xB1B0AFBA（head block 目前 adjustment=0）
	if headBlockOff >= 0 {
		whole := tableChecksum(out)
		binary.BigEndian.PutUint32(out[headBlockOff+8:], 0xB1B0AFBA-whole)
	}
	return out, nil
}

// tableChecksum 計算 OpenType table checksum：4-byte 大端相加，不足 4-byte 補零。
func tableChecksum(data []byte) uint32 {
	var sum uint32
	i := 0
	for ; i+4 <= len(data); i += 4 {
		sum += binary.BigEndian.Uint32(data[i:])
	}
	if rem := len(data) - i; rem != 0 {
		var tail [4]byte
		copy(tail[:], data[i:])
		sum += binary.BigEndian.Uint32(tail[:])
	}
	return sum
}
