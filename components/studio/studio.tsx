'use client';

import { useState } from 'react';
import { AppearancePanel } from './appearance-panel';
import { ContentPanel } from './content-panel';
import { Logo } from './logo';
import { PreviewPanel } from './preview-panel';
import { ShapePanel } from './shape-panel';
import { StylePanel } from './style-panel';
import { useStudio } from './use-studio';

const SECTIONS = [
  { id: 'content', label: 'Content', Panel: ContentPanel },
  { id: 'style', label: 'Style', Panel: StylePanel },
  { id: 'shape', label: 'Shape', Panel: ShapePanel },
  { id: 'appearance', label: 'Color', Panel: AppearancePanel },
] as const;

export function Studio() {
  const studio = useStudio();
  // Only narrow screens show one section at a time; the tabs are hidden elsewhere.
  const [open, setOpen] = useState<string>('content');
  return (
    <main className="studio">
      <header className="studio-header">
        <Logo className="size-6" />
        <h1>Round QR Studio</h1>
      </header>
      <div className="studio-editor">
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
        <footer className="studio-footer">
          <a
            href="https://github.com/hlibsuslov/round-qr-studio"
            target="_blank"
            rel="noreferrer"
          >
            Source
          </a>
          <a href="/third-party-notices.txt" target="_blank" rel="noreferrer">
            Licenses
          </a>
        </footer>
      </div>
      <PreviewPanel studio={studio} />
    </main>
  );
}
