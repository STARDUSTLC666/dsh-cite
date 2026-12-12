/**
 * 基本参考文献格式：GB/T 7714-2015 / APA 7 / IEEE / MLA 9 / Chicago 17 note，以及 BibTeX。
 *
 * @module dsh-cite/format
 */
import { type Work } from './crossref.js';
export type CiteStyle = 'gb-t-7714' | 'apa' | 'ieee' | 'mla' | 'chicago';
export interface CitationOptions {
    /** 电子文献引用日期；缺省为当前时间。 */
    accessed?: Date;
    /** 计算引用日期所用的 IANA 时区；缺省为本机时区。 */
    timeZone?: string;
}
export declare function readStyle(raw: unknown): CiteStyle;
/** YYYY-MM-DD in the local (or given) time zone, never the UTC date. */
export declare function citationDate(date?: Date, timeZone?: string): string;
/** 按样式生成引文。lang 只决定缺失数据的占位词；「等 / et al.」按被引文献的语言选择。 */
export declare function buildCitation(work: Work, style: CiteStyle, lang?: string, options?: CitationOptions): string;
/** 生成 BibTeX 条目。 */
export declare function buildBibtex(work: Work, key?: string): string;
