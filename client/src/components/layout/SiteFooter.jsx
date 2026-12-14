import { X } from 'lucide-react';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext.jsx';
import Shuffle from '../ui/Shuffle.jsx';
import { DEPOT_CONTAINERS, FOOTER_NAV_LINKS } from './depotData.js';
import { mountDepotScene } from './depotThreeScene.js';
import './DepotFooter.css';

function resolveContainerView(container, user) {
  if (!container) return null;
  if (container.id !== 'admin') return container;

  if (user?.role === 'admin') {
    return container;
  }
  if (user) {
    return {
      ...container,
      body: 'Staff account required for admin inventory, category, and user controls.',
      chips: [{ label: 'My Dashboard', to: '/dashboard' }],
    };
  }
  return {
    ...container,
    body: 'Sign in with a staff account to manage inventory, categories, and customer orders.',
    chips: [{ label: 'Staff Sign In', to: '/login', state: { from: '/admin' } }],
  };
}

export function SiteFooter() {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const wordRef = useRef(null);
  const sceneCtrlRef = useRef(null);

  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;

  const [webglReady, setWebglReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [cardVisible, setCardVisible] = useState(false);
  const [cardBox, setCardBox] = useState(null);
  const [pillHidden, setPillHidden] = useState(false);

  const openContainer = resolveContainerView(
    DEPOT_CONTAINERS.find((item) => item.id === openId) || null,
    user
  );
  const shouldRenderCard = Boolean(openContainer && (!webglReady || cardBox));

  const handleClose = useCallback(() => {
    setCardVisible(false);
    setPillHidden(false);
    setSelectedId(null);
    if (sceneCtrlRef.current) {
      sceneCtrlRef.current.closeActive();
    } else {
      setOpenId(null);
      setCardBox(null);
    }
  }, []);

  const handleSelectContainer = useCallback(
    (id) => {
      if (sceneCtrlRef.current) {
        if (selectedId === id || openId === id) {
          handleClose();
          return;
        }
        setSelectedId(id);
        setCardVisible(false);
        sceneCtrlRef.current.selectContainer(id);
        return;
      }

      if (openId === id) {
        setSelectedId(null);
        setOpenId(null);
        setCardVisible(false);
        setCardBox(null);
      } else {
        setSelectedId(id);
        setOpenId(id);
        setCardBox(null);
        setCardVisible(true);
      }
    },
    [selectedId, openId, handleClose]
  );

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return undefined;

    let active = true;
    let ctrl = null;

    const getReducedMotion = () =>
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const init = async () => {
      await document.fonts?.ready?.catch(() => undefined);
      if (!active) return;

      const mounted = await mountDepotScene({
        stageEl: stage,
        canvasEl: canvas,
        wordEl: wordRef.current,
        getReducedMotion,
        onSelectStart: (id) => {
          if (active) setSelectedId(id);
        },
        onCardLayout: (box) => {
          if (!active) return;
          if (!box) {
            setCardVisible(false);
            setCardBox(null);
          } else {
            setCardBox(box);
            setCardVisible(true);
          }
        },
        onSelectComplete: (id) => {
          if (active) {
            setSelectedId(id);
            setOpenId(id);
          }
        },
        onCloseComplete: () => {
          if (active) {
            setSelectedId(null);
            setOpenId(null);
            setCardBox(null);
            setCardVisible(false);
          }
        },
        onPillHiddenChange: (hidden) => {
          if (active) setPillHidden(hidden);
        },
        onContextLost: () => {
          if (!active) return;
          sceneCtrlRef.current = null;
          setWebglReady(false);
          setContextLost(true);
          setCardBox(null);
        },
      });

      if (!active) {
        mounted?.dispose();
        return;
      }
      if (mounted) {
        ctrl = mounted;
        sceneCtrlRef.current = mounted;
        setWebglReady(true);
      }
    };

    init();

    return () => {
      active = false;
      sceneCtrlRef.current = null;
      ctrl?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!openId && !selectedId) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        handleClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openId, selectedId, handleClose]);

  const cardClasses = [
    'depot-card',
    !cardBox && 'depot-card--fallback',
    cardBox?.tight && 'tight',
  ]
    .filter(Boolean)
    .join(' ');

  const cardStyle = cardBox
    ? {
        left: `${cardBox.left}px`,
        top: `${cardBox.top}px`,
        width: `${cardBox.width}px`,
        height: `${cardBox.height}px`,
        '--c': `${cardBox.c}px`,
      }
    : undefined;

  return (
    <footer
      ref={stageRef}
      aria-label="Site footer"
      className="depot-footer"
      data-card-open={shouldRenderCard ? 'true' : 'false'}
    >
      <div className="depot-header">
        <span className="depot-brand">stow depot</span>
        <span className="depot-hint">Click any container to hoist or open quick route</span>
      </div>

      <div className="depot-triggers" role="group" aria-label="Depot containers">
        {DEPOT_CONTAINERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="depot-trigger-btn"
            aria-label={item.triggerLabel}
            aria-pressed={selectedId === item.id || openId === item.id}
            onClick={() => handleSelectContainer(item.id)}
          >
            {item.boxLines.join(' ')}
          </button>
        ))}
      </div>

      <span className="depot-pill" data-hidden={pillHidden ? 'true' : 'false'} aria-hidden="true">
        PICK A CONTAINER ↓
      </span>

      <div ref={wordRef} className="depot-word" aria-hidden="true">
        <Shuffle
          text="STOW DEPOT"
          tag="div"
          className="depot-word-text"
          textAlign="center"
          effect="slide"
          shuffleDirection="right"
          duration={0.4}
          animationMode="evenodd"
          shuffleTimes={2}
          ease="power3.out"
          stagger={0.035}
          threshold={0}
          rootMargin="120px"
          triggerOnce={true}
          triggerOnHover={true}
          color="var(--depot-word-color)"
          accentColor="var(--palette-sunbeam)"
          motionBlur={false}
          respectReducedMotion={true}
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'var(--wordFS)',
            lineHeight: 1,
            letterSpacing: '-0.02em',
          }}
        />
      </div>

      <canvas
        ref={canvasRef}
        className="depot-gl"
        hidden={contextLost}
        aria-hidden="true"
      />

      {shouldRenderCard && (
        <div
          data-testid="depot-open-card"
          data-visible={cardVisible ? 'true' : 'false'}
          className={cardClasses}
          style={cardStyle}
          role="region"
          aria-label={`${openContainer.eyebrow} details`}
        >
          <div className="depot-card-top">
            <span className="depot-card-eb">{openContainer.eyebrow}</span>
            <button
              type="button"
              className="depot-card-close"
              aria-label="Close container"
              onClick={handleClose}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <h3 className="depot-card-title">
            {openContainer.titleLead} <em>{openContainer.titleAccent}</em>
          </h3>
          <p className="depot-card-body">{openContainer.body}</p>
          <div className="depot-card-chips">
            {openContainer.chips.map((chip) => (
              <Link
                key={chip.label}
                to={chip.to}
                state={chip.state}
                className="depot-card-chip"
                onClick={() => {
                  handleClose();
                  window.scrollTo?.(0, 0);
                }}
              >
                {chip.label}
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="depot-bottom">
        <span className="depot-eyebrow">STOW DEPOT · 7 CONTAINERS · MERCH &amp; ORDERS</span>
        <nav aria-label="Footer navigation">
          <ul className="depot-nav-list">
            {FOOTER_NAV_LINKS.map((link) => (
              <li key={link.label}>
                <Link
                  to={link.to}
                  className="depot-nav-link"
                  onClick={() => window.scrollTo?.(0, 0)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
