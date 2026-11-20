/**
 * How the entity library wants to be told to read one batch.
 *
 * It asks for all four of `page`, `pageSize`, `take` and `skip` together, and
 * quietly reads none of them when they are passed anywhere but under
 * `pagination`. Getting either of those wrong does not fail: the filter is
 * dropped and the whole table comes back, which turns a batched sweep into
 * one that reads — or deletes — everything.
 *
 * So the shape is built here, once, and every batched read asks for it.
 */
export default class PaginationUtils {
    /**
     * The first batch of a given size.
     *
     * @param size - How many rows to read.
     * @returns The options, in the shape the library actually reads.
     */
    public static firstPageOf(size: number): {
        page: number;
        pageSize: number;
        take: number;
        skip: number;
    } {
        return { page: 1, pageSize: size, take: size, skip: 0 };
    }

    /**
     * The rows of an answer, whether it came back as a page or as a list.
     *
     * Asking for a page changes the shape of what comes back, so a caller that
     * paginates cannot treat the answer as an array any more.
     *
     * @param answer - What `findByFilter` returned.
     * @returns Its rows.
     */
    public static rowsOf<T>(answer: { data?: T[] } | T[] | null | undefined): readonly T[] {
        if (!answer) return [];

        return Array.isArray(answer) ? answer : answer.data ?? [];
    }
}
