import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  FileCheck2,
  GraduationCap,
  Handshake,
  Laptop,
  Lock,
  MapPin,
  Megaphone,
  Menu,
  Pause,
  Play,
  Scale,
  Search,
  ShieldCheck,
  Store,
  Users,
  X,
} from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate } from 'react-router-dom';
import '../styles/parker-theme.css';

interface NavChild {
  label: string;
  to?: string;
  scrollTo?: string;
}

interface NavGroup {
  id: string;
  label: string;
  groupTitle?: string;
  groupTo?: string;
  items: NavChild[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'employers',
    label: 'For Employers',
    groupTitle: 'Solutions',
    groupTo: '#solutions',
    items: [
      { label: 'Skills-Based Hiring & Assessment', to: '/features/hire-certainty' },
      { label: 'Custom Task Studio', to: '/features/custom-studio' },
      { label: 'Remote, On-Site & Hybrid Tasks', scrollTo: '#solutions' },
      { label: 'How It Works for Clients', scrollTo: '#how-it-works' },
      { label: 'Post an Opportunity', to: '/auth?mode=signup&intent=employer' },
      { label: 'Employer Dashboard', to: '/employer' },
    ],
  },
  {
    id: 'talent',
    label: 'For Talent',
    items: [
      { label: 'How It Works', scrollTo: '#how-it-works' },
      { label: 'Browse Opportunities', to: '/candidate' },
      { label: 'Prove Your Ability', to: '/features/prove-it' },
      { label: 'Create Candidate Account', to: '/auth?mode=signup&intent=candidate' },
    ],
  },
  {
    id: 'work-modes',
    label: 'Work Modes',
    items: [
      { label: 'Remote Deliverables', scrollTo: '#solutions' },
      { label: 'On-Site & Fieldwork', scrollTo: '#solutions' },
      { label: 'Hybrid Collaboration', scrollTo: '#solutions' },
      { label: 'Operational Clarity', scrollTo: '#clarity' },
    ],
  },
  {
    id: 'about',
    label: 'About',
    items: [
      { label: 'Why Skillora', scrollTo: '#why-skillora' },
      { label: 'Tracks & Capabilities', scrollTo: '#tracks' },
      { label: 'Get Started', scrollTo: '#get-started' },
    ],
  },
];

const QUICK_SEARCH_ITEMS = [
  { label: 'Explore Micro-Opportunities (Candidate Portal)', to: '/candidate' },
  { label: 'Post an Opportunity (Employer Sign Up)', to: '/auth?mode=signup&intent=employer' },
  { label: 'Skills-Based Hiring & Assessment', to: '/features/hire-certainty' },
  { label: 'Prove It Sandbox & Deliverables', to: '/features/prove-it' },
  { label: 'Custom Task Studio', to: '/features/custom-studio' },
  { label: 'How Skillora Works (4-Step Loop)', scrollTo: '#how-it-works' },
  { label: 'Remote, On-Site & Hybrid Solutions', scrollTo: '#solutions' },
];

const SOLUTION_CARDS = [
  {
    title: 'Early Talent Discovery & Proof',
    icon: Megaphone,
    points: [
      'Reach graduates, students, and self-taught talent ready to demonstrate skill.',
      'Spot capable contributors who are overlooked by traditional CV filters.',
    ],
    cta: 'Learn more',
    to: '/features/hire-certainty',
  },
  {
    title: 'Candidate Engagement & Follow-Through',
    icon: Handshake,
    points: [
      'Keep talent engaged through clear scopes, timelines, and direct deliverables.',
      'Confirm motivation and communication quality before committing long-term.',
    ],
    cta: 'Learn more',
    to: '/features/prove-it',
  },
  {
    title: 'Skills-Based Task Assessment',
    icon: ClipboardCheck,
    points: [
      'Evaluate applicants on practical work tailored to your actual needs.',
      'Review real submissions, links, reports, or files before making decisions.',
    ],
    cta: 'Learn more',
    to: '/features/custom-studio',
  },
  {
    title: 'Remote, On-Site & Hybrid Support',
    icon: Compass,
    points: [
      'Run fully remote digital tasks or schedule on-site fieldwork and events.',
      'Combine physical attendance with structured digital follow-up.',
    ],
    cta: 'Post a task',
    to: '/auth?mode=signup&intent=employer',
  },
  {
    title: 'Structured Portfolio & Experience',
    icon: GraduationCap,
    points: [
      'Help emerging talent turn completed deliverables into credible work history.',
      'Keep approved evidence and client feedback organized in one place.',
    ],
    cta: 'Join as talent',
    to: '/auth?mode=signup&intent=candidate',
  },
  {
    title: 'On-Demand Scoped Tasks',
    icon: Briefcase,
    points: [
      'Get a specific, clearly defined project completed without full-time overhead.',
      'Define requirements, budget, and deadline—then review applicants fast.',
    ],
    cta: 'Get started',
    to: '/auth?mode=signup&intent=employer',
  },
];

const SIMPLICITY_CARDS = [
  {
    icon: Scale,
    title: 'Clear scope and expectations',
    text: 'Deliverables, timelines, work mode, and budget are agreed upfront before work starts.',
  },
  {
    icon: CheckCircle2,
    title: 'Flexible completion proof',
    text: 'Accept links, uploaded files, reports, photos, or direct client confirmation.',
  },
  {
    icon: Users,
    title: 'Direct talent access',
    text: 'Compare applicants by relevant skills and practical examples—not just resumes.',
  },
  {
    icon: FileCheck2,
    title: 'Focused revision loop',
    text: 'Approve completed deliverables cleanly or request targeted revisions in one place.',
  },
  {
    icon: Lock,
    title: 'Controlled private details',
    text: 'On-site addresses and sensitive instructions stay protected until a worker is selected.',
  },
  {
    icon: Clock,
    title: 'Lightweight to manage',
    text: 'Publish a defined task in minutes and stay as hands-on as the work requires.',
  },
];

const TRACK_BADGES = [
  { label: 'Frontend & Web Development', icon: Laptop },
  { label: 'UI / Product Design', icon: Compass },
  { label: 'Data & Research Analysis', icon: ClipboardCheck },
  { label: 'Content & Marketing Strategy', icon: Megaphone },
  { label: 'Operations & Coordination', icon: Briefcase },
  { label: 'Finance & Bookkeeping', icon: Scale },
  { label: 'On-Site Events & Fieldwork', icon: Store },
  { label: 'Hybrid Support & Reporting', icon: MapPin },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const headerRef = useRef<HTMLDivElement>(null);

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [marqueePaused, setMarqueePaused] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setSearchOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
        setSearchOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const handleNavTarget = (item: { to?: string; scrollTo?: string }) => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    if (item.to) {
      navigate(item.to);
      return;
    }
    if (item.scrollTo) {
      const target = document.querySelector(item.scrollTo);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const filteredSearchItems = QUICK_SEARCH_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  return (
    <div className="pd-site">
      <Helmet>
        <title>Skillora | Micro-Opportunities Connect Emerging Talent and Clients</title>
        <meta
          name="description"
          content="Skillora connects emerging talent and clients through short, practical, paid micro-opportunities—remote, on-site, and hybrid."
        />
        <link rel="canonical" href="https://skillora.com/" />
      </Helmet>

      {/* Sticky White Header */}
      <header className="pd-site-header" ref={headerRef}>
        <div
          className={`pd-header pd-header--search ${isScrolled ? 'is-scrolled' : ''} ${
            mobileMenuOpen ? 'is-open' : ''
          }`}
        >
          <div className="pd-header__bar">
            <Link to="/" className="pd-header__logo" aria-label="Skillora Home">
              <span className="pd-header__logo-mark" aria-hidden="true">
                S
              </span>
              <span>Skillora</span>
            </Link>

            <button
              type="button"
              className="pd-header__toggle"
              aria-expanded={mobileMenuOpen}
              aria-controls="pd-header-menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              <span>{mobileMenuOpen ? 'Close' : 'Menu'}</span>
              {mobileMenuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            </button>

            <div className="pd-header__menu" id="pd-header-menu">
              <nav className="pd-header__nav" aria-label="Main">
                <ul className="pd-header__list">
                  {NAV_GROUPS.map((group) => {
                    const isOpen = openDropdown === group.id;
                    return (
                      <li key={group.id} className={`pd-header__item ${isOpen ? 'is-open' : ''}`}>
                        <button
                          type="button"
                          className="pd-header__link"
                          aria-expanded={isOpen}
                          aria-controls={`pd-header-sub-${group.id}`}
                          onClick={() => {
                            setSearchOpen(false);
                            setOpenDropdown((prev) => (prev === group.id ? null : group.id));
                          }}
                        >
                          <span>{group.label}</span>
                          <svg
                            className="pd-header__chevron"
                            aria-hidden="true"
                            viewBox="0 0 16 16"
                            width="16"
                            height="16"
                          >
                            <path
                              d="M3.5 6l4.5 4.5L12.5 6"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                        <ul className="pd-header__submenu" id={`pd-header-sub-${group.id}`}>
                          {group.groupTitle && (
                            <li>
                              <button
                                type="button"
                                className="pd-header__group-label"
                                style={{ background: 'none', border: 0, cursor: 'pointer', width: '100%', textAlign: 'left' }}
                                onClick={() => handleNavTarget({ scrollTo: group.groupTo })}
                              >
                                {group.groupTitle} →
                              </button>
                            </li>
                          )}
                          {group.items.map((item) => (
                            <li key={item.label}>
                              <button
                                type="button"
                                className="pd-header__sublink"
                                style={{ background: 'none', border: 0, cursor: 'pointer', width: '100%', textAlign: 'left' }}
                                onClick={() => handleNavTarget(item)}
                              >
                                {item.label}
                              </button>
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              <div className="pd-header__actions">
                <button
                  type="button"
                  className="pd-header__search-toggle"
                  aria-expanded={searchOpen}
                  aria-controls="pd-header-search"
                  aria-label="Search Skillora"
                  onClick={() => {
                    setOpenDropdown(null);
                    setSearchOpen((prev) => !prev);
                  }}
                >
                  {searchOpen ? <X size={20} aria-hidden="true" /> : <Search size={20} aria-hidden="true" />}
                </button>

                <Link to="/auth?mode=signin" className="pd-header__log-in">
                  Log In
                </Link>

                <Link to="/auth?mode=signup" className="pd-btn pd-btn--primary">
                  Join Skillora
                </Link>
              </div>
            </div>
          </div>

          {searchOpen && (
            <div className="pd-header__search-panel" id="pd-header-search">
              <div className="pd-header__search-inner">
                <label
                  htmlFor="pd-header-search-input"
                  style={{ display: 'block', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--pd-ink)' }}
                >
                  Search Skillora opportunities and guides
                </label>
                <div style={{ display: 'flex', gap: '0.625rem', flexWrap: 'wrap' }}>
                  <input
                    id="pd-header-search-input"
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Try 'remote', 'assessment', 'candidate', or 'studio'..."
                    style={{
                      flex: '1 1 14rem',
                      minHeight: '3.125rem',
                      padding: '0.75rem 1rem',
                      border: '1px solid rgba(19, 44, 40, 0.5)',
                      borderRadius: 'var(--pd-radius-sm)',
                      font: 'inherit',
                      color: 'var(--pd-text)',
                      backgroundColor: 'var(--pd-white)',
                    }}
                  />
                  <button
                    type="button"
                    className="pd-btn pd-btn--primary"
                    onClick={() => {
                      if (filteredSearchItems[0]) {
                        handleNavTarget(filteredSearchItems[0]);
                      }
                    }}
                  >
                    Go
                  </button>
                </div>
                <ul
                  style={{
                    listStyle: 'none',
                    margin: '1rem 0 0',
                    padding: 0,
                    display: 'grid',
                    gap: '0.35rem',
                  }}
                >
                  {filteredSearchItems.map((item) => (
                    <li key={item.label}>
                      <button
                        type="button"
                        className="pd-header__sublink"
                        style={{ background: 'none', border: 0, cursor: 'pointer', width: '100%', textAlign: 'left', color: 'var(--pd-green)', fontWeight: 600 }}
                        onClick={() => handleNavTarget(item)}
                      >
                        {item.label} →
                      </button>
                    </li>
                  ))}
                  {filteredSearchItems.length === 0 && (
                    <li style={{ color: 'var(--pd-text)', padding: '0.5rem 0' }}>
                      No matching pages found. Try browsing active opportunities instead.
                    </li>
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>
      </header>

      <main id="main-content" className="pd-main" tabIndex={-1}>
        {/* 1. Split Editorial Hero */}
        <section
          className="pd-section pd-section--bg-white pd-section--edge-flat pd-section--space-standard pd-hero pd-hero--with-image"
          aria-labelledby="pd-hero-heading"
        >
          <div className="pd-container pd-hero__inner">
            <div className="pd-hero__content">
              <div className="pd-intro">
                <h1 id="pd-hero-heading" className="pd-h1 pd-hero__heading">
                  Early-career hiring is harder and riskier than ever.{' '}
                  <span className="pd-highlight">It doesn’t need to be.</span>
                </h1>
              </div>

              <p className="pd-h3 pd-hero__subheading">
                Resumes and interviews can’t show you how someone actually performs. Real, scoped
                micro-opportunities can—giving emerging talent credible proof and clients real
                evidence when it’s time to decide.
              </p>

              <div className="pd-btn-group">
                <button
                  type="button"
                  className="pd-btn pd-btn--primary"
                  onClick={() => navigate('/auth?mode=signup&intent=employer')}
                >
                  Post an Opportunity
                </button>
                <button
                  type="button"
                  className="pd-btn pd-btn--secondary"
                  onClick={() => navigate('/auth?mode=signup&intent=candidate')}
                >
                  Explore Opportunities
                </button>
              </div>
            </div>

            <div className="pd-hero__media">
              <div className="pd-hero__frame pd-hero__frame--framed">
                <img
                  className="pd-hero__image"
                  src="/hero-collaboration.jpg"
                  alt="Emerging talent collaborating on laptops and notebooks outdoors"
                  width="1000"
                  height="668"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Overlapping Featured Story Card */}
        <section
          className="pd-section pd-section--bg-ink pd-section--edge-down-left pd-section--space-compact pd-featured-story pd-section--overlap"
          aria-labelledby="pd-featured-story-heading"
        >
          <div className="pd-container">
            <div className="pd-featured-story__card pd-section--bg-white pd-featured-story__card--with-image">
              <div className="pd-featured-story__media">
                <img
                  className="pd-featured-story__image"
                  src="/spotlight-preview.jpg"
                  alt=""
                  width="400"
                  height="400"
                />
              </div>

              <div className="pd-featured-story__content">
                <div className="pd-intro">
                  <p className="pd-eyebrow">Micro-Opportunities</p>
                  <h2 id="pd-featured-story-heading" className="pd-h2">
                    Built for Proof:{' '}
                    <span className="pd-highlight pd-highlight--marker">Practical Work</span> for
                    Smarter Talent Decisions
                  </h2>
                  <div className="pd-prose">
                    <p>
                      Skillora connects graduates, students, self-taught builders, and career
                      switchers with real remote, on-site, and hybrid tasks—so ability is judged
                      by delivered outcomes rather than an empty CV.
                    </p>
                    <p>
                      <strong>Nigeria-first marketplace, built for real-world collaboration.</strong>
                    </p>
                  </div>
                </div>

                <p style={{ margin: 0 }}>
                  <Link
                    to="/candidate"
                    className="pd-btn pd-btn--text pd-featured-story__link"
                  >
                    <span className="pd-btn__text">Browse Active Opportunities</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Problem Statement Split (Dark Ink) */}
        <section
          id="why-skillora"
          className="pd-section pd-section--bg-ink pd-section--edge-flat pd-section--space-compact pd-content-split pd-content-split--side-by-side"
          aria-labelledby="pd-problem-heading"
        >
          <div className="pd-container">
            <div className="pd-content-split__main">
              <div className="pd-intro">
                <h2 id="pd-problem-heading" className="pd-h2">
                  The old process is broken, and it’s costing you{' '}
                  <span className="pd-highlight">time, money, and candidates</span>.
                </h2>
              </div>

              <div className="pd-content-split__content">
                <div className="pd-content-split__body pd-prose">
                  <p>
                    Screening hundreds of identical resumes takes weeks of manual effort, yet
                    capable graduates and self-taught talent are routinely filtered out before they
                    ever get a chance to show their skill.
                  </p>
                  <p>
                    A bulleted PDF and a short interview were never going to tell you how someone
                    communicates, handles real deliverables, or follows through on actual work.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Featured Callout Quote Band (Ice Surface) */}
        <section
          className="pd-section pd-section--bg-ice pd-section--edge-down-right pd-section--space-standard pd-testimonials pd-testimonials--featured"
          aria-label="Platform philosophy"
        >
          <div className="pd-container">
            <figure className="pd-testimonials__quote">
              <blockquote className="pd-quote__text pd-prose">
                <p>
                  Talent shouldn’t need years of prior experience just to get their first chance.
                  When a client scopes a clear, practical task and reviews real deliverables,
                  capable people can build{' '}
                  <span className="pd-highlight pd-highlight--marker">credible proof</span> on day
                  one.
                </p>
              </blockquote>
              <figcaption className="pd-quote__caption">
                <span className="pd-quote__person">
                  <span className="pd-quote__name">The Skillora Standard</span>
                  <span className="pd-quote__role">
                    Evidence-first micro-opportunities across Remote, On-site &amp; Hybrid work
                  </span>
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* 5. How It Works — 4-Step Horizontal Progression (Ice Surface) */}
        <section
          id="how-it-works"
          className="pd-section pd-section--bg-ice pd-section--edge-down-left pd-section--space-standard pd-steps pd-steps--horizontal"
          aria-labelledby="pd-steps-heading"
        >
          <div className="pd-container">
            <div className="pd-steps__inner">
              <div className="pd-intro pd-steps__header pd-steps__header--grid pd-steps__header--beside pd-steps__header--eyebrow">
                <p className="pd-pill">How it works</p>
                <h2 id="pd-steps-heading" className="pd-h2 pd-steps__heading">
                  Reach emerging talent early. Keep work clear. See{' '}
                  <span className="pd-highlight">real deliverables</span> along the way.
                </h2>
                <div className="pd-intro__text pd-prose">
                  <p>
                    A Skillora micro-opportunity puts a clearly scoped task in front of motivated
                    graduates, students, and self-taught contributors. Talent applies because the
                    work matters—and stays engaged because they are solving something real.
                  </p>
                  <p>
                    Instead of guessing from a resume, you see communication, problem-solving, and
                    finished work firsthand—turning completed deliverables into verified history.
                  </p>
                </div>
              </div>

              <ol className="pd-steps__list" role="list">
                <li className="pd-steps__item">
                  <span className="pd-steps__number" aria-hidden="true">
                    01
                  </span>
                  <div className="pd-steps__content">
                    <h3 className="pd-h3">Define the scope</h3>
                    <div className="pd-steps__text pd-prose">
                      <p>Set deliverables, budget, deadline, and Remote, On-site, or Hybrid mode.</p>
                    </div>
                  </div>
                </li>

                <li className="pd-steps__item">
                  <span className="pd-steps__number" aria-hidden="true">
                    02
                  </span>
                  <div className="pd-steps__content">
                    <h3 className="pd-h3">Review applicants</h3>
                    <div className="pd-steps__text pd-prose">
                      <p>Emerging talent applies with relevant skills and practical work examples.</p>
                    </div>
                  </div>
                </li>

                <li className="pd-steps__item">
                  <span className="pd-steps__number" aria-hidden="true">
                    03
                  </span>
                  <div className="pd-steps__content">
                    <h3 className="pd-h3">See real performance</h3>
                    <div className="pd-steps__text pd-prose">
                      <p>Selected talent completes the task and submits agreed completion evidence.</p>
                    </div>
                  </div>
                </li>

                <li className="pd-steps__item">
                  <span className="pd-steps__number" aria-hidden="true">
                    04
                  </span>
                  <div className="pd-steps__content">
                    <h3 className="pd-h3">Confirm with confidence</h3>
                    <div className="pd-steps__text pd-prose">
                      <p>Approve work or request a focused revision, building a verified record.</p>
                    </div>
                  </div>
                </li>
              </ol>

              <div className="pd-btn-group pd-btn-group--center">
                <button
                  type="button"
                  className="pd-btn pd-btn--primary"
                  onClick={() => navigate('/auth?mode=signup&intent=employer')}
                >
                  Post Your First Opportunity
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Solutions Grid (White Surface, Sticky Left Intro + 2x3 Outlined Cards) */}
        <section
          id="solutions"
          className="pd-section pd-section--bg-white pd-section--edge-down-right pd-section--space-standard pd-solution-grid"
          aria-labelledby="pd-solution-grid-heading"
        >
          <div className="pd-container">
            <div className="pd-solution-grid__inner">
              <div className="pd-solution-grid__intro pd-solution-grid__intro--sticky">
                <div className="pd-intro pd-solution-grid__text">
                  <div className="pd-solution-grid__eyebrow">
                    <p className="pd-pill">Solutions</p>
                  </div>
                  <h2 id="pd-solution-grid-heading" className="pd-h2">
                    However you’re hiring or building experience, Skillora fits the work.
                  </h2>
                </div>

                <div className="pd-btn-group">
                  <button
                    type="button"
                    className="pd-btn pd-btn--primary"
                    onClick={() => navigate('/auth?mode=signup')}
                  >
                    Get Started
                  </button>
                </div>
              </div>

              <div>
                <ul className="pd-solution-grid__list" role="list">
                  {SOLUTION_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <li
                        key={card.title}
                        className="pd-solution-grid__card pd-card pd-card--outlined pd-section--bg-white"
                      >
                        <div className="pd-solution-grid__header">
                          <span className="pd-solution-grid__icon" aria-hidden="true">
                            <Icon size={24} strokeWidth={2} />
                          </span>
                          <h3 className="pd-h3">{card.title}</h3>
                        </div>

                        <ul className="pd-solution-grid__points" role="list">
                          {card.points.map((point) => (
                            <li key={point}>{point}</li>
                          ))}
                        </ul>

                        <div className="pd-solution-grid__action">
                          <Link
                            to={card.to}
                            className="pd-btn pd-btn--text pd-solution-grid__link"
                          >
                            <span className="pd-btn__text">{card.cta}</span>
                            <span aria-hidden="true">→</span>
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Operational Simplicity 6-Card Icon Grid (Ice Surface) */}
        <section
          id="clarity"
          className="pd-section pd-section--bg-ice pd-section--edge-down-left pd-section--space-standard pd-icon-grid"
          aria-labelledby="pd-icon-grid-heading"
        >
          <div className="pd-container">
            <div className="pd-icon-grid__inner">
              <div className="pd-intro pd-intro--center">
                <p className="pd-eyebrow">Operational simplicity</p>
                <h2 id="pd-icon-grid-heading" className="pd-h2">
                  Structured around clarity so teams and talent never have to guess.
                </h2>
              </div>

              <ul className="pd-icon-grid__list pd-icon-grid__list--3" role="list">
                {SIMPLICITY_CARDS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.title} className="pd-icon-grid__card pd-card pd-section--bg-white">
                      <span className="pd-icon-grid__icon" aria-hidden="true">
                        <Icon size={34} strokeWidth={1.85} />
                      </span>
                      <h3 className="pd-h3">{item.title}</h3>
                      <div className="pd-icon-grid__text pd-prose">
                        <p>{item.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        {/* 8. Marquee Track Strip (White Surface with Pause/Play Toggle) */}
        <section
          id="tracks"
          className="pd-section pd-section--bg-white pd-section--edge-down-right pd-section--space-standard pd-logo-strip"
          aria-labelledby="pd-logo-strip-heading"
        >
          <div className={`pd-logo-strip__inner ${marqueePaused ? 'is-paused' : ''}`}>
            <div className="pd-container">
              <div className="pd-intro pd-intro--center pd-logo-strip__intro">
                <h2 id="pd-logo-strip-heading" className="pd-h2">
                  Built for practical tasks across industries and work modes.
                </h2>
              </div>
            </div>

            <div className="pd-logo-strip__viewport">
              <div className="pd-logo-strip__track">
                {[0, 1].map((dup) => (
                  <ul
                    key={dup}
                    className="pd-logo-strip__list"
                    role="list"
                    aria-hidden={dup === 1 ? 'true' : undefined}
                  >
                    {TRACK_BADGES.map((badge) => {
                      const Icon = badge.icon;
                      return (
                        <li key={`${dup}-${badge.label}`}>
                          <span className="pd-logo-strip__badge">
                            <Icon size={20} style={{ color: 'var(--pd-green)' }} aria-hidden="true" />
                            <span>{badge.label}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ))}
              </div>
            </div>

            <div className="pd-container">
              <div className="pd-logo-strip__controls">
                <button
                  type="button"
                  className="pd-logo-strip__toggle"
                  aria-pressed={marqueePaused}
                  onClick={() => setMarqueePaused((prev) => !prev)}
                >
                  {marqueePaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
                  <span>{marqueePaused ? 'Play' : 'Pause'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 9. Two-Column Feature Link Cards on Slate Surface */}
        <section
          id="get-started"
          className="pd-section pd-section--bg-slate pd-section--edge-down-left pd-section--space-spacious pd-link-cards"
          aria-labelledby="pd-link-cards-heading"
        >
          <div className="pd-container">
            <div className="pd-link-cards__inner">
              <div className="pd-intro pd-intro--center">
                <h2 id="pd-link-cards-heading" className="pd-h2">
                  Skillora works for every side of the opportunity.
                </h2>
              </div>

              <ul className="pd-link-cards__list" role="list">
                <li className="pd-link-cards__card pd-card pd-section--bg-white">
                  <p className="pd-pill pd-link-cards__tag">For Emerging Talent</p>
                  <h3 className="pd-h2">Looking for real experience?</h3>
                  <div className="pd-link-cards__text pd-prose">
                    <p>
                      Browse practical remote, on-site, and hybrid opportunities with clients who
                      value what you can deliver—no resume gatekeeping required.
                    </p>
                  </div>
                  <div className="pd-link-cards__action">
                    <Link
                      to="/auth?mode=signup&intent=candidate"
                      className="pd-btn pd-btn--primary pd-link-cards__link"
                    >
                      Get Started
                    </Link>
                  </div>
                </li>

                <li className="pd-link-cards__card pd-card pd-section--bg-white">
                  <p className="pd-pill pd-link-cards__tag">For Clients &amp; Businesses</p>
                  <h3 className="pd-h2">Need a defined task completed?</h3>
                  <div className="pd-link-cards__text pd-prose">
                    <p>
                      Publish clear requirements, compare motivated applicants, and verify completed
                      deliverables before making long-term hiring commitments.
                    </p>
                  </div>
                  <div className="pd-link-cards__action">
                    <Link
                      to="/auth?mode=signup&intent=employer"
                      className="pd-btn pd-btn--primary pd-link-cards__link"
                    >
                      Post an Opportunity
                    </Link>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 10. Pre-Footer CTA Banner (Dark Ink Surface) */}
        <section
          className="pd-section pd-section--bg-ink pd-section--edge-down-right pd-section--space-standard pd-cta-banner"
          aria-labelledby="pd-cta-banner-heading"
        >
          <div className="pd-container">
            <div className="pd-cta-banner__inner">
              <div className="pd-intro pd-intro--center">
                <h2 id="pd-cta-banner-heading" className="pd-h2-lg">
                  Ready to hire and grow with <span className="pd-highlight">more confidence</span>?
                </h2>
                <div className="pd-intro__text pd-prose">
                  <p>
                    Start by posting a scoped micro-opportunity or exploring open tasks built to
                    showcase real work.
                  </p>
                </div>
              </div>

              <div className="pd-btn-group pd-btn-group--center">
                <Link to="/auth?mode=signup&intent=employer" className="pd-btn pd-btn--primary">
                  Post an Opportunity
                </Link>
                <Link to="/candidate" className="pd-btn pd-btn--secondary">
                  Explore Opportunities
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Deep Ink Footer */}
      <footer className="pd-footer pd-section--bg-ink">
        <div className="pd-container pd-footer__main">
          <div className="pd-footer__top">
            <div className="pd-footer__brand">
              <Link to="/" className="pd-footer__logo">
                <span className="pd-footer__logo-mark" aria-hidden="true">
                  S
                </span>
                <span>Skillora</span>
              </Link>
              <p className="pd-footer__tagline">
                Real-world micro-opportunities for emerging talent. Real evidence for clients.
              </p>
            </div>

            <ul className="pd-footer__social" role="list" aria-label="Platform highlights">
              <li>
                <span className="pd-footer__link" style={{ cursor: 'default' }}>
                  <ShieldCheck size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: '6px' }} aria-hidden="true" />
                  Nigeria-First • Remote • On-Site • Hybrid
                </span>
              </li>
            </ul>
          </div>

          <nav className="pd-footer__nav" aria-label="Footer">
            <div>
              <h2 className="pd-footer__heading">For Clients</h2>
              <ul className="pd-footer__links">
                <li>
                  <button
                    type="button"
                    className="pd-footer__link"
                    onClick={() => handleNavTarget({ scrollTo: '#solutions' })}
                  >
                    Overview
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="pd-footer__link"
                    onClick={() => handleNavTarget({ scrollTo: '#how-it-works' })}
                  >
                    How It Works
                  </button>
                </li>
                <li>
                  <Link to="/auth?mode=signup&intent=employer" className="pd-footer__link">
                    Post an Opportunity
                  </Link>
                </li>
                <li>
                  <Link to="/employer" className="pd-footer__link">
                    Employer Dashboard
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="pd-footer__heading">For Talent</h2>
              <ul className="pd-footer__links">
                <li>
                  <button
                    type="button"
                    className="pd-footer__link"
                    onClick={() => handleNavTarget({ scrollTo: '#how-it-works' })}
                  >
                    How It Works
                  </button>
                </li>
                <li>
                  <Link to="/candidate" className="pd-footer__link">
                    Browse Opportunities
                  </Link>
                </li>
                <li>
                  <Link to="/auth?mode=signup&intent=candidate" className="pd-footer__link">
                    Create Candidate Profile
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="pd-footer__heading">Platform</h2>
              <ul className="pd-footer__links">
                <li>
                  <Link to="/features/hire-certainty" className="pd-footer__link">
                    Skills-Based Assessment
                  </Link>
                </li>
                <li>
                  <Link to="/features/prove-it" className="pd-footer__link">
                    Proof of Work
                  </Link>
                </li>
                <li>
                  <Link to="/features/custom-studio" className="pd-footer__link">
                    Custom Task Studio
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="pd-footer__heading">Account</h2>
              <ul className="pd-footer__links">
                <li>
                  <Link to="/auth?mode=signin" className="pd-footer__link">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link to="/auth?mode=signup" className="pd-footer__link">
                    Join Skillora
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="pd-footer__link">
                    Role Router
                  </Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <div className="pd-footer__bottom">
          <div className="pd-container pd-footer__bottom-inner">
            <p>© {new Date().getFullYear()} Skillora. All rights reserved.</p>
            <ul className="pd-footer__legal" role="list">
              <li>
                <Link to="/auth?mode=signin" className="pd-footer__link">
                  Access Portal
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  className="pd-footer__link"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                >
                  Back to top
                </button>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
