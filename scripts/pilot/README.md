# Pilot font sources

From the repository root, run the following command with Node.js, pnpm, `curl` and `unzip` installed. Choose a new directory outside the checkout for the four generated files.

```sh
pnpm exec node scripts/pilot/fetch-sources.mjs /tmp/emfont-pilot-fonts
```

The script checks the byte length and SHA-256 of each download and each extracted file. It saves the two original fonts with their upstream licenses, using the catalog IDs as filenames.

| Catalog ID      | Upstream release                                                                     | Font file                   | Catalog weight | OpenType weight | Encoded code points |
| --------------- | ------------------------------------------------------------------------------------ | --------------------------- | -------------: | --------------: | ------------------: |
| `GenYoGothicTW` | [ButTaiwan v2.100](https://github.com/ButTaiwan/genyog-font/releases/tag/v2.100)     | `GenYoGothic2TW-R.otf`      |            400 |             400 |              35,382 |
| `ChenYuLuoYan`  | [Chenyu-otf v2.0](https://github.com/Chenyu-otf/chenyuluoyan_thin/releases/tag/v2.0) | `ChenYuluoyan-2.0-Thin.ttf` |            100 |             400 |              10,137 |

Both fonts are static and report internal version 2.100. GenYo Gothic TW ships as an OpenType CFF font. ChenYuluoyan is styled as Thin upstream and emfont serves it at CSS weight 100.

GenYo Gothic TW by ButTaiwan derives from Adobe's Source Han Sans. Its release archive includes `SIL_Open_Font_License_1.1.txt` with Adobe's copyright notice and the Reserved Font Name `Source`.

ChenYuluoyan credits Wang, Li-Yu for production and Liu, Wei-Chen for handwriting. Its [release-commit license](https://github.com/Chenyu-otf/chenyuluoyan_thin/blob/79d19aa663b4647291c57568d52321d81b719103/license.txt) names `辰宇落雁` and `Chenyuluoyan` as Reserved Font Names.

Publish the corresponding copyright notice and SIL Open Font License 1.1 with each redistributed font. Subsetting creates a Modified Version, so give the ChenYuluoyan subsets a distinct font name and preserve the original copyright and license information. [SIL OFL FAQ](https://openfontlicense.org/ofl-faq/)
