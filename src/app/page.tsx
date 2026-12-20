import Link from 'next/link';
import { Dice5, SlidersHorizontal, Play } from 'lucide-react';
import { Landscape } from '@/components/landscape';
import { KitCards } from '@/components/kit-cards';
import { RollLink } from '@/components/roll-link';
import { FeaturedVideo } from '@/components/featured-video';
import { HomeRandomizerArt } from '@/components/home-randomizer-art';
import { HomeSupport } from '@/components/home-support';
import { supportConfig } from '@/lib/server/support';
import { DEFAULT_FEATURED_VIDEO, resolveFeaturedVideoId } from '@/lib/youtube';

export default function HomePage() {
  const featuredId = resolveFeaturedVideoId(process.env.NEXT_PUBLIC_JFRITZ_VIDEO_ID);
  const featuredTitle =
    featuredId === DEFAULT_FEATURED_VIDEO.id ? DEFAULT_FEATURED_VIDEO.title : 'Featured video';
  return (
    <>
      <section className="hero home-hero">
        <div className="hero-art">
          <Landscape />
        </div>
        <div className="hero-shade" />
        <div className="hero-content page-width">
          <h1>
            Welcome to
            <br />
            <span>Arc Randoms</span>
          </h1>
          <p>ARC Raiders kit randomizers.</p>
          <div className="hero-actions">
            <a className="button button-primary" href="#choose-kit">
              <Dice5 size={18} />
              Choose a kit
            </a>
            <Link className="hero-secondary" href="/custom">
              <SlidersHorizontal size={17} />
              Custom randomizers
            </Link>
          </div>
        </div>
      </section>
      <div className="page-width home-content">
        <section id="choose-kit" className="kit-section">
          <div className="section-heading">
            <h2>Paid Kits</h2>
          </div>
          <KitCards />
        </section>
        <section
          className="custom-banner randomizer-promo true-randomizer-banner"
          aria-labelledby="true-randomizer-title"
        >
          <div className="randomizer-promo-art" aria-hidden="true">
            <HomeRandomizerArt variant="true" />
          </div>
          <div className="randomizer-promo-copy">
            <h2 id="true-randomizer-title">True Randomizer</h2>
            <p>All weapons. Levels 1–4. Random attachments and a full set of supplies.</p>
            <RollLink href="/true-randomizer" className="button button-light">
              <Dice5 size={18} />
              Roll a true randomizer
            </RollLink>
          </div>
          <div className="banner-stripes" aria-hidden="true" />
        </section>
        <section
          className="custom-banner randomizer-promo"
          aria-labelledby="custom-randomizer-title"
        >
          <div className="randomizer-promo-art" aria-hidden="true">
            <HomeRandomizerArt variant="custom" />
          </div>
          <div className="randomizer-promo-copy">
            <h2 id="custom-randomizer-title">Custom Randomizers</h2>
            <p>Choose item pools, fixed items, attachments, and quantity ranges.</p>
            <Link href="/custom" className="button button-light">
              <SlidersHorizontal size={17} />
              Create a randomizer
            </Link>
          </div>
          <div className="banner-stripes" aria-hidden="true" />
        </section>
        <section className="thanks-section">
          <div className="thanks-copy">
            <h2>
              Special Thanks to <span>JFritts.</span>
            </h2>
            <p>Inspired by JFritts Games’ paid kit video.</p>
            <div className="thanks-video-label">
              <Play size={17} />
              <strong>{featuredTitle}</strong>
            </div>
          </div>
          <FeaturedVideo />
        </section>
        <HomeSupport config={supportConfig()} />
      </div>
    </>
  );
}
