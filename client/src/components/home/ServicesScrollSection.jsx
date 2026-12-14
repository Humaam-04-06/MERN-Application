import {
  Layers01Icon,
  Mail01Icon,
  PackageDeliveredIcon,
  PackageOpenIcon,
  ShoppingCart01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/Button.jsx';
import './ServicesScrollSection.css';

gsap.registerPlugin(ScrollTrigger);

export const SERVICES_VIDEO_1080P =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/409763c0-95f4-49d3-a601-dc564d55072b.mp4';
export const SERVICES_VIDEO_720P =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/b3718419-7a0a-478d-bfb0-0ff8bef7f3f7.mp4';
export const SERVICES_VIDEO_POSTER =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/2307e4bf-be39-42b4-b579-e168aeccabf0.jpg';

const SERVICE_CARDS = [
  {
    key: 'stock',
    icon: PackageOpenIcon,
    titleLine1: 'Live Stock',
    titleLine2: 'Control',
    body: 'Track active product counts, pricing, search filters, and Cloudinary item photos in one live ledger.',
  },
  {
    key: 'categories',
    icon: Layers01Icon,
    titleLine1: 'Category',
    titleLine2: 'Structure',
    body: 'Organize inventory under clear categories so shoppers filter faster and staff keep stock tidy.',
  },
  {
    key: 'checkout',
    icon: ShoppingCart01Icon,
    titleLine1: 'Verified Cart',
    titleLine2: 'Checkout',
    body: 'Adjust item quantities in your cart and submit orders verified directly against warehouse availability.',
  },
  {
    key: 'tracking',
    icon: PackageDeliveredIcon,
    titleLine1: 'Order Lifecycle',
    titleLine2: 'Tracking',
    body: 'Move orders smoothly from pending and processing through shipped, delivered, or cancelled.',
  },
  {
    key: 'email',
    icon: Mail01Icon,
    titleLine1: 'Automated',
    titleLine2: 'SMTP Alerts',
    body: 'Nodemailer emails confirm signup links, password changes, new orders, and every status update.',
  },
];

const A_VIEWPORTS = 2.4;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getPreferredVideoSrc(width = typeof window !== 'undefined' ? window.innerWidth : 1440) {
  const conn = typeof navigator !== 'undefined' ? navigator.connection : undefined;
  const saveData = Boolean(conn?.saveData);
  const slowNet = conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g';
  return width <= 900 || saveData || slowNet ? SERVICES_VIDEO_720P : SERVICES_VIDEO_1080P;
}

function isReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function shouldEnableRecorder(search = '', isDev = import.meta.env.DEV) {
  if (!isDev) return false;
  return new URLSearchParams(search).get('rec') === '1';
}

export function ServicesScrollSection() {
  const trackRef = useRef(null);
  const sceneRef = useRef(null);
  const videoRef = useRef(null);
  const lettersRef = useRef(null);
  const stripRef = useRef(null);
  const speedRef = useRef(null);
  const cardRefs = useRef([]);

  const [videoSrc, setVideoSrc] = useState(() => getPreferredVideoSrc());
  const [nearScene, setNearScene] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [settled, setSettled] = useState(() =>
    typeof window !== 'undefined' ? isReducedMotion() : false
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearScene(true);
          io.disconnect();
        }
      },
      { rootMargin: '800px 0px' }
    );
    io.observe(track);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    const scene = sceneRef.current;
    const video = videoRef.current;
    const letters = lettersRef.current;
    const strip = stripRef.current;
    if (!track || !scene || !strip) return undefined;

    const reduced = isReducedMotion();
    const recMode = shouldEnableRecorder(window.location.search);
    let alive = true;

    const state = {
      vw: window.innerWidth || 1440,
      vh: window.innerHeight || 960,
      stripWidth: 1600,
      lettersWidth: 1400,
      travelA: (window.innerHeight || 960) * A_VIEWPORTS,
      travelB: (window.innerHeight || 960) * 1.4,
      curTime: 0,
      targetTime: 0,
      lastScrollY: window.scrollY || 0,
      lastTime: performance.now(),
      smoothedSpeed: 0,
      settled: reduced,
      recProgress: 0,
    };

    const measure = () => {
      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 960;
      const compact = vw <= 768 || vw <= vh;
      const u = compact ? Math.min(vw / 430, 1.4) : Math.min(vw / 1440, vh / 960);

      scene.style.setProperty('--u', `${u}px`);

      let clipW;
      let clipH;
      let clipLeft;
      let clipTop;
      let edgePx;

      if (compact) {
        clipW = 1.55 * vw;
        clipH = clipW * (9 / 16);
        clipLeft = 0.5 * vw - 0.4 * clipW;
        edgePx = 0.36 * vh;
        clipTop = edgePx - 0.448 * clipH;
      } else {
        const scale = Math.max(vw / 1920, vh / 1080);
        clipW = 1920 * scale;
        clipH = 1080 * scale;
        clipLeft = (vw - clipW) / 2;
        clipTop = (vh - clipH) / 2;
        edgePx = clipTop + 0.448 * clipH;
      }

      if (video) {
        video.style.width = `${clipW}px`;
        video.style.height = `${clipH}px`;
        video.style.left = `${clipLeft}px`;
        video.style.top = `${clipTop}px`;
      }

      scene.style.setProperty('--edge-px', `${edgePx}px`);

      state.vw = vw;
      state.vh = vh;
      state.stripWidth = strip.scrollWidth || 1600;
      state.lettersWidth = letters?.offsetWidth || vw;

      if (reduced) {
        track.style.height = `${vh}px`;
        scene.style.setProperty('--ph', '1');
        return;
      }

      const bViewports = ((state.stripWidth + 0.45 * vw) / vw) * 1.1;
      state.travelA = A_VIEWPORTS * vh;
      state.travelB = bViewports * vh;
      const nextHeight = `${Math.round(vh + state.travelA + state.travelB)}px`;
      if (track.style.height !== nextHeight) {
        track.style.height = nextHeight;
        ScrollTrigger.refresh();
      }

      const nextSrc = getPreferredVideoSrc(vw);
      setVideoSrc((prev) => (prev === nextSrc ? prev : nextSrc));
    };

    const seekVideoIfNeeded = () => {
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
      if (video.seeking) return;
      const clamped = clamp(state.curTime, 0, Math.max(0, video.duration - 1 / 48));
      if (Math.abs(clamped - video.currentTime) > 1 / 60) {
        try {
          video.currentTime = clamped;
        } catch {
          // Ignore seek errors while media buffers
        }
      }
    };

    let rafId = 0;

    const tick = (now) => {
      if (reduced || !alive) return;

      const rawDt = (now - state.lastTime) / 1000;
      state.lastTime = now;
      const dt = Math.max(0.008, rawDt);

      const rectTop = track.getBoundingClientRect().top;
      const totalTravel = Math.max(1, state.travelA + state.travelB);
      const localScroll = recMode
        ? state.recProgress * totalTravel
        : clamp(-rectTop, 0, totalTravel);

      const q = clamp(localScroll / Math.max(1, state.travelA), 0, 1);
      const r = clamp((localScroll - state.travelA) / Math.max(1, state.travelB), 0, 1);

      const duration =
        video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4.04;
      state.targetTime = q * Math.max(0, duration - 1 / 48);
      state.curTime += (state.targetTime - state.curTime) * 0.2;
      seekVideoIfNeeded();

      const nextSettled = q >= 0.94;
      if (nextSettled !== state.settled) {
        state.settled = nextSettled;
        scene.style.setProperty('--ph', nextSettled ? '1' : '0');
        setSettled(nextSettled);
      }

      if (!recMode) {
        const currentY = window.scrollY || 0;
        if (rawDt > 0.1) {
          state.lastScrollY = currentY;
          state.smoothedSpeed *= 0.85;
        } else {
          const deltaY = Math.abs(currentY - state.lastScrollY);
          state.lastScrollY = currentY;
          const instantSpeed = Math.min(99, deltaY / dt / 32);
          state.smoothedSpeed += (instantSpeed - state.smoothedSpeed) * 0.14;
        }
      }

      if (speedRef.current) {
        const formatted = String(Math.min(99, Math.round(state.smoothedSpeed))).padStart(2, '0');
        speedRef.current.textContent = `${formatted} KM/H`;
      }

      const stripX = state.vw - r * (state.stripWidth + 0.45 * state.vw);
      strip.style.transform = `translate3d(${stripX}px, 0, 0)`;

      if (letters) {
        const lettersX = state.vw - r * (state.lettersWidth + state.vw);
        letters.style.transform = `translate3d(${lettersX}px, 0, 0)`;
      }

      for (const card of cardRefs.current) {
        if (!card) continue;
        const cardLeft = card.getBoundingClientRect().left;
        const s = clamp((0.98 - cardLeft / state.vw) / 0.3, -0.4, 1.6) * 100;
        card.style.setProperty('--s', `${s}%`);
      }

      rafId = requestAnimationFrame(tick);
    };

    const handleSeeked = () => seekVideoIfNeeded();
    video?.addEventListener('seeked', handleSeeked);

    if (recMode) {
      window.__recTime = (mediaEl, t) => {
        const total = 11;
        const p = clamp(t / total, 0, 1);
        const eased = p <= 0.04 ? 0 : p >= 0.96 ? 1 : (p - 0.04) / 0.92;
        state.recProgress = eased;
        state.smoothedSpeed = p > 0.04 && p < 0.96 ? 42 : 0;
        const totalTravel = state.travelA + state.travelB;
        const targetTop = track.offsetTop + eased * totalTravel;
        window.scrollTo(0, targetTop);
        const dur = mediaEl?.duration || 4.04;
        const q = clamp((eased * totalTravel) / Math.max(1, state.travelA), 0, 1);
        return q * Math.max(0, dur - 1 / 48);
      };
    }

    measure();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (alive) measure();
          })
        : null;
    observer?.observe(strip);
    if (letters) observer?.observe(letters);

    document.fonts?.ready?.then(() => {
      if (alive) measure();
    });

    if (reduced) {
      scene.style.setProperty('--ph', '1');
      setSettled(true);
    } else {
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener('resize', measure, { passive: true });
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      video?.removeEventListener('seeked', handleSeeked);
      if (recMode) {
        delete window.__recTime;
      }
    };
  }, []);

  return (
    <div ref={trackRef} className="svc-track" data-testid="services-scroll-track">
      <section
        ref={sceneRef}
        data-testid="services-scene"
        aria-labelledby="services-scroll-heading"
        className="svc-scene"
      >
        {!videoError ? (
          <video
            ref={videoRef}
            data-testid="services-scroll-video"
            className="svc-video"
            src={videoSrc}
            poster={SERVICES_VIDEO_POSTER}
            muted
            playsInline
            preload={nearScene ? 'auto' : 'metadata'}
            autoPlay={false}
            onError={() => setVideoError(true)}
          />
        ) : (
          <div data-testid="services-video-fallback" className="svc-video-fallback" role="status">
            Preview clip unavailable offline.
          </div>
        )}

        <div ref={lettersRef} className="svc-letters" aria-hidden="true">
          STOW SERVICES
        </div>

        <div
          ref={speedRef}
          data-testid="services-speed-readout"
          className="svc-speed"
          aria-hidden="true"
        >
          00 KM/H
        </div>

        <div className="svc-band">
          <div ref={stripRef} className="svc-strip">
            <div className="svc-lead">
              <h2 id="services-scroll-heading" className="svc-headline">
                EVERY ITEM YOUR{' '}
                <br />
                STOCKROOM MOVES.{' '}
                <span className="svc-headline-accent">TRACKED END TO END.</span>
              </h2>
              <div className="svc-lead-copy">
                <p>
                  From catalog updates and category rules to checkout validation, STOW keeps every
                  shelf unit counted cleanly.
                </p>
                <p>
                  Built-in Nodemailer alerts follow signup verification, password resets, confirmed
                  orders, and live dispatch updates.
                </p>
              </div>
            </div>

            {SERVICE_CARDS.map((card, idx) => (
              <article
                key={card.key}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                className="svc-card"
              >
                <span className="svc-card-icon" aria-hidden="true">
                  <HugeiconsIcon icon={card.icon} strokeWidth={1.5} />
                </span>
                <div className="svc-card-reveal">
                  <h3 className="svc-card-title">
                    {card.titleLine1}{' '}
                    <br />
                    {card.titleLine2}
                  </h3>
                  <p className="svc-card-body mt-2">{card.body}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="svc-pill" inert={!settled} aria-hidden={!settled}>
            <Button asChild variant="accent" size="md">
              <Link to="/products">Explore live catalog</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
