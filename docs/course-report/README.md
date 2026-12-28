# The original course report

**A record of the past. Don't use it to learn how SyncAcademy works.** The current documentation starts at the [main page](../../README.md).

SyncAcademy began as a project for the course CSE 3200 at Khulna University of Engineering & Technology. This folder has what was written then:

| File | Content |
|---|---|
| `report.tex`, `system_ss/` | The report and its pictures |
| `PROJECT_SUMMARY.md` | A summary from April 2026, with later corrections |

## Where the report differs from the software

| The report says | What is true now |
|---|---|
| The embedding model is `all-MiniLM-L6-v2` | It is `bge-small-en-v1.5`. The other one is only compared with it in the [evaluation](../../evaluation/README.md) |
| Topics are found by names and by similarity of meaning | By names first. Similarity is used only when no topic is named, and only where a teacher can check it. [ANALYTICS.md](../ANALYTICS.md#topic-tags) has the measurements |
| Materials are tagged automatically | Topics are suggested, and the teacher confirms them |
| Topic scores use exponential weights for recency | They do now, with the formula in [ANALYTICS.md](../ANALYTICS.md#mastery) |
| Recommendations are ranked by the mean of (1 - score) over a material's topics | [Another formula](../ANALYTICS.md#weak-topics-and-recommendations) is used |
| The number of passages and the threshold depend on how complex the question is (3, 5 or 8) | The tutor uses up to 3 passages for every question |
| Simple questions are split into 2 sub-questions | Simple questions are not split |
| Search is "hybrid" | Words only remove results; similarity decides the order. This is called `gated` in [RETRIEVAL.md](../RETRIEVAL.md#strategies) |
| Precision@5 0.74, MRR 0.68, 87% grounded answers, 83% good quiz questions | **Don't use these numbers.** They can't be made again. New results are in [evaluation](../../evaluation/README.md) |
