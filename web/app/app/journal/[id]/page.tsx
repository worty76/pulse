'use client';
import { useParams } from 'next/navigation';
import { Journal, NewEntry } from '../../../../components/journal';

export default function Page() {
  const id = String(useParams().id);
  return id === 'new' ? <NewEntry /> : <Journal id={id} />;
}
