# Arrays and Linked Lists

An array stores its elements next to each other in memory. Because every element has the same size, the address of any element can be calculated from its index. Reading or changing the element at a known index therefore takes constant time, written O(1), no matter how long the array is.

The price of this layout is paid when elements are inserted or removed. To insert a value at the front of an array, every existing element must move one position to make room. This takes O(n) time for an array of n elements. Removing the first element has the same cost, because the gap must be closed.

A dynamic array grows when it runs out of space. It allocates a larger block, usually twice the size, and copies the old elements across. One such copy costs O(n), but it happens rarely. Averaged over many insertions at the end, each insertion costs amortized O(1) time.

A linked list stores each element in a separate node. A node holds a value and a pointer to the next node. The nodes can be anywhere in memory, and the list keeps a pointer to the first node, called the head. The last node points to null.

Inserting at the front of a linked list takes O(1) time. The new node points to the old head, and the head pointer is moved to the new node. No other element moves. Deleting a node is also O(1) when a pointer to the previous node is already available.

A linked list has no direct access by index. To reach the element at position k, the program must follow k pointers from the head, so access takes O(n) time in the worst case. Searching for a value takes O(n) time in both an unsorted array and a linked list.

A doubly linked list adds a pointer to the previous node. It can be walked in both directions, and a node can be removed without searching for the one before it. The extra pointer uses more memory and must be kept correct during every insertion and deletion.

Choose an array when the program often reads elements by index or loops over all of them, since neighbouring elements also make good use of the processor cache. Choose a linked list when the program often inserts and removes elements at the front and rarely needs access by position.
