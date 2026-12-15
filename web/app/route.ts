import { NextResponse } from 'next/server';
import { LANDING_HTML } from '../lib/landing-html';

export const dynamic = 'force-static';

export function GET() {
  return new NextResponse(LANDING_HTML, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
