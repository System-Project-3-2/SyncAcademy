# Sorting Algorithms

Sorting arranges elements in order, usually from smallest to largest. Sorted data can be searched quickly, because binary search needs only O(log n) comparisons. Sorting algorithms are compared by their running time, by the extra memory they use, and by whether they are stable.

A sorting algorithm is stable if elements with equal keys keep their original relative order. Stability matters when data is sorted by one field after another. If students are sorted by name and then by department with a stable algorithm, the names stay in order inside each department.

Insertion sort builds the sorted part one element at a time. It takes the next element and moves it left until it is in place. In the worst case it needs O(n^2) time, but on data that is already nearly sorted it runs in close to O(n) time. It is stable, and it sorts in place with O(1) extra memory.

Merge sort uses divide and conquer. It splits the array into two halves, sorts each half recursively, and merges the two sorted halves. The array is halved about log n times, and merging takes O(n) work at each level, so merge sort takes O(n log n) time in every case.

Merge sort is stable, but the usual version for arrays needs O(n) extra memory to hold the merged result. It suits linked lists and data that is too large for main memory, because it reads its input in order.

Quick sort also uses divide and conquer. It chooses an element called the pivot, and moves smaller elements to its left and larger elements to its right. This step is called partitioning. Then it sorts the two parts recursively.

Quick sort takes O(n log n) time on average. Its worst case is O(n^2), which happens when the pivot is repeatedly the smallest or the largest element, for example when the first element is always chosen as the pivot and the array is already sorted. Choosing the pivot at random makes this unlikely.

Quick sort is not stable in its usual form, but it sorts in place and is often faster than merge sort in practice. No algorithm that sorts only by comparing elements can do better than O(n log n) comparisons in the worst case. Counting sort avoids this limit by using the keys as array positions, which works when the keys are small whole numbers.
