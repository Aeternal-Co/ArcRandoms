'use client';
import { useState } from 'react';
import { Play, Video } from 'lucide-react';
export function FeaturedVideo() {
  const candidate = process.env.NEXT_PUBLIC_JFRITZ_VIDEO_ID;
  const id = candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  const [load, setLoad] = useState(false);
  return (
    <div className="featured-video">
      {id && load ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
          title="JFritz — Paid Kits Could Save ARC Raiders"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <div className="video-placeholder">
          <div className="video-art" aria-hidden="true">
            <span>
              TAKE A<br />
              CHANCE.
            </span>
            <div className="video-color-bars">
              <i />
              <i />
              <i />
            </div>
          </div>
          {id ? (
            <button
              className="play-button"
              aria-label="Play Paid Kits Could Save ARC Raiders by JFritz"
              onClick={() => setLoad(true)}
            >
              <Play fill="currentColor" size={28} />
            </button>
          ) : (
            <div className="video-pending">
              <Video size={22} />
              <strong>Video link coming soon</strong>
              <span>We’re verifying the original JFritz upload.</span>
            </div>
          )}
          <span className="video-caption">
            PAID KITS COULD SAVE ARC RAIDERS <span>JFritz</span>
          </span>
        </div>
      )}
    </div>
  );
}
