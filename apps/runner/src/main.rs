mod native;

use anyhow::{Context, Result, ensure};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fmt::Write;
use std::{env, fs, path::Path};

type Groups = BTreeMap<u16, Vec<u32>>;

#[derive(Serialize)]
struct Pack {
    id: u16,
    hash: String,
    bytes: usize,
    range: String,
}

fn sha(data: &[u8]) -> String {
    format!("{:x}", Sha256::digest(data))
}

// The exception table and fallback must agree with packages/font-packs/src/lookup.ts.
fn partition(plan: &[u8], cmap: &[u32]) -> Result<(Groups, Vec<u8>)> {
    ensure!(
        !plan.is_empty() && plan.len().is_multiple_of(4),
        "invalid plan size"
    );
    let mut entries = BTreeMap::new();
    for chunk in plan.as_chunks::<4>().0 {
        let row = u32::from_le_bytes(*chunk);
        let (cp, id) = (row >> 11, (row & 2047) as u16);
        ensure!(
            id > 0
                && char::from_u32(cp).is_some()
                && entries.last_key_value().is_none_or(|(&prev, _)| prev < cp),
            "invalid or unordered plan entry"
        );
        entries.insert(cp, id);
    }

    ensure!(
        !cmap.is_empty() && cmap.windows(2).all(|pair| pair[0] < pair[1]),
        "invalid cmap order"
    );
    let mut groups = Groups::new();
    let mut index = Vec::new();
    let mut block = None;
    for &cp in cmap {
        ensure!(char::from_u32(cp).is_some(), "non-scalar cmap entry");
        let id = entries
            .get(&cp)
            .copied()
            .unwrap_or(10000 + (cp >> 7) as u16);
        groups.entry(id).or_default().push(cp);
        let page = (cp >> 8) as u16;
        if block != Some(page) {
            block = Some(page);
            index.extend(page.to_le_bytes());
            index.resize(index.len() + 512, 0);
        }
        let offset = index.len() - 512 + 2 * (cp as usize & 255);
        index[offset..offset + 2].copy_from_slice(&id.to_le_bytes());
    }
    Ok((groups, index))
}

fn ranges(mut points: &[u32]) -> String {
    let mut s = String::new();
    while let Some((&first, tail)) = points.split_first() {
        if !s.is_empty() {
            s.push(',');
        }
        write!(s, "U+{first:X}").unwrap();
        let mut end = first;
        points = tail;
        while points.first() == Some(&(end + 1)) {
            end += 1;
            points = &points[1..];
        }
        if end != first {
            write!(s, "-{end:X}").unwrap();
        }
    }
    s
}

// This upstream release reserves its names under the OFL. Only modify this
// byte-identical source, whose format-0 Windows name records are known.
// HarfBuzz reserializes the table and recomputes checksums on every subset.
const CHEN_HASH: &str = "1289e42a6d1ec995d0cb23aee89efc69fc95749fbd54a610057a3e992dc453db";
fn rename_chen(source: &mut [u8], family: &str) -> Result<()> {
    ensure!(
        family == "EmfontInkThin",
        "use the derivative family EmfontInkThin"
    );
    let entry = source[12..]
        .as_chunks::<16>()
        .0
        .iter()
        .find(|r| &r[..4] == b"name")
        .context("name table missing")?;
    let start = u32::from_be_bytes(entry[8..12].try_into()?) as usize;
    let table = &mut source[start..];
    let count = u16::from_be_bytes(table[2..4].try_into()?) as usize;
    let storage = u16::from_be_bytes(table[4..6].try_into()?) as usize;
    let replacement: Vec<_> = family.encode_utf16().flat_map(u16::to_be_bytes).collect();
    let mut slot = None;
    for i in 0..count {
        let record = 6 + 12 * i;
        let id = u16::from_be_bytes(table[record + 6..record + 8].try_into()?);
        if !matches!(id, 1 | 3 | 4 | 6 | 16 | 18 | 20 | 21 | 25) {
            continue;
        }
        let length = u16::from_be_bytes(table[record + 8..record + 10].try_into()?) as usize;
        let offset = u16::from_be_bytes(table[record + 10..record + 12].try_into()?);
        if slot.is_none() && length >= replacement.len() {
            slot = Some(offset);
        }
    }
    let slot = slot.context("name storage missing")?;
    let start = storage + slot as usize;
    table[start..start + replacement.len()].copy_from_slice(&replacement);
    for record in table[6..6 + 12 * count].as_chunks_mut::<12>().0 {
        if matches!(
            u16::from_be_bytes(record[6..8].try_into()?),
            1 | 3 | 4 | 6 | 16 | 18 | 20 | 21 | 25
        ) {
            record[8..10].copy_from_slice(&(replacement.len() as u16).to_be_bytes());
            record[10..12].copy_from_slice(&slot.to_be_bytes());
        }
    }
    Ok(())
}

fn main() -> Result<()> {
    let args: Vec<_> = env::args().collect();
    let [_, input, plan, family, weight, out] = args.as_slice() else {
        anyhow::bail!(
            "usage: emfont-runner <input.ttf|input.otf> <plan.bin> <family> <weight> <outdir>"
        );
    };
    ensure!(
        !family.is_empty()
            && family.len() <= 128
            && family
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_')),
        "invalid CSS family"
    );
    let weight: u16 = weight.parse()?;
    ensure!((1..=1000).contains(&weight), "invalid CSS weight");
    let out = Path::new(out);
    fs::create_dir_all(out)?;
    ensure!(
        fs::read_dir(out)?.next().is_none(),
        "output directory must be empty"
    );
    let mut source = fs::read(input)?;
    ensure!(
        source.starts_with(b"OTTO") || source.starts_with(&[0, 1, 0, 0]),
        "expected an uncompressed SFNT"
    );
    let source_hash = sha(&source);
    if source_hash == CHEN_HASH {
        rename_chen(&mut source, family)?;
    }
    let plan = fs::read(plan)?;
    let (face, cmap) = native::Face::load(&source)?;
    let (groups, index) = partition(&plan, &cmap)?;
    let mut css = String::new();
    let mut packs = Vec::new();
    for (id, points) in groups {
        let bytes = face.encode(&points).with_context(|| format!("pack {id}"))?;
        let hash = sha(&bytes);
        fs::write(out.join(format!("{hash}.woff2")), &bytes)?;
        let range = ranges(&points);
        writeln!(
            css,
            r#"@font-face{{font-family:"{family}";font-style:normal;font-weight:{weight};font-display:swap;src:url("/fonts/{hash}.woff2") format("woff2");unicode-range:{range};}}"#
        )?;
        packs.push(Pack {
            id,
            hash,
            bytes: bytes.len(),
            range,
        });
    }
    fs::write(out.join("index.bin"), &index)?;
    fs::write(out.join("font.css"), &css)?;
    let manifest = serde_json::json!({
        "version": 1, "family": family, "weight": weight, "sourceHash": source_hash,
        "planHash": sha(&plan), "cssHash": sha(css.as_bytes()), "indexHash": sha(&index),
        "codepoints": cmap.len(), "packs": packs, "encoder":"google-woff2-q11",
        "harfbuzz": native::version()
    });
    fs::write(out.join("manifest.json"), serde_json::to_vec(&manifest)?)?;
    println!(
        "{family} {weight}: {} codepoints, {} packs",
        cmap.len(),
        packs.len()
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rows(entries: &[(u32, u16)]) -> Vec<u8> {
        entries
            .iter()
            .flat_map(|&(cp, id)| ((cp << 11) | id as u32).to_le_bytes())
            .collect()
    }

    #[test]
    fn omit_missing_points_without_renumbering() {
        let plan = rows(&[
            (32, 1),
            (65, 1),
            (66, 2),
            (67, 3),
            (0x301, 1),
            (0x20000, 2047),
        ]);
        let cmap = [32, 65, 67, 0x301, 0x20000, 0x10ffff];
        let (packs, index) = partition(&plan, &cmap).unwrap();
        assert_eq!(packs[&1], [32, 65, 0x301]);
        assert!(!packs.contains_key(&2));
        assert_eq!(packs[&3], [67]);
        assert_eq!(packs[&2047], [0x20000]);
        assert_eq!(packs[&18703], [0x10ffff]);
        let mut inverse = BTreeMap::new();
        for row in index.as_chunks::<514>().0 {
            let page = u16::from_le_bytes(row[..2].try_into().unwrap()) as u32;
            for (lo, pair) in row[2..].as_chunks::<2>().0.iter().enumerate() {
                let id = u16::from_le_bytes(*pair);
                if id != 0 {
                    inverse.insert((page << 8) + lo as u32, id);
                }
            }
        }
        assert_eq!(inverse.keys().copied().collect::<Vec<_>>(), cmap);
        for (id, points) in packs {
            for cp in points {
                assert_eq!(inverse[&cp], id);
            }
        }
    }

    #[test]
    fn reject_invalid_plans_and_cmaps() {
        for plan in [
            vec![],
            vec![0],
            rows(&[(32, 0)]),
            rows(&[(32, 1), (32, 2)]),
            rows(&[(34, 1), (32, 1)]),
            rows(&[(0xd800, 1)]),
            rows(&[(0x110000, 1)]),
        ] {
            assert!(partition(&plan, &[32]).is_err());
        }
        for cmap in [vec![], vec![0xdfff], vec![1, 1], vec![2, 1], vec![0x110000]] {
            assert!(partition(&rows(&[(32, 1)]), &cmap).is_err());
        }
        assert!(native::Face::load(&[0; 16]).is_err());
    }

    #[test]
    fn ranges_never_bridge_holes() {
        assert_eq!(
            ranges(&[32, 33, 34, 36, 0x20000, 0x20001]),
            "U+20-22,U+24,U+20000-20001"
        );
    }

    #[test]
    #[ignore = "pass a static font via RUNNER_TEST_FONT"]
    fn native_round_trip() {
        let data = fs::read(env::var("RUNNER_TEST_FONT").unwrap()).unwrap();
        let (face, cmap) = native::Face::load(&data).unwrap();
        assert!(cmap.contains(&32));
        let bytes = face.encode(&[32, 65]).unwrap();
        assert!(bytes.starts_with(b"wOF2"));
        assert_eq!(face.encode(&[32, 65]).unwrap(), bytes);
        assert!(face.encode(&[0x110000]).is_err());
    }
}
