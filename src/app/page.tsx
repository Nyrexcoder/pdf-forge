'use client';

import dynamic from 'next/dynamic';

const PdfForgeEditor = dynamic(() => import('@/components/pdf-forge-editor').then(mod => mod.PdfForgeEditor), { ssr: false });

export default function Home() {
  return <PdfForgeEditor />;
}
