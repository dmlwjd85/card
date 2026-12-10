export type ResumeStatus = 'live' | 'ended' | 'gone' | 'unknown';
export interface Ticket { v: 1; game: string; label: string; room: string; seat: number; name: string; url: string; phaseUrl: string | null; endedPhases: string[]; savedAt: number }
export interface TicketInput { game: string; label: string; room: string | number; seat: number; name?: string; url: string; phaseUrl?: string | null; endedPhases?: string[]; now?: number }
export interface ResumeView { show: boolean; tone: 'go' | 'result' | 'check' | 'gone' | 'none'; title: string; detail: string; button: string; hint: string }
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
export type FetchLike = (url: string, init?: { cache?: string }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
export const TICKETS_KEY: string;
export const TICKET_MAX_AGE_MS: number;
export function makeTicket(input: TicketInput): Ticket | null;
export function saveTicket(storage: StorageLike | null | undefined, ticket: Ticket | null | undefined): boolean;
export function readTicket(storage: StorageLike | null | undefined, game: string, now?: number): Ticket | null;
export function listTickets(storage: StorageLike | null | undefined, now?: number): Ticket[];
export function clearTicket(storage: StorageLike | null | undefined, game: string): void;
export function checkTicket(ticket: Ticket | null | undefined, fetchImpl: FetchLike | null | undefined, timeoutMs?: number): Promise<ResumeStatus>;
export function resumeView(ticket: Ticket | null | undefined, status: ResumeStatus): ResumeView;
