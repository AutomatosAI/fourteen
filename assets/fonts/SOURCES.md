# Font sources

The six families Fourteen bundles, as static TTF instances, every one embedded by the `expo-font`
config plugin (app.json); nothing is loaded at run time and no font is fetched from a font
service. Inter Tight (800, display words and titles), Inter (400, 500 and 600, reading text) and
JetBrains Mono (600, labels) are the design's faces. Geist, Geist Mono and Newsreader are the
template's (Automatos Go, https://github.com/AutomatosAI/automatos-go), kept for its pinned type
scale (`src/styles/type.ts`). All six are licensed under the SIL Open Font License 1.1; each
family directory carries its licence file.

Each file is named after its PostScript name (nameID 6): iOS finds an embedded font by its
PostScript name and Android by its file name in `assets/fonts/`, so one `fontFamily` string
(`src/styles/fonts.ts`) works on both. `src/styles/__tests__/fonts.test.ts` checks every file
against the map, and the design's three families' files against the sha256 below.

## How the files were produced

- **Geist, Geist Mono and Newsreader** — copied unchanged from the template, which made them from
  automatos-ai's `frontend/app/fonts/core` at `630fc1c85af06c5c76e70c74e9653ee1804fdf41`: the
  woff2 sources converted with fontTools 4.67.0 (run through `uvx`), with
  `SOURCE_DATE_EPOCH=1792520117` pinning `head.modified`, so re-running the commands below
  reproduces these bytes. Licences are copied byte for byte.
- **Inter and Inter Tight** — Google Fonts: Inter v21 and Inter Tight v9, the static instance
  `fonts.gstatic.com` serves for each weight, downloaded unchanged and saved under its PostScript
  name (Google Fonts serves hashed file names). Each family's `OFL.txt` is the google/fonts
  repository's, `ofl/inter` and `ofl/intertight` at `97b86ff6f36da243cc5de16185f9e82eebec2970`,
  downloaded unchanged.
- **JetBrains Mono** — the JetBrains/JetBrainsMono v2.304 release tag, commit
  `cd5227bd1f61dff3bbd6c814ceaf7ffd95e947d9`: the static instance in `fonts/ttf/` and the root
  `OFL.txt`, downloaded unchanged. The upstream file name is the PostScript name already.

In the commands below:

```sh
export SOURCE_DATE_EPOCH=1792520117
FT="uvx --from fonttools[woff]==4.67.0 fonttools"
GS=https://fonts.gstatic.com/s
GF=https://raw.githubusercontent.com/google/fonts/97b86ff6f36da243cc5de16185f9e82eebec2970/ofl
JB=https://raw.githubusercontent.com/JetBrains/JetBrainsMono/cd5227bd1f61dff3bbd6c814ceaf7ffd95e947d9
```

## Geist — `geist/`

Source `frontend/app/fonts/core/geist-latin-wght-normal.woff2` (variable, wght 100–900),
sha256 `19f9c92546aa300c312235e3125af1b81394d8db9a4bc4a425cd5b641d2d54e1`, decompressed
once with `$FT ttLib.woff2 decompress geist-latin-wght-normal.woff2 -o geist-latin-wght-normal.ttf`,
then cut per weight:

| File                 | Command                                                                                               | sha256                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `Geist-Regular.ttf`  | `$FT varLib.instancer geist-latin-wght-normal.ttf wght=400 --update-name-table -o Geist-Regular.ttf`  | `053bd1f390bc9d8a959044aba1992c5daf319ab97b8a20cadb27b8f5489860de` |
| `Geist-Medium.ttf`   | `$FT varLib.instancer geist-latin-wght-normal.ttf wght=500 --update-name-table -o Geist-Medium.ttf`   | `e2c5d343893d89fbced5d15f0b85655e1564dd563b9a3557bb9b82a2bb1db887` |
| `Geist-SemiBold.ttf` | `$FT varLib.instancer geist-latin-wght-normal.ttf wght=600 --update-name-table -o Geist-SemiBold.ttf` | `6c057f36c476065f1aee0f9cfe155a69e0f6d52e9df69930c25b443ffce3330d` |
| `LICENSE-geist.txt`  | `cp frontend/app/fonts/core/LICENSE-geist.txt` (source sha256 identical)                              | `71609cbb5c78b5870d712eab73a31d76622635c6ed034ab5cee3b9ecbda8685f` |

## Geist Mono — `geist-mono/`

Source `frontend/app/fonts/core/geist-mono-latin-wght-normal.woff2` (variable, wght 100–900),
sha256 `684ad5b531f81d43c1e8c7038262d5db7cdc1f68006e04d6c7769efa8d33c8cc`, decompressed
once with `$FT ttLib.woff2 decompress geist-mono-latin-wght-normal.woff2 -o geist-mono-latin-wght-normal.ttf`,
then cut per weight:

| File                     | Command                                                                                                        | sha256                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `GeistMono-Regular.ttf`  | `$FT varLib.instancer geist-mono-latin-wght-normal.ttf wght=400 --update-name-table -o GeistMono-Regular.ttf`  | `056aa0dcfb4a93e7008fe8611be830b968a0d6e88a1b7f3ce94605f939decdd4` |
| `GeistMono-Medium.ttf`   | `$FT varLib.instancer geist-mono-latin-wght-normal.ttf wght=500 --update-name-table -o GeistMono-Medium.ttf`   | `25431c1e279e9859a7c9be09bd0e9c3722da347fff030230db03e6e01e89e2ff` |
| `GeistMono-SemiBold.ttf` | `$FT varLib.instancer geist-mono-latin-wght-normal.ttf wght=600 --update-name-table -o GeistMono-SemiBold.ttf` | `e2f89573a68157fdb8672609f1bed9e20b47919b7f52ef42cefebd556e285cc9` |
| `LICENSE-geist-mono.txt` | `cp frontend/app/fonts/core/LICENSE-geist-mono.txt` (source sha256 identical)                                  | `cc815ed4fc045f0e991abb10395b7932bd028c6a067deb13316d6002105074e6` |

## Newsreader — `newsreader/`

Static woff2 sources in `frontend/app/fonts/core/`, one per face. The source's 600 italic is
not shipped: no style uses it.

| File                                  | Source (sha256)                                                                                          | Command                                                                                               | sha256                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `Newsreader16pt16pt-Regular.ttf`      | `newsreader-latin-400-normal.woff2` (`e66067814f1c672d33a457e4f4d102c818b481420e2234cf685ebdbf2f443904`) | `$FT ttLib.woff2 decompress newsreader-latin-400-normal.woff2 -o Newsreader16pt16pt-Regular.ttf`      | `5b5e087a712a123675b7bf050af200021fc080bcb47997b717e83a2749608ea4` |
| `Newsreader16pt16pt-Medium.ttf`       | `newsreader-latin-500-normal.woff2` (`5613e2fc8377392c02e8ac9d55014689fb5320a5f2a7be55e8088a314728ac2c`) | `$FT ttLib.woff2 decompress newsreader-latin-500-normal.woff2 -o Newsreader16pt16pt-Medium.ttf`       | `2bd7da9844e3d3535e11802f165709dd90b0122b174c15034776c8935a2fd65d` |
| `Newsreader16pt16pt-SemiBold.ttf`     | `newsreader-latin-600-normal.woff2` (`05c91a26d19a61eafe7ce8e0b77eff3fd279ce994dc89f432f4cd06784935e84`) | `$FT ttLib.woff2 decompress newsreader-latin-600-normal.woff2 -o Newsreader16pt16pt-SemiBold.ttf`     | `19af0d9ee59f96c26082cf17f7f188552805eeef358e506d13b1a6af91ae07d4` |
| `Newsreader16pt16pt-Italic.ttf`       | `newsreader-latin-400-italic.woff2` (`fa9b900403949d9a723106752a5c8ad2797012a0c9057427b1da2db72d552148`) | `$FT ttLib.woff2 decompress newsreader-latin-400-italic.woff2 -o Newsreader16pt16pt-Italic.ttf`       | `4d3c989a963582b09d1512639fbef6036a50e4f920ada3d15a7a20e402e38b21` |
| `Newsreader16pt16pt-MediumItalic.ttf` | `newsreader-latin-500-italic.woff2` (`3d184d574e56fcb42f4c1920d4130db872ec0af6de9a0ad0f9e850444be44b7d`) | `$FT ttLib.woff2 decompress newsreader-latin-500-italic.woff2 -o Newsreader16pt16pt-MediumItalic.ttf` | `926c2f2848b44c62fe424a7484113b3f95bacdd6e80afe61bb3470d8d3349c93` |
| `LICENSE-newsreader.txt`              | `LICENSE-newsreader.txt` (`26028ec4e13b650065fa525a09532176f8a668b76ff849ea01c564a7480f91e7`)            | `cp frontend/app/fonts/core/LICENSE-newsreader.txt`                                                   | `26028ec4e13b650065fa525a09532176f8a668b76ff849ea01c564a7480f91e7` |

## Inter — `inter/`

| File                 | Command                                                                                                  | sha256                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `Inter-Regular.ttf`  | `curl -fsSL -o Inter-Regular.ttf $GS/inter/v21/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuLyfMZg.ttf`  | `1b08e7fc267a5c7e1d614100f604b83e7e8a0be241f0f288faa2b3ac93a683ba` |
| `Inter-Medium.ttf`   | `curl -fsSL -o Inter-Medium.ttf $GS/inter/v21/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuI6fMZg.ttf`   | `8c883f63b2c4157d997319f2c8bc6995ed4357ef371940d31ca159004a4aae63` |
| `Inter-SemiBold.ttf` | `curl -fsSL -o Inter-SemiBold.ttf $GS/inter/v21/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuGKYMZg.ttf` | `e7a1aaf7eda9f2fad4131725fa556265ec75ca7b2d756260173a040363e8d4f7` |
| `OFL.txt`            | `curl -fsSL -o OFL.txt $GF/inter/OFL.txt`                                                                | `5b9321a4298cfeb6b34354164a1c3afc3db114569984c502b9b35d988fd58c57` |

## Inter Tight — `inter-tight/`

| File                       | Command                                                                                                   | sha256                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `InterTight-ExtraBold.ttf` | `curl -fsSL -o InterTight-ExtraBold.ttf $GS/intertight/v9/NGSnv5HMAFg6IuGlBNMjxJEL2VmU3NS7Z2mjjwiqXA.ttf` | `a6906a10c53fe29b0d05a73ce2404f3dfdd6b87cda063daf7e628c5ea207a805` |
| `OFL.txt`                  | `curl -fsSL -o OFL.txt $GF/intertight/OFL.txt`                                                            | `50240ab035cf1b6b3307940235481d515c4b6de3ab1fa843dbe59e7892cb9d58` |

## JetBrains Mono — `jetbrains-mono/`

| File                         | Command                                                                             | sha256                                                             |
| ---------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `JetBrainsMono-SemiBold.ttf` | `curl -fsSL -o JetBrainsMono-SemiBold.ttf $JB/fonts/ttf/JetBrainsMono-SemiBold.ttf` | `1b3bfa1ed5665a4ce3f9feb68d2d4e40e70bf8b4b7d9a3edd418f321b4e166a0` |
| `OFL.txt`                    | `curl -fsSL -o OFL.txt $JB/OFL.txt`                                                 | `30f0c136e3c88e422d0791acd97238870f9054a9729bc34cf2ff0d4ed8cac4ad` |
