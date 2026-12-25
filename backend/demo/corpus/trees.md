# Binary Search Trees

A tree is a structure of nodes connected by edges, with one node at the top called the root. Every other node has exactly one parent. A node without children is a leaf. The height of a tree is the number of edges on the longest path from the root to a leaf.

In a binary tree, each node has at most two children, called the left child and the right child. A binary search tree adds an ordering rule: every key in the left subtree is smaller than the key of the node, and every key in the right subtree is larger.

The ordering rule makes searching efficient. The search starts at the root and compares the wanted key with the key of the node. If the wanted key is smaller, the search continues in the left subtree, and if it is larger, in the right subtree. Each comparison removes a whole subtree from consideration.

Searching, inserting and deleting take O(h) time, where h is the height of the tree. In a balanced binary search tree the height is about log n, so these operations take O(log n) time. If keys are inserted in sorted order, every node has only one child, the tree becomes a chain, and the same operations take O(n) time.

To insert a key, search for it until an empty position is reached, and place the new node there. A new key is therefore always added as a leaf.

Deleting a node has three cases. A leaf is simply removed. A node with one child is replaced by that child. A node with two children is replaced by its inorder successor, which is the smallest key in its right subtree, and the successor is then deleted from its old position.

An inorder traversal visits the left subtree, then the node, then the right subtree. In a binary search tree, an inorder traversal visits the keys in ascending order. A preorder traversal visits the node before its subtrees, and a postorder traversal visits it after them.

Self-balancing trees keep the height small. An AVL tree keeps the heights of the two subtrees of every node within one of each other. A red-black tree uses node colours and looser rules. Both restore balance after an insertion or deletion with local changes called rotations.
