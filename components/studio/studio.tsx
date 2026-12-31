'use client';

import { Code2 } from 'lucide-react';
import NextImage from 'next/image';
import { useState } from 'react';
import { AppearancePanel } from './appearance-panel';
import { ContentPanel } from './content-panel';
import { PreviewPanel } from './preview-panel';
import { ShapePanel } from './shape-panel';
import { StylePanel } from './style-panel';
import { useStudio } from './use-studio';

const SECTIONS = [
  { id: 'content', label: 'Content', Panel: ContentPanel },
  { id: 'style', label: 'Style', Panel: StylePanel },
  { id: 'shape', label: 'Shape', Panel: ShapePanel },
  { id: 'appearance', label: 'Appearance', Panel: AppearancePanel },
] as const;

export function Studio() {
  const studio = useStudio();
  // Only narrow screens show one section at a time; the tabs are hidden elsewhere.
  const [open, setOpen] = useState<string>('content');
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="studio-header">
        <div className="flex items-center gap-3">
          <NextImage
            src="/logo.png"
            alt=""
            width={40}
            height={40}
            className="size-10 rounded-sm"
            unoptimized
          />
          <p className="font-semibold tracking-tight">Round QR Studio</p>
        </div>
        <a
          href="https://github.com/hlibsuslov/round-qr-studio"
          target="_blank"
          rel="noreferrer"
          className="inline-flex size-11 items-center justify-center rounded-sm border bg-card text-foreground hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label="View Round QR Studio source on GitHub"
          title="View source on GitHub"
        >
          <Code2 className="size-4" />
        </a>
      </header>

      <section className="studio-layout">
        <div className="studio-editor">
          <div className="studio-intro">
            <h1 className="text-2xl font-semibold tracking-tight">
              QR code generator
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              Add your content, choose a style, and export your QR code.
            </p>
          </div>
          <nav className="editor-tabs" aria-label="Settings">
            {SECTIONS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-expanded={open === id}
                aria-controls={`section-${id}`}
                onClick={() => setOpen(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="editor-settings">
            {SECTIONS.map(({ id, Panel }) => (
              <div
                key={id}
                id={`section-${id}`}
                className="editor-section"
                data-open={open === id}
              >
                <Panel studio={studio} />
              </div>
            ))}
          </div>
          <a
            href="/third-party-notices.txt"
            target="_blank"
            rel="noreferrer"
            className="notices-link"
          >
            Open-source notices
          </a>
        </div>
        <PreviewPanel studio={studio} />
      </section>
    </main>
  );
}
