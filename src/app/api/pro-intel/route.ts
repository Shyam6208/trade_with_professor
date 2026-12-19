import { NextResponse } from 'next/server';
import { buildProIntel } from '@/lib/proIntel';

export const dynamic = 'force-dynamic';

export async function GET() {
  const data = await buildProIntel();
  return NextResponse.json(data);
}
