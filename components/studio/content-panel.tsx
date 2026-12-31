import {
  CalendarDays,
  Check,
  ContactRound,
  Copy,
  FileText,
  Link,
  Mail,
  MessageSquare,
  Phone,
  Wifi,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MAX_QR_BYTES } from '@/lib/qr-content';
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

const limit = MAX_QR_BYTES.toLocaleString('en-US');

export function ContentPanel({ studio }: { studio: Studio }) {
  const { contentType, setContentType, content, fields, setFields } = studio;
  const { payload, error, bytes } = content;
  const { copy, status } = useCopy(error ? '' : payload);
  return (
    <>
      <fieldset>
        <legend className="section-label">Content</legend>
        <div className="grid grid-cols-4 gap-2">
          {CONTENT_TYPES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setContentType(value)}
              aria-pressed={contentType === value}
              className="content-choice visual-choice"
            >
              <Icon className="size-6" strokeWidth={1.6} aria-hidden="true" />
              <span className="text-[11px] opacity-75">{label}</span>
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
        <output
          id="content-feedback"
          className={`mt-2 block text-xs leading-5 break-words ${error ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {error ||
            (payload
              ? `${bytes.toLocaleString('en-US')} / ${limit} bytes`
              : `Maximum ${limit} encoded bytes. Text in any language is supported.`)}
        </output>
        {payload && !error && (
          <div className="encoded-data">
            <code className="min-w-0 flex-1 truncate">
              {`${payload.slice(0, 180)}${payload.length > 180 ? '…' : ''}`}
            </code>
            <Button
              variant="ghost"
              className="size-11"
              aria-label="Copy encoded data"
              onClick={copy}
            >
              {status === 'success' ? <Check /> : <Copy />}
            </Button>
          </div>
        )}
        <output
          className={`block text-xs ${status === 'error' ? 'text-destructive' : 'sr-only'}`}
        >
          {status === 'error'
            ? 'Could not copy. Check clipboard access and try again.'
            : status === 'success'
              ? 'Copied to clipboard.'
              : ''}
        </output>
      </section>
    </>
  );
}
