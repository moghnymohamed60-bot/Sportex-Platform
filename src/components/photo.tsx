import { getImageProps } from 'next/image';
import { useTranslations } from 'next-intl';
import { findImage, imagePath, WIDTHS } from '@/lib/images';

interface PhotoProps {
  /** The image_id stored in the database. */
  id: string | null | undefined;
  /** How wide the photo is shown, for example "(min-width: 768px) 33vw, 100vw". */
  sizes: string;
  /** Sets the size and corners of the frame. The photo fills it. */
  className?: string;
  /** First screen: load at once. "preload" is only for the login hero. */
  loading?: 'lazy' | 'eager' | 'preload';
  /** The text beside the photo already says what it shows. */
  decorative?: boolean;
}

/** A photo from the manifest, or a plain branded tile when the slot has none. */
export function Photo({ id, sizes, className = '', loading = 'lazy', decorative }: PhotoProps) {
  const t = useTranslations('photos');
  const image = findImage(id);
  if (!image) return <PhotoTile className={className} />;

  const { width, height, position, blur } = image.file;
  const props = (format: 'avif' | 'webp') =>
    getImageProps({
      src: imagePath(image, 1600, format),
      alt: decorative || !image.altText ? '' : t(image.id),
      width,
      height,
      sizes,
      loader: ({ width: wanted }) =>
        imagePath(image, WIDTHS.find((w) => w >= wanted) ?? 1600, format),
      ...(loading === 'preload' ? { loading: 'eager', fetchPriority: 'high' } : { loading }),
    }).props;

  return (
    <picture
      className={`block overflow-hidden bg-cover ${className}`}
      style={{ backgroundImage: `url(${blur})`, backgroundPosition: position }}
    >
      <source type="image/avif" srcSet={props('avif').srcSet} sizes={sizes} />
      {/* eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element -- the props include alt */}
      <img
        {...props('webp')}
        className="size-full object-cover"
        style={{ objectPosition: position }}
      />
    </picture>
  );
}

function PhotoTile({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      data-photo-tile
      className={`flex items-center justify-center bg-tint text-ink ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18M3 12h18" />
      </svg>
    </div>
  );
}
