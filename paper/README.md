# Paper for SoftwareX

`main.tex` follows the official [template](https://legacyfileshare.elsevier.com/promis_misc/softwarex-osp-template.tex) (version 6, March 2026): at most 4,000 words, 6 figures and 6 keywords, and about 100 words in the abstract.

```bash
python paper/build.py                          # tables, numbers and figures (needs matplotlib and Pillow)
cd paper/figures && tectonic <name>.tex  # each drawing
cd .. && tectonic main.tex                     # the PDF
```

Any LaTeX program works, also Overleaf: upload this folder.

| File | Contains |
|---|---|
| `main.tex`, `references.bib` | The text. Red "TO DO" marks are for the authors |
| `build.py` | Takes every measured number from the stored results |
| `generated/` | Made by `build.py`. Don't edit |
| `figures/` | Figures. The drawings are made from the `.tex` files there |
| `CLAIMS.md` | The source of each claim |
