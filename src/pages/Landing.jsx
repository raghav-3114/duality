import { lazy, Suspense, useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import {
  ChevronDown,
  Compass,
  Footprints,
  Handshake,
  Map,
  MapPin,
  Mountain,
  Route,
  Sparkles,
  Sun,
  TentTree,
  Users,
  Wallet,
  Waves,
} from 'lucide-react'
import { Photo, Reveal } from '../components/Common.jsx'
import Footer from '../components/Footer.jsx'
import '../styles/landing.css'

const LandingDemo = lazy(() => import('../components/LandingDemo.jsx'))
const DemoFairnessPreview = lazy(() =>
  import('../components/LandingDemo.jsx').then((module) => ({ default: module.DemoFairnessPreview })),
)
const DemoBudgetPreview = lazy(() =>
  import('../components/LandingDemo.jsx').then((module) => ({ default: module.DemoBudgetPreview })),
)

const places = [
  {
    id: 'kerala',
    name: 'Kerala',
    country: 'India',
    image: 'kerala',
    climate: 'Tropical',
    tags: 'Backwaters · Nature · Wellness',
  },
  {
    id: 'goa',
    name: 'Goa',
    country: 'India',
    image: 'goa',
    climate: 'Warm & sunny',
    tags: 'Beaches · Culture · Local food',
  },
  {
    id: 'manali',
    name: 'Manali',
    country: 'India',
    image: 'manali',
    climate: 'Cool & alpine',
    tags: 'Mountains · Trekking · Nature',
  },
  {
    id: 'bali',
    name: 'Bali',
    country: 'Indonesia',
    image: 'bali',
    climate: 'Tropical',
    tags: 'Temples · Rice terraces · Wellness',
  },
  {
    id: 'srilanka',
    name: 'Sri Lanka',
    country: 'Sri Lanka',
    image: 'srilanka',
    climate: 'Tropical',
    tags: 'Coast · Culture · Wildlife',
  },
  {
    id: 'switzerland',
    name: 'Switzerland',
    country: 'Switzerland',
    image: 'switzerland',
    climate: 'Alpine',
    tags: 'Mountains · Rail journeys · Lakes',
  },
]

const steps = [
  [
    Users,
    'Invite your travel partner',
    'Create a private room and send your travel partner a link or room code.',
  ],
  [
    Compass,
    'Discover your travel personalities',
    'Answer eight short questions about the places, experiences and pace you love.',
  ],
  [
    Handshake,
    'Blend your preferences',
    'See what you share, where your tastes differ and which trade-offs matter.',
  ],
  [
    MapPin,
    'Find your perfect journey',
    'Compare destinations and build an itinerary both of you can vote on.',
  ],
]

function Hero() {
  const hero = useRef(null)
  const reducedMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] })
  const shift = useTransform(scrollYProgress, [0, 1], ['0%', '15%'])
  return (
    <section className="hero" ref={hero} aria-labelledby="hero-title">
      <motion.div className="hero-media" style={reducedMotion ? undefined : { y: shift }}>
        <picture>
          <source media="(max-width: 600px) and (orientation: portrait)" srcSet="/images/hero-mobile.webp" />
          <source media="(max-width: 1000px)" srcSet="/images/hero-small.webp" />
          <Photo
            src="/images/hero.webp"
            alt="Snow-covered peaks and pine forest meet a tropical beach at sunset"
            eager
            fetchPriority="high"
          />
        </picture>
      </motion.div>
      <div className="hero-shade" />
      <svg className="hero-route" viewBox="0 0 1440 640" aria-hidden="true" preserveAspectRatio="none">
        <motion.path
          d="M0 476C98 450 169 361 267 380S400 510 527 499s196-81 319-62 176 81 263 14 145-104 331-48"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeDasharray="5 8"
          initial={reducedMotion ? false : { opacity: 0, strokeDashoffset: 26 }}
          animate={reducedMotion ? { opacity: 0.45 } : { opacity: 0.51, strokeDashoffset: 0 }}
          transition={{
            opacity: { duration: 1.1 },
            strokeDashoffset: { duration: 3.8, ease: 'linear', repeat: Infinity },
          }}
        />
      </svg>
      <div className="hero-floats" aria-hidden="true">
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 0.92 }} transition={{ delay: 0.65 }}>
          <Mountain size={13} /> Adventure
        </motion.span>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 0.92 }} transition={{ delay: 0.85 }}>
          <Waves size={13} /> Relaxation
        </motion.span>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 0.85 }} transition={{ delay: 1 }}>
          <Footprints size={13} /> Culture
        </motion.span>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 0.85 }} transition={{ delay: 1.15 }}>
          <Compass size={13} /> Discovery
        </motion.span>
      </div>
      <motion.div
        className="hero-content shell"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65 }}
      >
        <p className="eyebrow hero-eyebrow">
          <span /> THE TWO-TRAVELLER TRIP PLANNER <span />
        </p>
        <h1 id="hero-title">
          Different Dreams.
          <br />
          <em>One Destination.</em>
        </h1>
        <p className="hero-description">
          One loves the mountains. One dreams of the ocean.
          <br className="desktop-break" /> Discover a journey where both of your worlds meet.
        </p>
        <div className="hero-actions">
          <Link className="button button--gold" to="/start">
            Start Blending
          </Link>
          <Link className="button button--hero-outline" to="/#how-it-works">
            Explore How It Works
          </Link>
        </div>
      </motion.div>
      <div className="hero-bottom">
        <span>
          <Mountain size={17} /> THE HIGH COUNTRY
        </span>
        <Link to="/#the-blend" className="hero-scroll" aria-label="Scroll to the next section">
          <ChevronDown size={20} />
        </Link>
        <span>
          <Waves size={17} /> THE COAST
        </span>
      </div>
    </section>
  )
}

function BlendSection() {
  return (
    <section className="landing-section shell blend-section" id="the-blend">
      <Reveal className="editorial-heading centered">
        <p className="eyebrow">THE BLEND</p>
        <h2>
          Different travel styles shouldn’t
          <br className="desktop-break" /> mean different destinations.
        </h2>
        <p>A first-light trek and a slow afternoon by the sea can belong to the same trip.</p>
      </Reveal>
      <div className="blend-duo">
        <Reveal className="blend-photo blend-photo--mountain">
          <Photo src="/images/manali.webp" alt="Snowy Himalayan peaks above Manali" />
          <div className="blend-caption">
            <span className="eyebrow">
              <Mountain size={15} /> TRAVELLER A
            </span>
            <h3>The Mountain Explorer</h3>
            <p>Mountains · Adventure · Trekking · Cool climates</p>
          </div>
        </Reveal>
        <Reveal className="blend-photo blend-photo--coast" transition={{ duration: 0.65, delay: 0.1 }}>
          <Photo src="/images/goa.webp" alt="Palm trees looking toward the sea in Goa" />
          <div className="blend-caption">
            <span className="eyebrow">
              <Waves size={15} /> TRAVELLER B
            </span>
            <h3>The Sunset Seeker</h3>
            <p>Beaches · Relaxation · Luxury resorts · Warm climates</p>
          </div>
        </Reveal>
        <motion.span
          className="blend-intersection"
          initial={{ scale: 0.75, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, delay: 0.18 }}
          aria-hidden="true"
        >
          <Compass size={32} strokeWidth={1.3} />
        </motion.span>
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section className="landing-section how-section" id="how-it-works">
      <div className="shell">
        <Reveal className="editorial-heading centered">
          <p className="eyebrow">HOW IT WORKS</p>
          <h2>
            From two ideas to <em>one itinerary.</em>
          </h2>
        </Reveal>
        <div className="steps">
          <svg viewBox="0 0 1080 90" className="steps-route" aria-hidden="true" preserveAspectRatio="none">
            <motion.path
              d="M50 50C138-28 205 86 341 45S476-20 551 38s157 52 234 7S930 1 1030 42"
              stroke="currentColor"
              strokeDasharray="5 8"
              fill="none"
              strokeWidth="1.5"
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 1.15 }}
            />
          </svg>
          {steps.map(([Icon, title, body], index) => (
            <Reveal className="step" key={title} transition={{ duration: 0.5, delay: index * 0.09 }}>
              <span className="step-icon">
                <Icon size={25} strokeWidth={1.45} />
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function Destinations() {
  return (
    <section className="landing-section shell" id="discover">
      <Reveal className="editorial-heading editorial-heading--split">
        <div>
          <p className="eyebrow">DESTINATION DISCOVERY</p>
          <h2>
            Find your kind of <em>elsewhere.</em>
          </h2>
        </div>
        <p>Explore a few places where walks, culture and quiet afternoons can share an itinerary.</p>
      </Reveal>
      <div className="destination-gallery">
        {places.map((place, index) => (
          <Reveal
            className={`gallery-card gallery-card--${index + 1}`}
            key={place.id}
            transition={{ duration: 0.55, delay: (index % 3) * 0.08 }}
          >
            <Photo src={`/images/${place.image}.webp`} alt={`Landscape in ${place.name}`} />
            <div className="gallery-meta">
              <span>
                <MapPin size={13} /> {place.country}
              </span>
              <span>
                <Sun size={13} /> {place.climate}
              </span>
            </div>
            <div className="gallery-caption">
              <div>
                <h3>{place.name}</h3>
                <p>{place.tags}</p>
              </div>
              <Link
                className="button button--hero-outline button--small"
                to={`/destinations/${place.id}`}
                aria-label={`Explore ${place.name}`}
              >
                Explore
              </Link>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

const features = [
  {
    name: 'Fairness-aware recommendations',
    text: 'Scores for each traveller and a shared ranking that rewards balance.',
    icon: Handshake,
    className: 'feature--fairness',
    preview: (
      <Suspense fallback={<div className="feature-preview-placeholder" />}>
        <DemoFairnessPreview />
      </Suspense>
    ),
  },
  {
    name: 'AI-assisted itineraries',
    text: 'A day-by-day plan with room for both favourites and a little downtime.',
    icon: Sparkles,
    className: 'feature--itinerary',
    preview: (
      <div className="feature-timeline" aria-hidden="true">
        <span>
          09:00 <b>Forest trail</b>
        </span>
        <span>
          13:30 <b>Local lunch</b>
        </span>
        <span>
          17:00 <b>Coast at sunset</b>
        </span>
      </div>
    ),
  },
  {
    name: 'Real-time collaboration',
    text: 'See each other’s progress and vote separately on places and activities.',
    icon: Users,
    className: 'feature--collaborate',
    preview: (
      <div className="feature-votes" aria-hidden="true">
        <span>A · Love it</span>
        <span>B · Like it</span>
      </div>
    ),
  },
  {
    name: 'Smart budget planning',
    text: 'See each person’s share and adjust estimates as your plans change.',
    icon: Wallet,
    className: 'feature--budget',
    preview: (
      <Suspense fallback={<div className="feature-preview-placeholder" />}>
        <DemoBudgetPreview />
      </Suspense>
    ),
  },
  {
    name: 'Interactive maps',
    text: 'Follow your days on a map and open the details from each marker.',
    icon: Map,
    className: 'feature--map',
    preview: (
      <div className="feature-map-sketch" aria-hidden="true">
        <MapPin size={18} />
        <Route size={44} />
        <MapPin size={18} />
      </div>
    ),
  },
  {
    name: 'Travel personality analysis',
    text: 'Find out which experiences shape the way you travel.',
    icon: Compass,
    className: 'feature--personality',
    preview: (
      <div className="feature-personas" aria-hidden="true">
        <Mountain size={21} />
        <span>+</span>
        <TentTree size={21} />
      </div>
    ),
  },
]

function Features() {
  return (
    <section id="features" className="landing-section feature-section">
      <div className="shell">
        <Reveal className="editorial-heading">
          <p className="eyebrow">THE PLANNING TOOLS</p>
          <h2>
            Make the trip <em>yours, together.</em>
          </h2>
        </Reveal>
        <div className="feature-bento">
          {features.map(({ name, text, icon: Icon, className, preview }) => (
            <Reveal key={name} className={`feature-tile ${className}`}>
              <Icon size={22} strokeWidth={1.6} />
              <h3>{name}</h3>
              <p>{text}</p>
              {preview}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function Landing() {
  return (
    <>
      <Hero />
      <BlendSection />
      <HowItWorks />
      <Destinations />
      <Features />
      <section className="landing-section shell" id="try-it">
        <Suspense fallback={<div className="skeleton demo-skeleton" />}>
          <LandingDemo />
        </Suspense>
      </section>
      <section id="about" className="landing-section about-section">
        <Reveal className="shell about-copy">
          <Compass size={34} strokeWidth={1.25} />
          <div>
            <p className="eyebrow">ABOUT DOUVOYAGE</p>
            <h2>Two tastes, one creation.</h2>
          </div>
          <p>
            DouVoyage helps two people plan a trip they can both look forward to. It compares the details that
            matter to each of you, explains the trade-offs, and gives you a place to put the trip together.
          </p>
        </Reveal>
      </section>
      <section className="landing-end">
        <Photo src="/images/road.webp" alt="A winding road through a forest in Vietnam" />
        <Reveal className="shell landing-end-content">
          <h2>Your differences are the beginning of your greatest adventure.</h2>
          <Link className="button button--gold" to="/start">
            Create Your Journey
          </Link>
        </Reveal>
      </section>
      <Footer />
    </>
  )
}
