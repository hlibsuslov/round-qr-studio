import {
  CalendarDays,
  ContactRound,
  FileText,
  Link,
  Mail,
  MessageSquare,
  Phone,
  Wifi,
} from 'lucide-react';
import { STYLE_BYTES } from '@/lib/studio/presets';
import { ContentFields } from './content-fields';
import { useCopy } from './use-copy';
import type { Studio } from './use-studio';

const CONTENT_TYPES = [
  { value: 'url', label: 'Link', icon: Link },
  { value: 'text', label: 'Text', icon: FileText },
  { value: 'email', label: 'Email', icon: Mail },
  { value: 'phone', label: 'Phone', icon: Phone },
  { value: 'sms', label: 'SMS', icon: MessageSquare },
  { value: 'wifi', label: 'Wi-Fi', icon: Wifi },
  { value: 'contact', label: 'Contact', icon: ContactRound },
  { value: 'event', label: 'Event', icon: CalendarDays },
] as const;

export function ContentPanel({ studio }: { studio: Studio }) {
  const { contentType, setContentType, content, fields, setFields } = studio;
  const { payload, error, bytes } = content;
  const { copy, status } = useCopy(error ? '' : payload);
  const most = STYLE_BYTES[studio.design.style];
  // Numbers matter only when the room runs out.
  const room =
    bytes > most * 0.7
      ? `${bytes.toLocaleString('en-US')} / ${most.toLocaleString('en-US')} bytes`
      : '';
  const composed = contentType !== 'url' && contentType !== 'text';
  return (
    <>
      <fieldset>
        <legend className="sr-only">Content</legend>
        <div className="choices choices-spread">
          {CONTENT_TYPES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setContentType(value)}
              aria-pressed={contentType === value}
              title={label}
              className="content-choice choice"
            >
              <Icon strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">{label}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <section aria-label="QR content" aria-describedby="content-feedback">
        <ContentFields
          type={contentType}
          fields={fields}
          setFields={setFields}
        />
        <div className="content-notes">
          <output
            id="content-feedback"
            className={error ? 'text-destructive' : undefined}
          >
            {error ||
              room ||
              (status === 'error'
                ? 'Could not copy. Check clipboard access.'
                : '')}
          </output>
          {composed && payload && !error && (
            <button
              type="button"
              className="text-button"
              aria-label="Copy encoded data"
              onClick={copy}
            >
              {status === 'success' ? 'Copied' : 'Copy data'}
            </button>
          )}
        </div>
      </section>
    </>
  );
}
