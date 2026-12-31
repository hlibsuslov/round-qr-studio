import type { Dispatch, SetStateAction } from 'react';
import type { ContentType, FieldName, Fields } from '@/lib/qr-content';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

function Field({
  label,
  name,
  fields,
  setFields,
  type = 'text',
  placeholder,
  multiline = false,
  disabled = false,
  min,
}: {
  label: string;
  name: FieldName;
  fields: Fields;
  setFields: Dispatch<SetStateAction<Fields>>;
  type?: string;
  placeholder?: string;
  multiline?: boolean;
  disabled?: boolean;
  min?: string;
}) {
  const shared = {
    name,
    value: fields[name],
    placeholder,
    disabled,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => setFields((current) => ({ ...current, [name]: event.target.value })),
  };
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">
        {label}
      </span>
      {multiline ? (
        <Textarea className="min-h-24 rounded-sm bg-background" {...shared} />
      ) : (
        <Input
          className="h-10 rounded-sm bg-background"
          type={type}
          min={min}
          {...shared}
        />
      )}
    </label>
  );
}

export function ContentFields({
  type,
  fields,
  setFields,
}: {
  type: ContentType;
  fields: Fields;
  setFields: Dispatch<SetStateAction<Fields>>;
}) {
  if (type === 'url')
    return (
      <Field
        label="Website address"
        name="url"
        fields={fields}
        setFields={setFields}
        placeholder="example.com"
        type="url"
      />
    );
  if (type === 'text')
    return (
      <label htmlFor="plain-text" className="block">
        <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">
          Plain text
        </span>
        <Textarea
          id="plain-text"
          className="min-h-24 rounded-sm bg-white"
          value={fields.text}
          placeholder="Type anything you want to share"
          onChange={(event) =>
            setFields((current) => ({ ...current, text: event.target.value }))
          }
        />
      </label>
    );
  if (type === 'email')
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Recipient email"
          name="email"
          fields={fields}
          setFields={setFields}
          placeholder="hello@example.com"
          type="email"
        />
        <Field
          label="Subject"
          name="subject"
          fields={fields}
          setFields={setFields}
          placeholder="Hello"
        />
        <div className="sm:col-span-2">
          <Field
            label="Message"
            name="body"
            multiline
            fields={fields}
            setFields={setFields}
            placeholder="Optional pre-filled message"
          />
        </div>
      </div>
    );
  if (type === 'phone')
    return (
      <Field
        label="Phone number"
        name="phone"
        fields={fields}
        setFields={setFields}
        placeholder="+1 555 123 4567"
        type="tel"
      />
    );
  if (type === 'sms')
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Phone number"
          name="smsPhone"
          fields={fields}
          setFields={setFields}
          placeholder="+1 555 123 4567"
          type="tel"
        />
        <Field
          label="Message"
          name="smsBody"
          multiline
          fields={fields}
          setFields={setFields}
          placeholder="Optional message"
        />
      </div>
    );
  if (type === 'wifi')
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Network name (SSID)"
          name="ssid"
          fields={fields}
          setFields={setFields}
          placeholder="Studio Wi-Fi"
        />
        <Field
          label="Password"
          name="password"
          disabled={fields.encryption === 'nopass'}
          fields={fields}
          setFields={setFields}
          placeholder="Network password"
        />
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">
            Security
          </span>
          <Select
            value={fields.encryption}
            onValueChange={(value) =>
              value &&
              setFields((current) => ({
                ...current,
                encryption: value,
              }))
            }
          >
            <SelectTrigger
              aria-label="Wi-Fi security"
              className="h-10 w-full rounded-sm bg-white px-3"
            >
              <SelectValue>
                {fields.encryption === 'WPA'
                  ? 'WPA / WPA2'
                  : fields.encryption === 'nopass'
                    ? 'No password'
                    : 'WEP'}
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              className="rounded-sm p-1 shadow-md"
            >
              <SelectItem value="WPA" className="py-2.5">
                WPA / WPA2
              </SelectItem>
              <SelectItem value="WEP" className="py-2.5">
                WEP
              </SelectItem>
              <SelectItem value="nopass" className="py-2.5">
                No password
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-end gap-2 pb-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={fields.hidden === 'true'}
            onChange={(event) =>
              setFields((current) => ({
                ...current,
                hidden: String(event.target.checked),
              }))
            }
          />
          Hidden network
        </label>
      </div>
    );
  if (type === 'contact')
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="First name"
          name="firstName"
          fields={fields}
          setFields={setFields}
          placeholder="Alex"
        />
        <Field
          label="Last name"
          name="lastName"
          fields={fields}
          setFields={setFields}
          placeholder="Morgan"
        />
        <Field
          label="Company"
          name="company"
          fields={fields}
          setFields={setFields}
          placeholder="Company"
        />
        <Field
          label="Job title"
          name="jobTitle"
          fields={fields}
          setFields={setFields}
          placeholder="Product designer"
        />
        <Field
          label="Phone"
          name="contactPhone"
          fields={fields}
          setFields={setFields}
          placeholder="+1 555 123 4567"
          type="tel"
        />
        <Field
          label="Email"
          name="contactEmail"
          fields={fields}
          setFields={setFields}
          placeholder="alex@example.com"
          type="email"
        />
        <Field
          label="Website"
          name="website"
          fields={fields}
          setFields={setFields}
          placeholder="https://example.com"
        />
        <Field
          label="Address"
          name="address"
          fields={fields}
          setFields={setFields}
          placeholder="Street, city, country"
        />
      </div>
    );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field
        label="Event title"
        name="eventTitle"
        fields={fields}
        setFields={setFields}
        placeholder="Design review"
      />
      <Field
        label="Location"
        name="eventLocation"
        fields={fields}
        setFields={setFields}
        placeholder="Meeting room or address"
      />
      <Field
        label="Starts"
        name="eventStart"
        fields={fields}
        setFields={setFields}
        type="datetime-local"
      />
      <Field
        label="Ends"
        name="eventEnd"
        min={fields.eventStart || undefined}
        fields={fields}
        setFields={setFields}
        type="datetime-local"
      />
      <div className="sm:col-span-2">
        <Field
          label="Description"
          name="eventDescription"
          multiline
          fields={fields}
          setFields={setFields}
          placeholder="Optional event details"
        />
      </div>
    </div>
  );
}
