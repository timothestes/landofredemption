import { notFound } from 'next/navigation';
import DevPreview, { type DevView } from './DevPreview';

export const metadata = { title: 'Learn components (dev)', robots: { index: false } };

const VIEWS: DevView[] = ['bubble', 'frames', 'complete'];

/** Dev-only: the lesson's mascot, bubble and completion screen without the play table. */
export default async function LearnDevPage(props: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { view } = await props.searchParams;
  return <DevPreview initialView={VIEWS.find((v) => v === view) ?? 'bubble'} />;
}
