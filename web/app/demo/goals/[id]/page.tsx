'use client';
import { useParams } from 'next/navigation';
import { GoalDetailView } from '../../../../components/goals';

export default function Page() { return <GoalDetailView id={String(useParams().id)} />; }
