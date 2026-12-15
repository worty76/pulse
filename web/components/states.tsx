'use client';
import { ApiError } from '../lib/api/client';
import { Empty } from './ui';

export const Loading = () => <div className="page" aria-busy="true" aria-live="polite"><span className="sr">Loading</span></div>;

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  const offline = error instanceof ApiError && error.code === 'network';
  return (
    <div className="page">
      <Empty title={offline ? 'PULSE cannot reach the server' : 'Something did not load'}
        body={offline ? 'Check that the API is running, then try again. Nothing you recorded has been lost.' : 'Try again in a moment.'}
        action={<button className="btn" onClick={retry}>Try again</button>} />
    </div>
  );
}
