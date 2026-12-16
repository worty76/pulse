'use client';
import { useParams } from 'next/navigation';
import { History } from '../../../../components/history';

export default function Page() { return <History date={String(useParams().date)} />; }
