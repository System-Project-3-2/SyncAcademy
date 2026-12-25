// SPDX-License-Identifier: MIT
/** Content of the demo course. The lecture notes are in ./corpus. */

export const DEMO_PASSWORD = "Demo1234";

// ".example" is a reserved domain, so these addresses can never belong to a real person
export const DEMO_USERS = {
  student: { name: "Demo Student", email: "student@demo.example", idNumber: "9000001" },
  teacher: { name: "Demo Teacher", email: "teacher@demo.example", idNumber: "9000002" },
  admin: { name: "Demo Admin", email: "admin@demo.example", idNumber: "9000003" },
};

export const DEMO_COURSE = {
  courseNo: "DEMO-101",
  courseTitle: "Data Structures and Algorithms",
  courseCode: "DEMO0101",
  description: "Demo course with sample materials, quizzes, an assignment and an event.",
  department: "Computer Science",
  semester: "Demo",
};

export const DEMO_TOPICS = [
  { topicId: "arrays-and-linked-lists", topicName: "Arrays and Linked Lists", file: "lists.md" },
  { topicId: "stacks-and-queues", topicName: "Stacks and Queues", file: "stacks-queues.md" },
  { topicId: "binary-search-trees", topicName: "Binary Search Trees", file: "trees.md" },
  { topicId: "sorting", topicName: "Sorting", file: "sorting.md" },
  { topicId: "hash-tables", topicName: "Hash Tables", file: "hashing.md" },
];

const question = (topicId, difficulty, questionText, options, correctAnswer, explanation) => ({
  topicId,
  difficulty,
  questionText,
  options,
  correctAnswer,
  explanation,
});

/** The demo student has taken this quiz. `chosen` lists the answers they gave. */
export const COMPLETED_QUIZ = {
  title: "Quiz 1: Lists, Stacks, Trees and Sorting",
  description: "Already taken by the demo student, who did badly on trees and sorting.",
  chosen: [1, 0, 2, 3, 1, 0, 2, 0, 3, 0, 3, 2],
  questions: [
    question(
      "arrays-and-linked-lists",
      "easy",
      "How long does it take to read an array element at a known index?",
      ["O(n)", "O(1)", "O(log n)", "O(n log n)"],
      1,
      "The address is calculated directly from the index.",
    ),
    question(
      "arrays-and-linked-lists",
      "easy",
      "What does inserting at the front of a linked list require?",
      [
        "Changing the head pointer and one link",
        "Moving every element",
        "Sorting the list",
        "Copying the list",
      ],
      0,
      "The new node points to the old head, and becomes the head.",
    ),
    question(
      "arrays-and-linked-lists",
      "medium",
      "What does a node of a doubly linked list have that a node of a singly linked list does not?",
      ["An index", "A hash value", "A pointer to the previous node", "A second value"],
      2,
      "The extra pointer lets the list be walked in both directions.",
    ),
    question(
      "stacks-and-queues",
      "easy",
      "Which rule does a stack follow?",
      ["First in, first out", "Smallest first", "Random order", "Last in, first out"],
      3,
      "The most recently pushed element is popped first.",
    ),
    question(
      "stacks-and-queues",
      "medium",
      "Which structure does breadth-first search use?",
      ["A stack", "A queue", "A hash table", "A binary search tree"],
      1,
      "A queue visits vertices level by level.",
    ),
    question(
      "stacks-and-queues",
      "medium",
      "What is popping from an empty stack called?",
      ["Stack underflow", "Stack overflow", "Clustering", "Rehashing"],
      0,
      "Underflow means there is nothing to remove.",
    ),
    question(
      "binary-search-trees",
      "easy",
      "In a binary search tree, where are the keys smaller than a node's key?",
      ["In its right subtree", "In its parent", "In its left subtree", "Anywhere in the tree"],
      2,
      "Smaller keys go left and larger keys go right.",
    ),
    question(
      "binary-search-trees",
      "medium",
      "In which order does an inorder traversal of a binary search tree visit the keys?",
      ["Descending", "Ascending", "Random", "By level"],
      1,
      "It visits the left subtree, the node, then the right subtree.",
    ),
    question(
      "binary-search-trees",
      "hard",
      "What is the worst-case search time in a binary search tree that is not balanced?",
      ["O(1)", "O(log n)", "O(n)", "O(n^2)"],
      2,
      "Keys inserted in sorted order turn the tree into a chain.",
    ),
    question(
      "sorting",
      "easy",
      "What does it mean that a sorting algorithm is stable?",
      [
        "It never fails",
        "It keeps equal elements in their original order",
        "It uses no extra memory",
        "It always takes the same time",
      ],
      1,
      "Stability is about the relative order of elements with equal keys.",
    ),
    question(
      "sorting",
      "medium",
      "What is the worst-case running time of merge sort?",
      ["O(n log n)", "O(n)", "O(log n)", "O(n^2)"],
      0,
      "There are about log n levels, and each takes O(n) work.",
    ),
    question(
      "sorting",
      "hard",
      "When does quick sort take O(n^2) time?",
      [
        "When the pivot is always the median",
        "When the array has few elements",
        "When all memory is used",
        "When the pivot is repeatedly the smallest or largest element",
      ],
      3,
      "Each partitioning step then removes only one element.",
    ),
  ],
};

/** Left open, so a visitor can take it as the demo student. */
export const OPEN_QUIZ = {
  title: "Quiz 2: Hash Tables",
  description: "Not taken yet. Sign in as the demo student to try it.",
  questions: [
    question(
      "hash-tables",
      "easy",
      "What is a collision in a hash table?",
      [
        "Two different keys in the same bucket",
        "An empty bucket",
        "A key without a value",
        "A full table",
      ],
      0,
      "Different keys can be sent to the same bucket.",
    ),
    question(
      "hash-tables",
      "easy",
      "How does separate chaining handle collisions?",
      [
        "It rejects the new key",
        "It tries the next bucket",
        "It keeps a list in each bucket",
        "It sorts the keys",
      ],
      2,
      "All entries of a bucket are kept in its list.",
    ),
    question(
      "hash-tables",
      "medium",
      "What is the load factor?",
      [
        "The size of the largest key",
        "The number of entries divided by the number of buckets",
        "The time taken by the hash function",
        "The number of collisions",
      ],
      1,
      "It shows how full the table is.",
    ),
    question(
      "hash-tables",
      "medium",
      "Which problem is typical of linear probing?",
      ["Clustering", "Stack overflow", "Unstable order", "Rotation"],
      0,
      "Filled buckets tend to form long runs.",
    ),
    question(
      "hash-tables",
      "hard",
      "Why must entries be placed again when a hash table is resized?",
      [
        "Their values change",
        "The keys must be sorted",
        "The hash function is random",
        "Their position depends on the table size",
      ],
      3,
      "The hash is reduced to the size of the table.",
    ),
  ],
};
