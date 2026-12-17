import { safeUrl } from '@/lib/content-safety';

interface FramePhoto {
  url: string;
  caption: string;
  credit: string;
  alt?: string;
}

export function FixedPhotoFrame({ photos, slots, creditLabel = 'Credit:' }: {
  photos: FramePhoto[];
  slots: number;
  creditLabel?: string;
}) {
  const visible = photos.filter(photo => photo.url).slice(0, slots);
  if (!visible.length) return null;

  return (
    <div className={`grid gap-2 ${visible.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {visible.map((photo, index) => (
        <figure key={`${photo.url}-${index}`} className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          <img
            src={safeUrl(photo.url, '/brand/sunrise-news-logo.jpg')}
            alt={photo.alt || photo.caption}
            className={`w-full object-cover ${visible.length === 1 ? 'aspect-[16/9]' : 'aspect-[4/3]'}`}
          />
          {(photo.caption || photo.credit) && (
            <figcaption className="space-y-1 p-2 text-xs text-slate-600">
              {photo.caption && <p>{photo.caption}</p>}
              {photo.credit && <p>{creditLabel} {photo.credit}</p>}
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  );
}
