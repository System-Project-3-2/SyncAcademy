# Internal review with the SoftwareX form

Filled in by Claude on 2026-12-30 as a strict reviewer, for the draft of that day. The authors and the supervisor should do this again themselves.

| Question | Answer | Why, and what could be done |
|---|---|---|
| Impact | **Fair to good** | The research questions and reuse are clear. There are no users, no study and no paper that uses the software. This is the weakest point, and only real use can fix it |
| Quality of the manuscript | Good | Follows the template. Every measured number can be traced ([CLAIMS.md](CLAIMS.md)) |
| Are the results convincing? | Partly | Weak results are stated openly. The samples are small, one small language model was tested, and the labels come from two authors |
| Is related work complete? | Partly | Only the README of the closest article, EduPath-MS (SoftwareX 2026), was read. A reviewer may know it well, so an author must read the article |
| Quality of the software | Good | Tests, CI, Docker, API description, guides |
| Empirical evaluation | Acceptable | Baselines, intervals and corrected tests. No real students |
| Portable, licence in each file, documentation | Yes | |
| Can a reviewer install it? | Probably | Nobody outside the team has tried |

## Likely questions

1. **"The tutor is right in 17% of its answers. Why publish it?"** The article presents a platform to measure this, not a good tutor. A second, larger model would be the best answer, but needs a computer that can run it and new labels.
2. **"The plain average is as good as your mastery score."** True, and stated. The score is not presented as an improvement.
3. **"Your labels are too generous."** The article says so and gives the scores after the AI check. Independent annotators would be better. Checking a random sample of 100 doubted grades by hand would already help.
4. **"What is new?"** The combination, and an evaluation that runs the application's own functions. No single method is claimed to be new.
5. **"How much of this was written by AI?"** The declaration must be complete and true when the article is submitted.
