import type { Stats, User } from './game/storage';
import { getToken } from './game/storage';

// Same-origin: Next.js rewrites proxy /api/* to the NestJS server.
const API_BASE = '';

export class ApiError extends Error {
  constructor(
    path: string,
    public readonly status: number,
  ) {
    super(`API ${path} failed: ${status}`);
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) throw new ApiError(path, res.status);
  return res.json();
}

export function signInWithGoogle(idToken: string): Promise<{ token: string; user: User }> {
  return request('/api/auth/google', { method: 'POST', body: JSON.stringify({ idToken }) });
}

export function postGame(puzzleNumber: number, won: boolean, guesses: number | null, board: string[]): Promise<{ ok: boolean }> {
  return request('/api/games', { method: 'POST', body: JSON.stringify({ puzzleNumber, won, guesses, board }) });
}

export type ServerGame =
  | { found: false }
  | { found: true; won: boolean; guesses: number | null; board: string[] };

export function fetchGame(puzzleNumber: number): Promise<ServerGame> {
  return request(`/api/games/${puzzleNumber}`);
}

export function fetchStats(): Promise<Stats> {
  return request('/api/stats');
}

// Chaukdi (four groups of four) keeps its own results and stats on the server.
export function postChaukdiGame(puzzleNumber: number, won: boolean, mistakes: number, board: string[][]): Promise<{ ok: boolean }> {
  return request('/api/chaukdi/games', { method: 'POST', body: JSON.stringify({ puzzleNumber, won, mistakes, board }) });
}

export type ServerChaukdiGame =
  | { found: false }
  | { found: true; won: boolean; mistakes: number; board: string[][] };

export function fetchChaukdiGame(puzzleNumber: number): Promise<ServerChaukdiGame> {
  return request(`/api/chaukdi/games/${puzzleNumber}`);
}

export function fetchChaukdiStats(): Promise<Stats> {
  return request('/api/chaukdi/stats');
}
