import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

const landingHtml = fs.readFileSync(
  path.join(process.cwd(), 'lib', 'landing.html'),
  'utf8',
);

export function GET() {
  return new NextResponse(landingHtml, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
