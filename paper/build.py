# SPDX-License-Identifier: MIT
"""Makes the tables, numbers and figures of the paper from the stored results.

    python paper/build.py     (needs matplotlib and Pillow)

No result in main.tex is typed by hand: tables and \\newcommand values come from here.
"""
import csv
import re
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image, ImageDraw, ImageFont

PAPER = Path(__file__).resolve().parent
ROOT = PAPER.parent
RESULTS = ROOT / "evaluation" / "results"
RECOMMENDATION = ROOT / "evaluation" / "recommendation" / "results"
OUT = PAPER / "generated"
FIGURES = PAPER / "figures"
OUT.mkdir(exist_ok=True)


def read(path):
    with open(path, encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def pick(rows, **wanted):
    found = [r for r in rows if all(r[k] == v for k, v in wanted.items())]
    if len(found) != 1:
        raise SystemExit(f"{len(found)} rows for {wanted}")
    return found[0]


def parts(value):
    """'0.865 [0.810, 0.915]' or '95.0% [76.4, 99.1]' as three numbers."""
    return [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", value)]


def dec(value, digits=3):
    return f"{parts(value)[0]:.{digits}f}"


def pct(value):
    return f"{parts(value)[0]:.0f}"


def pct_ci(value):
    mid, low, high = parts(value)
    return f"{mid:.0f} [{low:.0f}, {high:.0f}]"


def dec_ci(value):
    mid, low, high = parts(value)
    return f"{mid:.3f} [{low:.2f}, {high:.2f}]"


numbers = {}

# --- Search -----------------------------------------------------------------------------
search = read(RESULTS / "search.csv")
check = read(RESULTS / "search-ai-check.csv")
SURE = "AI, where it was sure"
MODELS = {"bge-small-en-v1.5": "BGE-small", "all-MiniLM-L6-v2": "MiniLM"}
STRATEGIES = ["bm25", "dense", "gated", "fusion"]
lines = []
for model, name in MODELS.items():
    for i, strategy in enumerate(STRATEGIES):
        row = pick(search, Model=model, Settings="default", Strategy=strategy)
        tuned = pick(search, Model=model, Settings="tuned", Strategy=strategy)
        ai = pick(check, Grades=SURE, Model=model, Strategy=strategy)
        off = "Off-topic questions with results"
        lines.append(
            f"{name if i == 0 else ''} & \\texttt{{{strategy}}} & {dec_ci(row['P@5'])} & "
            f"{dec_ci(row['nDCG@10'])} & {dec(ai['P@5'])} & {dec(ai['nDCG@10'])} & "
            f"{pct(row[off])} & {pct(tuned[off])} \\\\"
        )
    if name == "BGE-small":
        lines.append("\\midrule")
(OUT / "search.tex").write_text("\n".join(lines) + "\n", encoding="utf-8")

compared = [
    r for r in read(RESULTS / "search-comparisons.csv") if float(r["p (Holm)"]) < 0.05
]
if compared:
    raise SystemExit("main.tex says that no search comparison is significant")
bm25 = pick(check, Grades=SURE, Model="bge-small-en-v1.5", Strategy="bm25")
numbers["AiBmP"] = f"{float(bm25['nDCG@10 against gated, p (Holm)']):.3f}"

labels = {
    who: {r["id"]: r["grade"] for r in read(ROOT / f"evaluation/labels/search-{who}.csv")}
    for who in ("a", "b", "final")
}
grades = [
    g if g == labels["b"][i] else labels["final"][i] for i, g in labels["a"].items()
]
numbers["Pairs"] = f"{len(grades):,}"
numbers["GradePartly"] = f"{100 * grades.count('1') / len(grades):.0f}"
numbers["GradeFully"] = f"{100 * grades.count('2') / len(grades):.0f}"
equal = [i for i, g in labels["a"].items() if g == labels["b"][i] and g in "01"]
doubted = read(ROOT / "evaluation/labels/search-ai-check.csv")
numbers["AiSeen"] = f"{len(equal):,}"
numbers["AiDoubted"] = str(len(doubted))
numbers["AiSure"] = pick(check, Grades=SURE, Model="bge-small-en-v1.5", Strategy="gated")[
    "Grades changed"
]

# --- Tutor and quiz drafts --------------------------------------------------------------
tutor = read(RESULTS / "tutor.csv")
SETUPS = {
    "Materials only, relevance gate": "Relevance gate",
    "Materials only, gate and self-evaluation": "Relevance gate and self-check",
    "Materials only, no gate": "No gate",
    "Materials and general knowledge": "Gate and general knowledge",
    "No retrieval": "No retrieval",
}
lines = []
for setup, name in SETUPS.items():
    r = pick(tutor, **{"Set-up": setup})
    lines.append(
        f"{name} & {pct_ci(r['Wrongly refused'])} & {pct_ci(r['Fully grounded'])} & "
        f"{pct_ci(r['Fully correct'])} & {pct_ci(r['Off-topic refused'])} \\\\"
    )
(OUT / "tutor.tex").write_text("\n".join(lines) + "\n", encoding="utf-8")
gate = pick(tutor, **{"Set-up": "Materials only, relevance gate"})
free = pick(tutor, **{"Set-up": "Materials only, no gate"})
none = pick(tutor, **{"Set-up": "No retrieval"})
numbers["GateRefused"] = pct(gate["Off-topic refused"])
numbers["GateCorrect"] = pct(gate["Fully correct"])
numbers["FreeRefused"] = pct(free["Off-topic refused"])
numbers["FreeCorrect"] = pct(free["Fully correct"])
numbers["NoneCorrect"] = pct(none["Fully correct"])

quiz = read(RESULTS / "quiz.csv")
every, kept = pick(quiz, Questions="All questions"), pick(quiz, Questions="Kept by the filter")
numbers["QuizN"], numbers["QuizKept"] = every["n"], kept["n"]
numbers["QuizKey"], numbers["QuizKeyKept"] = pct(every["Correct key"]), pct(kept["Correct key"])
numbers["QuizAll"] = pct(every["All four"])

speed = {r["Step"]: float(r["Median (ms)"]) for r in read(RESULTS / "speed.csv")}
numbers["FirstWord"] = f"{speed['Tutor: first word'] / 1000:.0f}"
numbers["WholeAnswer"] = f"{speed['Tutor: whole answer'] / 1000:.0f}"
numbers["SearchMs"] = f"{speed['Search: embed the question'] + speed['Search: rank (gated)']:.0f}"

agreement = {(r["Part"], r["Question"]): r["Cohen's kappa"] for r in read(RESULTS / "agreement.csv")}
numbers["KappaSearch"] = f"{float(agreement['search', 'grade']):.2f}"
numbers["KappaCorrect"] = f"{float(agreement['tutor', 'correct']):.2f}"
numbers["KappaGrounded"] = f"{float(agreement['tutor', 'grounded']):.2f}"
numbers["KappaKey"] = f"{float(agreement['quiz', 'keyCorrect']):.2f}"

corpus = read(RESULTS / "corpus.csv")
numbers["Passages"] = str(sum(int(r["Passages"]) for r in corpus))
numbers["Chapters"] = str(len(corpus))

# --- Recommendations --------------------------------------------------------------------
main = read(RECOMMENDATION / "recommendation.csv")
for method, key in [
    ("SyncAcademy", "Ours"),
    ("Plain average", "Average"),
    ("Most popular", "Popular"),
    ("Random", "Random"),
    ("SyncAcademy, weak topics only", "Weak"),
]:
    numbers["Rec" + key] = dec(pick(main, Method=method)["nDCG@5"])
first = "Weakest topic first"
numbers["FirstOurs"] = f"{100 * parts(pick(main, Method='SyncAcademy')[first])[0]:.0f}"
numbers["FirstRandom"] = f"{100 * parts(pick(main, Method='Random')[first])[0]:.0f}"
against = read(RECOMMENDATION / "recommendation-comparisons.csv")
for r in against:
    if r["Compared with"] != "Plain average" and not (
        parts(r["Difference"])[0] > 0 and float(r["p (Holm)"]) < 0.001
    ):
        raise SystemExit("main.tex says that every other method is worse (p < 0.001)")
numbers["RecAverageP"] = (
    f"{float(pick(against, Metric='nDCG@5', **{'Compared with': 'Plain average'})['p (Holm)']):.2f}"
)
wrong = read(RECOMMENDATION / "recommendation-tags.csv")
numbers["RecWrongTags"] = dec(
    pick(wrong, Problem="Materials with a wrong tag", Share="50%", Method="SyncAcademy")["nDCG@5"]
)

plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 8, "axes.linewidth": 0.6})
STYLE = {
    "SyncAcademy": ("#2563A8", "o", "-"),
    "Plain average": ("#C2571A", "s", "--"),
    "Most popular": ("#2F7D4F", "^", "-."),
    "Random": ("#6B7280", "D", ":"),
}
figure, (left, right) = plt.subplots(1, 2, figsize=(6.6, 2.55), sharey=True)
by_results = read(RECOMMENDATION / "recommendation-results.csv")
five = {
    m: parts(pick(by_results, Method=m, **{"Results per student": "5"})["nDCG@5"])
    for m in ("SyncAcademy", "Most popular")
}
if five["SyncAcademy"][1] <= five["Most popular"][2]:
    raise SystemExit("main.tex says that SyncAcademy is ahead from five results")
numbers["FiveOurs"] = f"{five['SyncAcademy'][0]:.3f}"
numbers["FivePopular"] = f"{five['Most popular'][0]:.3f}"
steps = list(dict.fromkeys(r["Results per student"] for r in by_results))
for method, (colour, marker, line) in STYLE.items():
    values = [
        parts(pick(by_results, Method=method, **{"Results per student": s})["nDCG@5"]) for s in steps
    ]
    left.plot(range(len(steps)), [v[0] for v in values], line, color=colour, marker=marker,
              markersize=3.5, linewidth=1.3, label=method)
    left.fill_between(range(len(steps)), [v[1] for v in values], [v[2] for v in values],
                      color=colour, alpha=0.15, linewidth=0)
left.set_xticks(range(len(steps)), steps)
left.set_xlabel("Results per student")
left.set_ylabel("nDCG@5")
left.set_ylim(0.2, 0.8)
left.set_title("(a) More results", fontsize=8.5, loc="left")
left.legend(frameon=False, fontsize=7.5, loc="upper left")

shares = ["0%", "10%", "25%", "50%"]
start = parts(pick(main, Method="SyncAcademy")["nDCG@5"])
PROBLEMS = {
    "Materials without a tag": ("#2563A8", "o", "-"),
    "Questions without a tag": ("#2F7D4F", "^", "-."),
    "Materials with a wrong tag": ("#C2571A", "s", "--"),
    "Questions with a wrong tag": ("#8A3FA0", "v", (0, (5, 1, 1, 1, 1, 1))),
}
for problem, (colour, marker, line) in PROBLEMS.items():
    values = [start] + [
        parts(pick(wrong, Problem=problem, Share=s, Method="SyncAcademy")["nDCG@5"])
        for s in shares[1:]
    ]
    x = [0, 10, 25, 50]
    right.plot(x, [v[0] for v in values], linestyle=line, color=colour, marker=marker,
               markersize=3.5, linewidth=1.3, label=problem)
    right.fill_between(x, [v[1] for v in values], [v[2] for v in values], color=colour,
                       alpha=0.12, linewidth=0)
right.set_xticks([0, 10, 25, 50])
right.set_xlabel("Share affected (%)")
right.set_title("(b) Missing and wrong topic tags", fontsize=8.5, loc="left")
right.legend(frameon=False, fontsize=7.5, loc="upper right")
for axis in (left, right):
    axis.grid(axis="y", color="#D9DCE1", linewidth=0.5)
    axis.spines[["top", "right"]].set_visible(False)
figure.tight_layout(w_pad=1.5)
figure.savefig(FIGURES / "recommendation.pdf", metadata={"CreationDate": None})
plt.close(figure)

# --- Screenshots: the menu is cut off, nothing else is changed ----------------------------
IMAGES = ROOT / "docs" / "images"
PANELS = [
    ("student-search.png", (262, 66, 1270, 780)),
    ("student-tutor.png", (566, 90, 1258, 780)),
    ("student-recommendations.png", (262, 66, 1270, 780)),
    (FIGURES / "screen-marking.png", (32, 20, 1072, 780)),
]
HEIGHT, GAP, CAPTION = 714, 24, 44
cells = []
for name, area in PANELS:
    image = Image.open(IMAGES / name).convert("RGB").crop(area)
    width = round(image.width * HEIGHT / image.height)
    cells.append(image.resize((width, HEIGHT), Image.LANCZOS))
column = max(c.width for c in cells)
sheet = Image.new("RGB", (2 * column + GAP, 2 * (HEIGHT + CAPTION) + GAP), "white")
draw = ImageDraw.Draw(sheet)
font = ImageFont.truetype(str(Path(matplotlib.get_data_path()) / "fonts/ttf/DejaVuSans.ttf"), 28)
for i, cell in enumerate(cells):
    x = (i % 2) * (column + GAP)
    y = (i // 2) * (HEIGHT + CAPTION + GAP)
    sheet.paste(cell, (x + (column - cell.width) // 2, y))
    draw.text((x + column / 2, y + HEIGHT + 6), f"({'abcd'[i]})", fill="black", font=font, anchor="ma")
sheet.save(FIGURES / "screens.png", dpi=(300, 300))

(OUT / "numbers.tex").write_text(
    "".join(f"\\newcommand{{\\n{k}}}{{{v}}}\n" for k, v in sorted(numbers.items())), encoding="utf-8"
)
print("Written:", ", ".join(f"{k}={v}" for k, v in sorted(numbers.items())))
