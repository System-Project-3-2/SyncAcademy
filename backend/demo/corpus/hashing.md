# Hash Tables

A hash table stores pairs of keys and values, and finds the value for a key without searching through all the entries. A hash function turns the key into a number, and that number, reduced to the size of the table, gives the position where the entry is kept. Each position is called a bucket.

A good hash function is fast to calculate, always returns the same result for the same key, and spreads keys evenly over the buckets. If many keys land in the same few buckets, the table loses its speed.

A collision happens when two different keys are sent to the same bucket. Collisions can't be avoided completely, because there are usually more possible keys than buckets. Every hash table therefore needs a method to handle them.

Separate chaining keeps a linked list of entries in each bucket. A new entry is added to the list of its bucket, and a search looks through only that list. The table can hold more entries than it has buckets, although long lists make it slower.

Open addressing keeps all entries in the table itself. When a bucket is taken, the table tries other buckets in a fixed order until it finds a free one. Linear probing tries the next bucket each time. It is simple, but filled buckets tend to form long runs, a problem known as clustering.

The load factor is the number of entries divided by the number of buckets. As the load factor rises, collisions become more frequent. When it passes a limit, often about 0.75, the table is resized: a larger table is created, and every entry is placed again, because its position depends on the table size. This is called rehashing.

With a good hash function and a controlled load factor, inserting, searching and deleting take O(1) time on average. In the worst case, when all keys fall into one bucket, each operation takes O(n) time.

A hash table does not keep its keys in order. Finding the smallest key or listing keys in a range requires looking at every entry, while a balanced binary search tree does this efficiently. Hash tables are used for dictionaries, for removing duplicates, for caches, and for counting how often each item appears.
