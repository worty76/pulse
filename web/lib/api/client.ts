import createClient from 'openapi-fetch';
import type { components, paths } from './schema';
import { demoFetch } from './demo-mock';

const demoAwareFetch: typeof fetch = (input, init) => {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/demo')) {
    return demoFetch(input, init);
  }
  return fetch(input, init);
};

export const api = createClient<paths>({ baseUrl: '/api', fetch: demoAwareFetch });

export type Schemas = components['schemas'];
export type Day = Schemas['Day'];
export type DayItem = Day['items'][number];
export type Activity = Schemas['Activity'];
export type ActivityInput = Schemas['ActivityInput'];
export type ActivityDetail = Schemas['ActivityDetail'];
export type Checkin = Schemas['Checkin'];
export type GoalWithProgress = Schemas['GoalWithProgress'];
export type GoalDetail = Schemas['GoalDetail'];
export type GoalInput = Schemas['GoalInput'];
export type DaySummary = Schemas['DaySummary'];
export type Insights = Schemas['Insights'];
export type JournalEntry = Schemas['JournalEntry'];
export type JournalInput = Schemas['JournalInput'];
export type Settings = Schemas['Settings'];
export type DayStatus = Day['status'];

/** An error from the API, with the code of its single error shape. */
export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Returns the data of a response or throws an ApiError. */
export async function unwrap<T>(p: Promise<Result<T>>): Promise<T> {
  let r: Result<T>;
  try {
    r = await p;
  } catch {
    throw new ApiError('network', 'PULSE could not reach the server.', 0);
  }
  if (r.error !== undefined || !r.response.ok) {
    const e = (r.error as { error?: { code?: string; message?: string } } | undefined)?.error;
    throw new ApiError(e?.code ?? 'unknown', e?.message ?? 'Something went wrong.', r.response.status);
  }
  return r.data as T;
}
