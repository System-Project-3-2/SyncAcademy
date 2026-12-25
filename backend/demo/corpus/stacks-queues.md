# Stacks and Queues

A stack is a collection that removes elements in the opposite order to their arrival. The last element added is the first one removed, a rule known as last in, first out, or LIFO. A stack of plates works the same way: plates are added and taken from the top.

A stack has two main operations. Push adds an element to the top, and pop removes the top element and returns it. A third operation, peek, reads the top element without removing it. With an array or a linked list underneath, each of these operations takes O(1) time.

Popping from an empty stack is an error called stack underflow. Pushing onto a stack that has reached its fixed capacity is called stack overflow. A program that calls itself too many times fails with a stack overflow, because each function call is kept on the call stack until it returns.

Stacks are used when the most recent item must be handled first. The undo command of an editor pops the latest change. A compiler checks that brackets match by pushing each opening bracket and popping it when the closing bracket arrives. Depth-first search uses a stack to remember where to go back to.

A queue removes elements in the order of their arrival. The first element added is the first one removed, a rule known as first in, first out, or FIFO. People waiting in line at a ticket counter form a queue.

A queue adds elements at the rear with enqueue and removes them from the front with dequeue. A linked list with pointers to both ends does both in O(1) time. A simple array is slower, because removing the first element moves all the others.

A circular queue avoids that movement. It keeps the elements in an array of fixed size and stores the positions of the front and the rear. When a position passes the end of the array, it wraps around to the beginning using the remainder of a division by the capacity.

Queues are used when work must be handled in order of arrival, such as jobs sent to a printer or requests waiting for a server. Breadth-first search uses a queue to visit the vertices of a graph level by level. A priority queue is different: it removes the element with the highest priority first, regardless of arrival.
