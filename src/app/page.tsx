import Link from 'next/link';
import { Dice5, SlidersHorizontal, Play } from 'lucide-react';
import { Landscape } from '@/components/landscape';
import { KitCards } from '@/components/kit-cards';
import { FeaturedVideo } from '@/components/featured-video';

export default function HomePage() {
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
            <span>Arc Randoms.</span>
          </h1>
          <p>ARC Raiders kit and custom randomizers.</p>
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
        <section className="custom-banner">
          <div>
            <h2>Custom Randomizers</h2>
            <p>Choose item pools, fixed items, attachments, and quantity ranges.</p>
          </div>
          <Link href="/custom" className="button button-light">
            <SlidersHorizontal size={17} />
            Create a randomizer
          </Link>
          <div className="banner-stripes" aria-hidden="true" />
        </section>
        <section className="thanks-section">
          <div className="thanks-copy">
            <h2>
              Special Thanks to <span>JFritz.</span>
            </h2>
            <p>Inspired by JFritz’s paid kit video.</p>
            <div className="thanks-video-label">
              <Play size={17} />
              <strong>Paid Kits Could Save ARC Raiders</strong>
            </div>
          </div>
          <FeaturedVideo />
        </section>
      </div>
    </>
  );
}
