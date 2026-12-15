'use client';
import { useParams } from 'next/navigation';
import { Habits } from '../../../../components/habits';

export default function Page() { return <Habits id={String(useParams().id)} />; }
