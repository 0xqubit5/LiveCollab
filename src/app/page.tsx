"use client";

import React, { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  ArrowRight,
  Zap,
  Shield,
  Globe,
  ChevronDown,
  Sparkles,
  Terminal,
  Share2,
  Command,
  Cpu,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '../lib/utils';
import UserMenu from '../components/auth/UserMenu';
import ThemeToggle from '../components/ThemeToggle';

const StartNowScreen = dynamic(() => import('../components/StartNowScreen'), {
  ssr: false,
});

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6 },
};

const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.1,
    },
  },
};

interface FeatureItem {
  icon: LucideIcon;
  title: string;
  desc: string;
}

const FEATURES: FeatureItem[] = [
  { icon: Globe, title: "Real-time Sync", desc: "Operational Transform algorithms ensure every keystroke is synced instantly across the globe." },
  { icon: Terminal, title: "Cloud Terminal", desc: "Full terminal access in the browser. Run Node, Python, C++, and Java instantly." },
  { icon: Users, title: "Multiplayer Cursors", desc: "See exactly where your team is working with colorful, labeled presence cursors." },
  { icon: Sparkles, title: "Smart Syntax", desc: "Advanced syntax highlighting and bracket matching for over 50+ languages." },
  { icon: Shield, title: "Secure Rooms", desc: "End-to-end encrypted sessions with ephemeral room IDs that vanish after use." },
  { icon: Command, title: "Command Palette", desc: "Keyboard-first navigation. Switch files, run code, and change themes without touching the mouse." },
];

const STEPS = [
  { step: "01", title: "Create a Room", desc: "One click to spin up a fresh environment." },
  { step: "02", title: "Share the Link", desc: "Send the URL to your team. No signup required." },
  { step: "03", title: "Start Building", desc: "Code, debug, and execute together instantly." },
] as const;

const FAQS = [
  { q: "Is LiveCollab really free?", a: "Yes! You can create unlimited rooms and collaborate for free. We may introduce premium features for enterprises later." },
  { q: "What languages are supported?", a: "We support JavaScript, TypeScript, Python, Java, C++, and more via the Piston execution API." },
  { q: "Is my code saved?", a: "Currently, sessions are ephemeral. Code lives as long as the room is active. We recommend saving locally for long-term storage." },
  { q: "Can I use this for interviews?", a: "Absolutely. Many companies use LiveCollab for system design and coding interviews due to its low latency and simplicity." },
] as const;

const FeatureCard = React.memo(function FeatureCard({
  feature,
  index,
  isActive,
  onToggle,
}: {
  feature: FeatureItem;
  index: number;
  isActive: boolean;
  onToggle: (index: number) => void;
}) {
  const cardRef = useRef<HTMLButtonElement>(null);
  const lastPointerTypeRef = useRef<string>("");
  const Icon = feature.icon;

  const setPointerPosition = (clientX: number, clientY: number) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${clientX - rect.left}px`);
    el.style.setProperty("--my", `${clientY - rect.top}px`);
  };

  return (
    <motion.button
      ref={cardRef}
      type="button"
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.1 }}
      data-active={isActive ? "true" : undefined}
      aria-pressed={isActive}
      onPointerEnter={(e) => {
        if (e.pointerType === "touch") return;
        setPointerPosition(e.clientX, e.clientY);
        if (cardRef.current) {
          cardRef.current.dataset.hovered = "true";
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "touch") return;
        setPointerPosition(e.clientX, e.clientY);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        if (cardRef.current) {
          delete cardRef.current.dataset.hovered;
        }
      }}
      onPointerDown={(e) => {
        lastPointerTypeRef.current = e.pointerType;
        setPointerPosition(e.clientX, e.clientY);
      }}
      onClick={(e) => {
        const isKeyboard = e.clientX === 0 && e.clientY === 0;
        if (isKeyboard && cardRef.current) {
          cardRef.current.style.setProperty("--mx", "50%");
          cardRef.current.style.setProperty("--my", "50%");
        }
        const isPhoneOrTouch =
          lastPointerTypeRef.current === "touch" ||
          window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
        lastPointerTypeRef.current = "";
        if (isPhoneOrTouch) {
          onToggle(index);
        }
      }}
      className="feature-card relative flex flex-col items-start w-full overflow-hidden p-5 rounded-xl bg-zinc-900/50 border border-white/5 light:bg-[#fbf6ec] light:border-[#5c3d2e]/15 text-left cursor-pointer transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e03a56]/60 light:focus-visible:ring-[#6f4528]/50 motion-reduce:transition-none"
    >
      {/* Base dark / day layer */}
      <span className="w-9 h-9 rounded-lg bg-white/5 border border-transparent light:bg-[#5c3d2e]/8 light:border-[#5c3d2e]/10 flex items-center justify-center mb-4">
        <Icon className="w-4 h-4 text-zinc-400 light:text-[#6f4528]" aria-hidden="true" />
      </span>
      <span className="block text-base font-bold mb-1.5 text-white light:text-[#2b1d14]">{feature.title}</span>
      <span className="block text-zinc-400 light:text-[#5c4332] leading-relaxed text-xs">{feature.desc}</span>

      {/* Masked radial texture reveal layer (crimson red in Night, espresso brown in Day) */}
      <span
        aria-hidden="true"
        className="feature-cream-reveal pointer-events-none absolute inset-0 flex flex-col items-start rounded-xl p-5 text-left"
      >
        <span className="w-9 h-9 rounded-lg bg-[#fff5f6]/15 border border-[#fff5f6]/25 light:bg-[#f6efe2]/12 light:border-[#f6efe2]/20 flex items-center justify-center mb-4">
          <Icon className="w-4 h-4 text-[#fff5f6] light:text-[#f6efe2]" aria-hidden="true" />
        </span>
        <span className="block text-base font-bold mb-1.5 text-[#fff5f6] light:text-[#f6efe2]">{feature.title}</span>
        <span className="block text-[#fce8eb] light:text-[#e3d3bc] leading-relaxed text-xs">{feature.desc}</span>
      </span>
    </motion.button>
  );
});

export default function Home() {
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [hasOpenedStart, setHasOpenedStart] = useState(false);
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [activeFeature, setActiveFeature] = useState<number | null>(null);

  const handleCloseStart = useCallback(() => {
    setIsStartOpen(false);
  }, []);

  const handleToggleFeature = useCallback((index: number) => {
    setActiveFeature((prev) => (prev === index ? null : index));
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-[#050505] text-zinc-100 light:bg-[#f6efe2] light:text-[#2b1d14] font-sans selection:bg-indigo-500/30 light:selection:bg-[#6f4528]/20 overflow-x-hidden">

      {/* Navbar */}
      <nav className="fixed top-0 inset-x-0 z-50 flex items-center justify-between px-6 py-4 border-b border-white/5 bg-[#050505]/70 light:border-[#5c3d2e]/15 light:bg-[#f6efe2]/82 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <Link
      href="/"
      className="group flex items-center gap-0 rounded-lg px-4 py-2 cursor-pointer"
      aria-label="LiveCollab Home"
    >
      {/* Centered Logo Icon */}
      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
        <Image
          src="/Livecollab.svg"
          alt="LiveCollab logo"
          width={32}
          height={32}
          preload
          unoptimized
          className="relative z-10 h-8 w-8 object-contain"
        />
      </div>

      {/* Brand Text */}
      <span className="text-2xl font-bold tracking-tight text-white light:text-[#2b1d14] -ml-1">
        LiveCollab
      </span>
    </Link>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm font-medium text-zinc-400 light:text-[#5c4332]">
          <a href="#features" className="hover:text-white light:hover:text-[#2b1d14] transition-colors">Features</a>
          <a href="#how-it-works" className="hover:text-white light:hover:text-[#2b1d14] transition-colors">How it Works</a>
          <a href="#faq" className="hover:text-white light:hover:text-[#2b1d14] transition-colors">FAQ</a>
        </div>
        <div className="flex items-center gap-3 sm:gap-4">
          <ThemeToggle />
          <UserMenu />
        </div>
      </nav>

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative min-h-screen pt-32 pb-20 px-6 flex flex-col items-center justify-center overflow-hidden">
          {/* Subtle background accent */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-200 h-100 bg-indigo-600/10 light:bg-[#a6723e]/18 rounded-full blur-[120px] opacity-30 light:opacity-60 pointer-events-none"></div>

          <motion.div
            initial="initial"
            animate="animate"
            variants={staggerContainer}
            className="relative z-10 max-w-5xl w-full text-center"
          >
            <motion.div variants={fadeInUp} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-indigo-300 light:bg-[#6f4528]/10 light:border-[#6f4528]/20 light:text-[#5c3920] mb-8 hover:bg-white/10 light:hover:bg-[#6f4528]/15 transition-colors cursor-pointer">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 light:bg-[#8c5a35] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500 light:bg-[#6f4528]"></span>
              </span>
              v2.0 Under Work: Real-time Cursors & Cloud Execution
              <ArrowRight className="w-3 h-3 ml-1" aria-hidden="true" />
            </motion.div>

            <motion.h1 variants={fadeInUp} className="text-6xl md:text-8xl font-black tracking-tight text-balance mb-8 leading-[1.1] light:text-[#2b1d14]">
              Collaboration, <br />
              <span className="text-indigo-400 light:text-[#6f4528]">
                Synchronized.
              </span>
            </motion.h1>

            <motion.p variants={fadeInUp} className="text-xl text-zinc-400 light:text-[#5c4332] mb-10 max-w-2xl mx-auto leading-relaxed">
              Experience the future of pair programming. reliable real-time sync,
              instant cloud environments, and zero-config setup.
            </motion.p>

            <motion.div variants={fadeInUp} className="flex items-center justify-center w-full max-w-md mx-auto mb-20">
              <button
                type="button"
                onClick={() => {
                  setHasOpenedStart(true);
                  setIsStartOpen(true);
                }}
                className="group relative w-full sm:w-auto h-12 px-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white light:bg-[#6f4528] light:hover:bg-[#56331c] light:text-[#fbf6ec] font-bold text-sm transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
                Start Now
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </motion.div>

            {/* HERO VISUALIZATION */}
            <motion.div
              variants={fadeInUp}
              className="relative mx-auto max-w-5xl rounded-xl border border-white/10 bg-[#0c0c0e] shadow-2xl shadow-indigo-900/20 light:border-[#5c3d2e]/20 light:bg-[#fbf6ec] light:shadow-[#4a2e1b]/15 overflow-hidden"
              style={{
                perspective: '1000px',
                transformStyle: 'preserve-3d',
                transform: 'rotateX(2deg)'
              }}
            >
              {/* Fake Browser Header */}
              <div className="flex items-center justify-between px-4 py-3 bg-white/5 border-b border-white/5 light:bg-[#efe5d1] light:border-[#5c3d2e]/15">
                <div className="flex gap-2">
                  <div className="w-3 h-3 rounded-full bg-red-500/20 light:bg-[#c96a52]/45"></div>
                  <div className="w-3 h-3 rounded-full bg-yellow-500/20 light:bg-[#c99b42]/45"></div>
                  <div className="w-3 h-3 rounded-full bg-green-500/20 light:bg-[#6f8f5e]/45"></div>
                </div>
                <div className="text-xs text-zinc-600 light:text-[#7d614c] font-mono">LiveCollab/demo</div>
                <div className="w-16"></div>
              </div>

              {/* Fake Editor Content */}
              <div className="grid grid-cols-12 h-100 text-left">
                {/* Sidebar */}
                <div className="col-span-3 border-r border-white/5 light:border-[#5c3d2e]/15 light:bg-[#f3e9d6] p-4 space-y-3 hidden md:block">
                  <div className="flex items-center gap-2 text-indigo-400 light:text-[#6f4528] text-xs font-bold mb-4"><Terminal className="w-4 h-4" aria-hidden="true" /> PROJECT</div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-zinc-400 light:text-[#2b1d14] text-xs px-2 py-1 bg-white/5 light:bg-[#5c3d2e]/10 rounded-sm"><div className="w-2 h-2 rounded-full bg-yellow-400 light:bg-[#b8860b]"></div> main.js</div>
                    <div className="flex items-center gap-2 text-zinc-600 light:text-[#7d614c] text-xs px-2 py-1"><div className="w-2 h-2 rounded-full bg-blue-400 light:bg-[#4c6f8a]"></div> util.ts</div>
                    <div className="flex items-center gap-2 text-zinc-600 light:text-[#7d614c] text-xs px-2 py-1"><div className="w-2 h-2 rounded-full bg-purple-400 light:bg-[#805568]"></div> style.css</div>
                  </div>
                </div>

                {/* Code Area */}
                <div className="col-span-12 md:col-span-9 p-6 font-mono text-sm tabular-nums relative">
                  <div className="absolute top-10 right-10 flex gap-2">
                    <div className="flex items-center gap-1 text-xs px-2 py-1 rounded-sm bg-orange-500/20 text-orange-400 border border-orange-500/30 light:bg-[#8c5a35]/15 light:text-[#6f4528] light:border-[#8c5a35]/30">
                      <div className="w-1.5 h-1.5 rounded-full bg-orange-500 light:bg-[#8c5a35] animate-pulse"></div> Sarah (Typing)
                    </div>
                  </div>

                  <div className="text-zinc-500 light:text-[#9c826d]">1 &nbsp; <span className="text-purple-400 light:text-[#7d3c4a]">import</span> <span className="light:text-[#2b1d14]">React</span> <span className="text-purple-400 light:text-[#7d3c4a]">from</span> <span className="light:text-[#5c3920]">&apos;react&apos;</span>;</div>
                  <div className="text-zinc-500 light:text-[#9c826d]">2</div>
                  <div className="text-zinc-500 light:text-[#9c826d]">3 &nbsp; <span className="text-blue-400 light:text-[#355c7d]">function</span> <span className="text-yellow-200 light:text-[#8c5a18]">App</span>() {'{'}</div>
                  <div className="text-zinc-500 light:text-[#9c826d]">4 &nbsp; &nbsp; <span className="text-purple-400 light:text-[#7d3c4a]">return</span> (</div>
                  <div className="text-zinc-500 light:text-[#9c826d]">5 &nbsp; &nbsp; &nbsp; <span className="text-zinc-300 light:text-[#4a3728]">&lt;div className=&quot; collaborative-magic &quot;&gt;</span></div>
                  <div className="text-zinc-500 light:text-[#9c826d] flex items-center">
                    6 &nbsp; &nbsp; &nbsp; &nbsp; <span className="text-zinc-100 light:text-[#2b1d14]">Synchronized State</span>
                    <div className="h-4 w-0.5 bg-orange-500 light:bg-[#8c5a35] ml-0.5 animate-pulse"></div>
                    <span className="ml-2 text-[10px] bg-orange-500 text-black light:bg-[#6f4528] light:text-[#fbf6ec] px-1 rounded-sm font-sans font-bold">Sarah</span>
                  </div>
                  <div className="text-zinc-500 light:text-[#9c826d]">7 &nbsp; &nbsp; &nbsp; <span className="text-zinc-300 light:text-[#4a3728]">&lt;/div&gt;</span></div>
                  <div className="text-zinc-500 light:text-[#9c826d]">8 &nbsp; &nbsp; );</div>
                  <div className="text-zinc-500 light:text-[#9c826d]">9 &nbsp; {'}'}</div>

                  {/* Floating Elements */}
                  <div className="absolute bottom-6 right-6 p-4 rounded-xl bg-zinc-900 border border-white/10 light:bg-[#f3e9d6] light:border-[#5c3d2e]/15 shadow-lg max-w-xs">
                    <div className="flex gap-3 mb-2">
                      <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center text-green-400 light:bg-[#6f4528]/15 light:text-[#5c3920] text-xs font-bold">JD</div>
                      <div className="bg-white/5 light:bg-[#fbf6ec] rounded-lg p-2 text-xs text-zinc-300 light:text-[#3d2a1d]">
                        Hey! I just fixed the bug in line 6. Ready to deploy? 🚀
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </section>

        {/* STATS / TRUST */}
        <section className="py-10 border-y border-white/5 bg-white/2 light:border-[#5c3d2e]/15 light:bg-[#ede2cd]">
          <div className="max-w-6xl mx-auto px-6 flex flex-wrap justify-center gap-12 md:gap-24 opacity-60 light:opacity-80 grayscale hover:grayscale-0 transition-all duration-500">
            <div className="flex items-center gap-2 text-lg font-bold text-white light:text-[#3a2417]"><Globe className="w-5 h-5" aria-hidden="true" /> Global Scale</div>
            <div className="flex items-center gap-2 text-lg font-bold text-white light:text-[#3a2417]"><Shield className="w-5 h-5" aria-hidden="true" /> Enterprise Secure</div>
            <div className="flex items-center gap-2 text-lg font-bold text-white light:text-[#3a2417] tabular-nums"><Cpu className="w-5 h-5" aria-hidden="true" /> 90% {'<'} Uptime</div>
            <div className="flex items-center gap-2 text-lg font-bold text-white light:text-[#3a2417]"><Zap className="w-5 h-5" aria-hidden="true" /> Blazing Fast</div>
          </div>
        </section>

        {/* FEATURES GRID */}
        <section id="features" className="py-32 px-6 relative">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-20">
              <h2 className="text-4xl md:text-5xl font-black tracking-tight text-balance mb-6 light:text-[#2b1d14]">Everything you need.</h2>
              <p className="text-xl text-zinc-400 light:text-[#5c4332] max-w-2xl mx-auto">
                Built for power users. Every feature is designed to keep you and your team in sync.
              </p>
            </div>

            <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {FEATURES.map((feature, i) => (
                <FeatureCard
                  key={feature.title}
                  feature={feature}
                  index={i}
                  isActive={activeFeature === i}
                  onToggle={handleToggleFeature}
                />
              ))}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="py-32 px-6 bg-zinc-900/30 border-y border-white/5 light:bg-[#ede2cd] light:border-[#5c3d2e]/15 relative overflow-hidden">
          <div className="max-w-6xl mx-auto relative z-10">
            <div className="flex flex-col md:flex-row items-center justify-between gap-16">
              <div className="w-full md:w-1/2">
                <h2 className="text-4xl md:text-5xl font-black tracking-tight leading-[1.1] text-balance mb-8 light:text-[#2b1d14]">Ready in seconds. <br />Not minutes.</h2>
                <div className="space-y-8">
                  {STEPS.map((s) => (
                    <div key={s.step} className="flex gap-6">
                      <div className="text-3xl font-black text-indigo-500/20 light:text-[#6f4528]/35 font-mono tabular-nums">{s.step}</div>
                      <div>
                        <h4 className="text-xl font-bold mb-1 text-white light:text-[#2b1d14]">{s.title}</h4>
                        <p className="text-zinc-400 light:text-[#5c4332] text-sm">{s.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="w-full md:w-1/2 relative">
                {/* Abstract representation of connection */}
                <div className="aspect-square relative flex items-center justify-center">
                  <div className="absolute inset-0 bg-indigo-500/5 light:bg-[#a6723e]/12 rounded-full blur-3xl"></div>
                  <div className="relative z-10 bg-zinc-900 border border-white/10 light:bg-[#fbf6ec] light:border-[#5c3d2e]/15 p-8 rounded-2xl shadow-lg light:shadow-[#4a2e1b]/10">
                    <div className="flex items-center gap-4 mb-6">
                      <div className="w-12 h-12 rounded-full bg-indigo-500 light:bg-[#6f4528] flex items-center justify-center text-white light:text-[#fbf6ec] font-bold text-xl">D</div>
                      <div className="flex-1 h-2 bg-zinc-800 light:bg-[#e3d3bc] rounded-full overflow-hidden">
                        <div className="h-full w-full bg-indigo-500 light:bg-[#6f4528] origin-left"></div>
                      </div>
                      <div className="w-12 h-12 rounded-full bg-purple-500 light:bg-[#8c5a35] flex items-center justify-center text-white light:text-[#fbf6ec] font-bold text-xl">S</div>
                    </div>
                    <div className="space-y-3 font-mono text-xs tabular-nums">
                      <div className="flex justify-between text-zinc-500 light:text-[#7d614c]"><span>STATUS</span> <span className="text-green-400 light:text-[#4e6b3f]">CONNECTED</span></div>
                      <div className="flex justify-between text-zinc-500 light:text-[#7d614c]"><span>LATENCY</span> <span className="text-white light:text-[#2b1d14]">24ms</span></div>
                      <div className="flex justify-between text-zinc-500 light:text-[#7d614c]"><span>ENCRYPTION</span> <span className="text-white light:text-[#2b1d14]">AES-256</span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-32 px-6 bg-[#050505] light:bg-[#f6efe2]">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-balance mb-12 text-center light:text-[#2b1d14]">Frequently Asked Questions</h2>
            <div className="space-y-4">
              {FAQS.map((item, i) => (
                <div key={item.q} className="border border-white/5 rounded-2xl bg-zinc-900/30 light:border-[#5c3d2e]/15 light:bg-[#fbf6ec] overflow-hidden">
                  <button
                    onClick={() => setActiveFaq(activeFaq === i ? null : i)}
                    className="flex items-center justify-between w-full p-6 text-left hover:bg-white/5 light:hover:bg-[#5c3d2e]/5 transition-colors"
                  >
                    <span className="font-semibold text-lg light:text-[#2b1d14]">{item.q}</span>
                    <ChevronDown className={cn("w-5 h-5 transition-transform text-zinc-500 light:text-[#7d614c]", activeFaq === i ? "rotate-180" : "")} aria-hidden="true" />
                  </button>
                  <AnimatePresence>
                    {activeFaq === i && (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: "auto" }}
                        exit={{ height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="p-6 pt-0 text-zinc-400 light:text-[#5c4332] leading-relaxed border-t border-white/5 light:border-[#5c3d2e]/12">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FOOTER */}
        <footer className="py-20 px-6 border-t border-white/5 bg-[#020202] light:border-[#5c3d2e]/15 light:bg-[#e8dac1]">
          <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-12">
            <div className="col-span-2 md:col-span-1">
              <div className="flex items-center gap-2 mb-6">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden">
                  <Image
                    src="/Livecollab.svg"
                    alt="LiveCollab logo"
                    width={24}
                    height={24}
                    unoptimized
                    className="w-6 h-6 object-contain select-none"
                  />
                </div>
                <span className="text-xl font-bold tracking-tight text-white light:text-[#2b1d14]">LiveCollab</span>
              </div>
              <p className="text-zinc-500 light:text-[#5c4332] text-sm mb-6">
                Redefining how developers collaborate. Built for the modern web.
              </p>
              <div className="flex gap-4">
                <a href="#" aria-label="Website" className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white light:bg-[#5c3d2e]/10 light:hover:bg-[#5c3d2e]/20 light:text-[#5c4332] light:hover:text-[#2b1d14] transition-colors"><Globe className="w-4 h-4" aria-hidden="true" /></a>
                <a href="#" aria-label="Share" className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white light:bg-[#5c3d2e]/10 light:hover:bg-[#5c3d2e]/20 light:text-[#5c4332] light:hover:text-[#2b1d14] transition-colors"><Share2 className="w-4 h-4" aria-hidden="true" /></a>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-white light:text-[#2b1d14] mb-6">Product</h4>
              <ul className="space-y-4 text-sm text-zinc-500 light:text-[#5c4332]">
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Features</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Integrations</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Pricing</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Changelog</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-white light:text-[#2b1d14] mb-6">Resources</h4>
              <ul className="space-y-4 text-sm text-zinc-500 light:text-[#5c4332]">
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Documentation</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">API Reference</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Community</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Help Center</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-white light:text-[#2b1d14] mb-6">Legal</h4>
              <ul className="space-y-4 text-sm text-zinc-500 light:text-[#5c4332]">
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Privacy</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Terms</a></li>
                <li><a href="#" className="hover:text-indigo-400 light:hover:text-[#2b1d14] transition-colors">Security</a></li>
              </ul>
            </div>
          </div>
          <div className="max-w-6xl mx-auto mt-20 pt-8 border-t border-white/5 light:border-[#5c3d2e]/15 flex flex-col sm:flex-row items-center justify-center gap-3 text-zinc-600 light:text-[#7d614c] text-sm">
            <span>&copy; Crafted with ❤️ in Jaipur</span>
            <span className="hidden sm:inline text-zinc-700 light:text-[#5c3d2e]/30" aria-hidden="true">·</span>
            <a
              href="https://github.com/0xqubit5/LiveCollab"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/4 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/20 hover:bg-white/9 hover:text-white light:border-[#5c3d2e]/20 light:bg-[#5c3d2e]/7 light:text-[#4a2e1b] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#5c3d2e]/14 light:hover:text-[#2b1d14] transition-colors"
            >
              <svg
                className="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                />
              </svg>
              GitHub
            </a>
          </div>
        </footer>

      </main>

      {hasOpenedStart && (
        <StartNowScreen
          isOpen={isStartOpen}
          onClose={handleCloseStart}
        />
      )}
    </div>
  );
}
