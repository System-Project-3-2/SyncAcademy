# User guide

For [students](#students), [teachers](#teachers) and [administrators](#administrators). The pictures show the [demo course](INSTALL.md#demo-accounts), which you can use to try everything.

## Signing in

1. Choose **Register**. The email address decides whether you become a student or a teacher ([which addresses](INSTALL.md#your-own-accounts)).
2. Enter the code that was sent to your email address.
3. Sign in. You stay signed in for an hour, unless your institution has set another time.

**Forgot Password?** sends a new code. Under **My Profile** (the round picture at the top right) you change your name, picture, email address and password. The moon or sun next to it switches between dark and light.

## Students

![Student dashboard](images/student-dashboard.png)

### Courses

Open **My Courses**, choose to join a course, and enter the **enrollment code** from your teacher. The course number is not that code. Leaving a course is possible on the same page.

A course has notices from the teacher and a **Discussion** tab. In a discussion you can reply, vote, and accept the reply that solved your question. The buttons **Assignments** and **Quizzes** are at the top right.

![Course page](images/student-course.png)

### Materials and search

**All Materials** lists the files of your courses. **Search Materials** looks inside them: ask a question in your own words, or type a term. Open a result to see the passages that match. "Relevance" helps to compare results; it is not the chance that a result is right.

![Search results](images/student-search.png)

Search shows its best matches even if none answers your question, so read before you rely on one. Your recent searches appear when you click the search field, and **Clear history** deletes them.

### AI Tutor

![AI Tutor](images/student-tutor.png)

Ask a question about your courses, and go on with follow-up questions. The tutor looks in your course materials first. Each answer has a label:

| Label | Meaning |
|---|---|
| From your materials | The answer uses passages of your materials. Open the sources to check |
| General knowledge | Nothing suitable was in the materials. The model answered from memory |
| Web search | The answer uses web pages, which are linked |

An answer can have two labels. Your institution may limit the tutor to the course materials; it then refuses other questions.

**The tutor makes mistakes**, also when it names a source. Check what matters. Your conversations are saved under **History**, where you can delete them. Don't enter personal information about yourself or others.

### Assignments and results

Upload your work on the page of the assignment. Until the deadline you can hand it in again, which replaces the earlier file. Some assignments accept late work, which is marked as late.

Marks, feedback and your marked copy appear under **Results** once the teacher publishes them.

### Quizzes

![Taking a quiz](images/student-quiz.png)

You can take each quiz **once**, while it is open. If there is a time limit, your answers are handed in when it ends. Afterwards you see the right answers, and **My Quizzes** keeps your scores.

### Recommendations

**Adaptive Recommendations** shows, for one course, how well you know each topic according to your quizzes and published assignments, and which materials fit your weakest topics.

![Recommendations](images/student-recommendations.png)

- **Mastery** starts at 50% and moves with each result. Newer results count more.
- **Confidence** is how much of the score comes from your own results.
- **Match** is high when you are weak on a topic and the material is clearly about it.
- **Quick Check** asks the tutor for a few questions on the topic. They don't change your score.
- **Dismiss** (the crossed-out eye) removes a material and shows the next best one. It stays away, and only for you, until you press its name under **Dismissed**. Your mastery doesn't change.

The score is an estimate from few results, not a grade. Your marks are never changed by it. [The formulas](ANALYTICS.md) are public.

### Events and feedback

For a viva or lab, register under **Events** with the registration code from your teacher.

**Submit Feedback** sends a message to the teachers and administrators. **Private Feedback** goes to one teacher, and administrators can't read it on the website. Neither is anonymous: the reader sees your name. Answers appear under **My Feedbacks** and are deleted a day later.

## Teachers

![Teacher dashboard](images/teacher-dashboard.png)

### Start a course

1. Open **Courses** and create a course.
2. Copy its enrollment code from the course card and give it to your students. A new code can be made there at any time; the old one then stops working.
3. To share the course, open **Course Invitations** and invite another teacher. Co-teachers have the same rights in the course, but edit only their own materials.

The course card also lists the students, and lets you remove one. A course can be deleted only when it has no materials.

### Upload materials

![Uploading a material](images/teacher-upload.png)

PDF, Word (`.docx`) and PowerPoint (`.pptx`) files up to 50 MB can be uploaded. The text is prepared for search, which can take a minute. Pictures and scanned pages have no text, so search and the tutor can't use them.

**Topics matter.** Recommendations work only for materials and questions with a topic. Choose them when you upload. If you choose none, topics named in the file are suggested, or else the one closest in meaning, and you confirm or change them afterwards.

### Quizzes

**Create Quiz** is for your own questions. **AI Quiz Generator** writes a draft from the materials of a course.

![AI Quiz Generator](images/teacher-quiz-generate.png)

> **Check every generated question.** In our evaluation of a small model, fewer than half had the right answer marked. Correct or remove questions before you publish.

Students see a quiz after **Publish**. **Schedule** sets when it opens and closes. A question marked "Needs a topic" works, but doesn't count for mastery.

![Quiz results](images/teacher-quiz-results.png)

### Assignments

Create an assignment from the course page, with files if you like. Students see it at once. To mark the work:

1. Open the assignment. Enter marks and feedback for each student. PDF files can be marked on the page, and the marked copy shared with the student.
2. Choose **Publish Result**. Before that, students see nothing. Publishing also adds the marks to the mastery scores, and **Unpublish Result** removes them again.
3. **Generate Result Sheet** makes a PDF of all marks. Students can't open it.

### Events

An event, such as a viva, can cover several courses with an examiner for each. Give the **registration code** to the students. Each examiner enters marks from 0 to 100 for their course. The creator downloads the result sheet.

### Feedback

**All Feedbacks** lists messages from students, including private ones sent to you. An answered message is deleted after a day.

## Administrators

![Administrator dashboard](images/admin-dashboard.png)

Administrators can do what teachers can in every course, except events and invitations, which belong to teachers.

### Users

**User Management** adds, changes and removes accounts. Added accounts can have any email address.

![User management](images/admin-users.png)

> **Deleting an account deletes everything about the person**: submissions, marks, conversations and posts. It can't be undone. Courses of a teacher go to a co-teacher, or to you. [What exactly happens](PRIVACY.md#deleting-data).

### Synthetic Data Lab

Makes courses, students and results for demonstrations and research. Everything it makes is labelled "Synthetic".

![Synthetic Data Lab](images/admin-synthetic.png)

Write down the **namespace**: you need it to remove the data again. Accounts made here share one password, so **don't use this on a public server**. [What the data looks like](ANALYTICS.md#synthetic-data).
