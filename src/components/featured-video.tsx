'use client';
import { useEffect, useState } from 'react';
import { ExternalLink, Play, Video } from 'lucide-react';
import { DEFAULT_FEATURED_VIDEO, resolveFeaturedVideoId } from '@/lib/youtube';
export function FeaturedVideo() {
  const candidate = process.env.NEXT_PUBLIC_JFRITZ_VIDEO_ID;
  const id = resolveFeaturedVideoId(candidate);
  const title = id === DEFAULT_FEATURED_VIDEO.id ? DEFAULT_FEATURED_VIDEO.title : 'Featured video';
  const channel = id === DEFAULT_FEATURED_VIDEO.id ? DEFAULT_FEATURED_VIDEO.channel : 'YouTube';
  const thumbnail =
    id === DEFAULT_FEATURED_VIDEO.id
      ? '/videos/jfritts-HHL75bBPtGc.jpg'
      : id
        ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
        : null;
  const [load, setLoad] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!load || ready || failed) return;
    const timeout = setTimeout(() => setFailed(true), 15_000);
    return () => clearTimeout(timeout);
  }, [load, ready, failed]);
  return (
    <div>
      <div className="featured-video" aria-busy={load && !ready && !failed}>
        {id && load && !failed ? (
          <>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
              title={`${channel} — ${title}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setReady(true)}
              onError={() => setFailed(true)}
            />
            {!ready && (
              <div className="video-pending" role="status">
                Loading video…
              </div>
            )}
          </>
        ) : (
          <div className="video-placeholder">
            {thumbnail && !thumbnailFailed ? (
              <img
                className="video-thumbnail"
                src={thumbnail}
                alt={`Thumbnail for ${title} by ${channel}`}
                width={1280}
                height={720}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setThumbnailFailed(true)}
              />
            ) : (
              <div className="video-thumbnail-fallback" aria-hidden="true">
                <Video size={48} />
              </div>
            )}
            {id && !failed ? (
              <button
                className="play-button"
                aria-label={`Play ${title} by ${channel}`}
                onClick={() => setLoad(true)}
              >
                <Play fill="currentColor" size={28} />
              </button>
            ) : (
              <div className="video-pending" role="status">
                <Video size={22} />
                <strong>
                  {failed ? 'The video player could not load' : 'Video link coming soon'}
                </strong>
                <span>
                  {failed
                    ? 'Use the YouTube link below to watch.'
                    : 'The original upload has not been configured.'}
                </span>
              </div>
            )}
            <span className="video-caption">
              {title} <span>JFritts</span>
            </span>
          </div>
        )}
      </div>
      {id && (
        <a
          className="text-button"
          href={`https://www.youtube.com/watch?v=${id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Watch on YouTube <ExternalLink size={14} />
        </a>
      )}
    </div>
  );
}
