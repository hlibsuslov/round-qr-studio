import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

const CURATED_ICONS = [
  'mdi:account',
  'mdi:web',
  'mdi:email',
  'mdi:phone',
  'mdi:wifi',
  'mdi:map-marker',
  'mdi:calendar',
  'mdi:heart',
  'mdi:star',
  'mdi:instagram',
  'mdi:linkedin',
  'mdi:cart',
  'mdi:ticket',
  'mdi:coffee',
  'mdi:food',
  'mdi:music',
  'mdi:camera',
  'mdi:briefcase',
  'mdi:home',
  'mdi:airplane',
  'mdi:gift',
  'mdi:lightning-bolt',
  'mdi:check-circle',
  'mdi:arrow-right',
];

export function IconPicker({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (icon: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({
    query: '',
    icons: [] as string[],
    error: false,
  });
  const cleanQuery = query.trim();
  const loading = cleanQuery.length >= 2 && results.query !== cleanQuery;
  const searchError = results.query === cleanQuery && results.error;
  const visibleResults =
    cleanQuery.length < 2
      ? CURATED_ICONS
      : results.query === cleanQuery
        ? results.icons
        : [];

  useEffect(() => {
    if (!open || cleanQuery.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(
        `https://api.iconify.design/search?query=${encodeURIComponent(cleanQuery)}&limit=96`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(12000),
          ]),
        },
      )
        .then(async (response) => {
          if (!response.ok) throw new Error('Icon search unavailable');
          return (await response.json()) as { icons?: string[] };
        })
        .then((data) => {
          if (!controller.signal.aborted)
            setResults({
              query: cleanQuery,
              icons: data.icons ?? [],
              error: false,
            });
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setResults({ query: cleanQuery, icons: [], error: true });
        });
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cleanQuery, open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="icon-picker-trigger h-[72px] min-w-0 flex-1 justify-center rounded-sm bg-white px-3"
          />
        }
      >
        {selected ? (
          <>
            <Icon icon={selected} className="size-5" />
            <span className="min-w-0 truncate">{selected}</span>
          </>
        ) : (
          <>
            <Search />
            <span>Browse icons</span>
          </>
        )}
      </DialogTrigger>
      <DialogContent className="icon-dialog flex max-h-[calc(100dvh-2rem)] flex-col gap-3 overflow-hidden rounded-sm p-0 md:h-[520px] md:max-w-[640px]">
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-14">
          <DialogTitle className="text-base">Choose a center icon</DialogTitle>
          <DialogDescription className="sr-only">
            Search Iconify and select an icon for the center of your QR code.
          </DialogDescription>
        </DialogHeader>
        <div className="shrink-0 px-5">
          <label
            htmlFor="icon-search"
            className="flex h-12 items-center gap-2 rounded-sm border bg-white px-3"
          >
            <Search className="size-4 text-muted-foreground" />
            <Input
              id="icon-search"
              aria-label="Search icons"
              className="h-full border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
              value={query}
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search icons: coffee, camera, arrow…"
            />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          {loading ? (
            <div className="grid min-h-56 place-items-center text-sm text-muted-foreground">
              Searching Iconify…
            </div>
          ) : visibleResults.length ? (
            <div className="grid grid-cols-6 gap-2 pt-3 sm:grid-cols-8">
              {visibleResults.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  title={icon}
                  aria-label={icon}
                  onClick={() => {
                    onSelect(icon);
                    setOpen(false);
                  }}
                  className="grid aspect-square place-items-center rounded-sm border bg-background text-foreground hover:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon icon={icon} className="size-6" />
                </button>
              ))}
            </div>
          ) : (
            <div className="grid min-h-56 place-items-center text-sm text-muted-foreground">
              {searchError
                ? 'Icon search is unavailable. Try another keyword or choose a suggested icon by clearing the search.'
                : 'No icons found. Try another keyword.'}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
