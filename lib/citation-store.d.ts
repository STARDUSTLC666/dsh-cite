import { type CitationLibrary, type ImportInput, type ImportRow } from './citation-model.js';
export interface ReadOptions {
    /**
     * true: return the cached, deeply frozen snapshot without copying (read-only callers).
     * Default: a private mutable copy, as before.
     */
    shared?: boolean;
}
export declare class CitationStore {
    readonly root: string;
    readonly file: string;
    /** Last validated library and the identity of the file it came from. */
    private snapshot;
    /** Number of full parse + validate passes, for diagnostics and tests. */
    parses: number;
    constructor(root?: string);
    private init;
    /** Drop the parse cache; the next read validates the file again. */
    forget(): void;
    /**
     * Every call checks the file identity (dev/ino/size/mtime). An unchanged file is
     * served from the validated snapshot; any write by another process or window,
     * including an in-place edit, forces a bounded re-read and full validation.
     */
    read(options?: ReadOptions): Promise<CitationLibrary>;
    edit(revision: unknown, mutate: (library: CitationLibrary) => void, signal?: AbortSignal): Promise<CitationLibrary>;
    import(revision: number, input: ImportInput, rows: ImportRow[]): Promise<CitationLibrary>;
}
