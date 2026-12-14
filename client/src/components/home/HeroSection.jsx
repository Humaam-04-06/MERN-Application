import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import heroStowArtwork from '../../assets/hero-stow.webp';
import { Button } from '../ui/Button.jsx';
import './HeroSection.css';

gsap.registerPlugin(ScrollTrigger);

export function getPhonePillHeight(viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 390) {
  return Math.max(120, Math.round((viewportWidth - 40) / 1.85));
}

const FLOW_STROKES = [
  { d: 'M -40 780 C 260 640, 480 790, 860 520 S 1340 240, 1540 80', width: 1.4, opacity: 0.45, variant: '' },
  { d: 'M -60 710 C 220 560, 520 710, 880 460 S 1320 200, 1540 40', width: 2.8, opacity: 0.32, variant: 'wave-soft' },
  { d: 'M -20 840 C 310 680, 560 830, 920 570 S 1340 310, 1520 140', width: 2.1, opacity: 0.48, variant: '' },
  { d: 'M 40 900 C 350 740, 620 880, 980 620 S 1360 360, 1560 210', width: 3.6, opacity: 0.28, variant: 'wave-ink' },
  { d: 'M -80 620 C 180 480, 440 620, 790 380 S 1260 150, 1500 -20', width: 1.7, opacity: 0.4, variant: 'wave-soft' },
  { d: 'M -40 520 C 210 390, 460 510, 810 290 S 1240 80, 1480 -60', width: 2.4, opacity: 0.3, variant: 'wave-ink' },
  { d: 'M 140 940 C 420 790, 720 910, 1080 660 S 1400 410, 1580 280', width: 1.5, opacity: 0.5, variant: '' },
  { d: 'M 280 960 C 560 820, 820 930, 1140 700 S 1420 470, 1590 350', width: 3.1, opacity: 0.25, variant: 'wave-soft' },
  { d: 'M -100 430 C 140 300, 390 420, 740 210 S 1180 20, 1420 -80', width: 1.3, opacity: 0.36, variant: '' },
  { d: 'M 420 960 C 680 840, 920 920, 1210 740 S 1440 540, 1600 440', width: 2.2, opacity: 0.38, variant: 'wave-ink' },
  { d: 'M 60 660 C 320 530, 590 660, 940 430 S 1350 180, 1550 20', width: 3.8, opacity: 0.24, variant: 'wave-soft' },
  { d: 'M -50 860 C 280 710, 540 850, 910 600 S 1320 340, 1520 170', width: 1.2, opacity: 0.52, variant: '' },
  { d: 'M 190 790 C 450 650, 730 780, 1060 540 S 1390 290, 1570 110', width: 2.6, opacity: 0.34, variant: 'wave-soft' },
  { d: 'M -20 350 C 200 220, 440 340, 760 140 S 1180 -30, 1380 -100', width: 1.9, opacity: 0.28, variant: 'wave-ink' },
  { d: 'M 540 970 C 790 860, 1020 930, 1290 780 S 1480 610, 1610 520', width: 2.9, opacity: 0.3, variant: '' },
];

export function HeroSection() {
  const trackRef = useRef(null);
  const stageRef = useRef(null);
  const wordmarkRef = useRef(null);
  const pillRef = useRef(null);
  const imgRef = useRef(null);
  const hairlineRef = useRef(null);
  const paperRef = useRef(null);
  const hintRef = useRef(null);
  const footerRef = useRef(null);
  const ruleRef = useRef(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!track || !stage) return undefined;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) {
      return undefined;
    }

    const lenis = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
    });

    const onLenisScroll = () => ScrollTrigger.update();
    lenis.on('scroll', onLenisScroll);

    const tick = (time) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      const buildTimeline = (isPhone) => {
        const wordmark = wordmarkRef.current;
        const pill = pillRef.current;
        const image = imgRef.current;
        const hairline = hairlineRef.current;
        const paper = paperRef.current;
        const hint = hintRef.current;
        const footer = footerRef.current;
        const rule = ruleRef.current;

        if (!wordmark || !pill) return;

        // Initial resting hairline state before user scrolls
        gsap.set(paper, { opacity: 0 });
        gsap.set(hairline, { opacity: 1 });
        gsap.set(footer, { opacity: 0, yPercent: 120 });
        gsap.set(rule, { scaleX: 0 });
        gsap.set(hint, { opacity: 0.78 });
        gsap.set(image, { scale: 1.08 });
        gsap.set(wordmark, { gap: isPhone ? '0.03em' : '0.026em' });

        if (isPhone) {
          gsap.set(pill, { height: 2, clipPath: 'inset(0% 50%)' });
        } else {
          gsap.set(pill, { width: '0.012em', clipPath: 'inset(50% 0%)' });
        }

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: track,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.85,
            pin: stage,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        // 0.00 -> 0.14: Hairline draws from center, scroll hint fades
        tl.to(pill, { clipPath: 'inset(0% 0%)', duration: 0.14, ease: 'power2.out' }, 0);
        tl.to(hint, { opacity: 0, y: 12, duration: 0.16, ease: 'power1.out' }, 0.02);

        // 0.14 -> 0.30: Slit opens & hairline overlay fades out cleanly
        if (isPhone) {
          tl.to(pill, { height: () => Math.round(getPhonePillHeight() * 0.1), duration: 0.16, ease: 'power2.inOut' }, 0.14);
        } else {
          tl.to(pill, { width: '0.16em', duration: 0.16, ease: 'power2.inOut' }, 0.14);
        }
        tl.to(hairline, { opacity: 0, duration: 0.16, ease: 'power1.out' }, 0.14);

        // 0.30 -> 0.58: Opens to circle; halves glide outward; paper background fades in
        if (isPhone) {
          tl.to(pill, { height: () => Math.round(getPhonePillHeight() * 0.55), duration: 0.28, ease: 'power2.inOut' }, 0.3);
          tl.to(wordmark, { gap: '0.06em', duration: 0.28, ease: 'power2.out' }, 0.3);
        } else {
          tl.to(pill, { width: '1.81em', duration: 0.28, ease: 'power2.inOut' }, 0.3);
          tl.to(wordmark, { gap: '0.05em', duration: 0.28, ease: 'power2.out' }, 0.3);
        }
        tl.to(paper, { opacity: 1, duration: 0.36, ease: 'power1.out' }, 0.36);

        // 0.58 -> 1.00: Wide stadium pill + image settle + centered rule + bottom footer
        if (isPhone) {
          tl.to(pill, { height: () => getPhonePillHeight(), duration: 0.42, ease: 'power3.out' }, 0.58);
          tl.to(wordmark, { gap: '0.1em', duration: 0.42, ease: 'power2.out' }, 0.58);
        } else {
          tl.to(pill, { width: '3.62em', duration: 0.42, ease: 'power3.out' }, 0.58);
          tl.to(wordmark, { gap: '0.085em', duration: 0.42, ease: 'power2.out' }, 0.58);
        }
        tl.to(image, { scale: 1, duration: 0.7, ease: 'power2.out' }, 0.3);
        tl.to(rule, { scaleX: 1, duration: 0.55, ease: 'power2.out' }, 0.4);
        tl.to(footer, { opacity: 1, yPercent: 0, duration: 0.38, ease: 'power3.out' }, 0.52);
      };

      mm.add('(max-width: 720px)', () => buildTimeline(true));
      mm.add('(min-width: 721px)', () => buildTimeline(false));
    }, trackRef);

    return () => {
      ctx.revert();
      lenis.off('scroll', onLenisScroll);
      lenis.destroy();
      gsap.ticker.remove(tick);
    };
  }, []);

  return (
    <div ref={trackRef} className="hero-scroll-track">
      <section ref={stageRef} className="hero-stage" aria-labelledby="hero-brand-heading">
        <h1 id="hero-brand-heading" className="sr-only">
          STOW — Smart Inventory &amp; Order Management
        </h1>

        <div ref={paperRef} className="hero-paper" aria-hidden="true">
          <svg className="hero-waves" viewBox="0 0 1440 900" preserveAspectRatio="none">
            {FLOW_STROKES.map((stroke, idx) => (
              <path
                key={idx}
                d={stroke.d}
                strokeWidth={stroke.width}
                strokeOpacity={stroke.opacity}
                className={stroke.variant}
              />
            ))}
          </svg>
        </div>

        <div className="hero-center">
          <div ref={wordmarkRef} className="hero-wordmark">
            <span className="hero-letters" aria-hidden="true">
              ST
            </span>

            <div ref={pillRef} className="hero-pill">
              <div className="hero-pill-media">
                {!imgFailed && (
                  <img
                    ref={imgRef}
                    src={heroStowArtwork}
                    alt="STOW inventory sanctuary with olive shelving, kraft boxes, and sunlit timber trusses"
                    className="hero-image"
                    decoding="async"
                    fetchPriority="high"
                    onError={() => setImgFailed(true)}
                  />
                )}
                <span ref={hairlineRef} className="hero-hairline" aria-hidden="true" />
              </div>
            </div>

            <span className="hero-letters" aria-hidden="true">
              OW
            </span>
          </div>
        </div>

        <div ref={hintRef} className="hero-scroll-hint" aria-hidden="true">
          Scroll to reveal
        </div>

        <footer ref={footerRef} className="hero-footer">
          <p className="hero-copy">
            Embark on a clear workflow across stock, categories, and customer orders with STOW. Track live
            inventory levels and manage fulfillment cleanly in one place.
          </p>

          <div ref={ruleRef} className="hero-rule" aria-hidden="true" />

          <Button asChild variant="primary" size="lg">
            <Link to="/products">Browse Catalog</Link>
          </Button>
        </footer>
      </section>
    </div>
  );
}
