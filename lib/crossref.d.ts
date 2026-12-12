/**
 * Crossref REST API 适配：按 DOI 查询 / 题录检索，统一归一化为 Work。
 *
 * @module dsh-cite/crossref
 */
import { type ResolvedCiteConfig } from './config.js';
export interface CiteAuthor {
    given: string;
    family: string;
    name: string;
}
export interface Work {
    doi: string;
    type: string;
    title: string;
    authors: CiteAuthor[];
    containerTitle: string;
    publisher: string;
    year: number;
    language: string;
    volume: string;
    issue: string;
    page: string;
    url: string;
    isbn: string;
}
export type FetchLike = (url: string, init?: {
    headers?: Record<string, string>;
    signal?: AbortSignal;
}) => Promise<Response>;
export declare function doiUrl(doi: string): string;
export declare function assertDoi(value: string): string;
export declare const CROSSREF_MAX_RETRIES = 2;
/** Retry-After 支持秒数与 HTTP 日期；缺省时指数退避（300 ms、600 ms）。 */
export declare function retryDelayMs(retryAfter: string | null | undefined, attempt: number, now?: number): number;
/** 按 DOI 查询 Crossref 并归一化。 */
export declare function lookupDoi(doi: string, cfg: ResolvedCiteConfig, fetchImpl?: FetchLike, signal?: AbortSignal): Promise<Work>;
/** 按题录文本检索 Crossref，返回归一化结果。 */
export declare function searchWorks(query: string, limit: number, cfg: ResolvedCiteConfig, fetchImpl?: FetchLike, signal?: AbortSignal): Promise<Work[]>;
export interface CrossrefCacheOptions {
    /** 成功结果的保留时间，默认 10 分钟。 */
    ttlMs?: number;
    /** 最多缓存多少个 DOI（LRU），默认 256。 */
    maxEntries?: number;
}
/**
 * DOI 元数据缓存：同一 DOI 在 TTL 内只请求一次，并发查询合并为一个 Crossref 请求。
 * 只缓存成功结果；每个调用者拿到独立副本。某个调用者取消只影响它自己，
 * 最后一个等待者离开时才中止共享请求并释放连接。
 */
export declare class CrossrefCache {
    readonly ttlMs: number;
    readonly maxEntries: number;
    private entries;
    private flights;
    constructor(options?: CrossrefCacheOptions);
    get size(): number;
    get pending(): number;
    clear(): void;
    /** Seed the cache with complete records, e.g. bibliographic search results. */
    remember(work: Work): void;
    lookup(doi: string, cfg: ResolvedCiteConfig, fetchImpl?: FetchLike, signal?: AbortSignal): Promise<Work>;
}
/** 从任意文本里提取 DOI。 */
export declare function extractDois(text: string): string[];
