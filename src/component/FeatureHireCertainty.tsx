import { useNavigate } from 'react-router-dom';
import { motion, type Variants } from 'framer-motion';

export default function FeatureHireCertainty() {
  const navigate = useNavigate();

  const fadeUp: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } }
  };

  const staggerContainer: Variants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
  };

  return (
    <div className="min-h-screen bg-[#FAF5EF] text-[#050505] font-sans overflow-x-hidden">
      {/* Navigation */}
      <nav className="w-full px-6 py-6 md:px-12 flex justify-between items-center fixed top-0 left-0 z-50 bg-[#FAF5EF]/80 backdrop-blur-md border-b border-black/5">
        <button onClick={() => navigate('/')} className="font-bold text-xl tracking-tight hover:opacity-70 transition-opacity">
          Skillora
        </button>
        <button onClick={() => navigate('/auth?mode=signup')} className="px-5 py-2.5 bg-black text-white rounded-full font-medium text-sm hover:bg-black/80 transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5">
          Get Started
        </button>
      </nav>

      {/* Hero Section */}
      <section className="w-full pt-40 pb-24 px-6 md:px-12 flex flex-col items-center text-center">
        <motion.div 
          className="max-w-4xl"
          initial="hidden"
          animate="visible"
          variants={staggerContainer}
        >
          <motion.div variants={fadeUp} className="text-xs font-semibold uppercase tracking-wider text-black/40 mb-6 flex items-center justify-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            Employer Benefit 01
          </motion.div>
          <motion.h1 variants={fadeUp} className="text-5xl md:text-7xl lg:text-8xl font-bold tracking-tighter leading-[1.05] mb-8 text-[#050505]">
            Hire certainty.
          </motion.h1>
          <motion.p variants={fadeUp} className="text-lg md:text-xl font-normal max-w-2xl mx-auto leading-relaxed text-black/60">
            Stop guessing if a candidate can code based on their resume. See them execute actual challenges in real-time.
          </motion.p>
        </motion.div>
      </section>

      {/* Details Section */}
      <section className="w-full bg-white py-32 px-6 md:px-12 border-t border-black/5">
        <motion.div 
          className="max-w-[80rem] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
          variants={staggerContainer}
        >
          
          <motion.div variants={fadeUp} className="bg-[#FAF5EF] p-10 rounded-3xl border border-black/5 shadow-sm">
            <h2 className="text-3xl font-bold tracking-tight mb-6 text-black">
              What it does
            </h2>
            <div className="space-y-6 text-base md:text-lg text-black/70 leading-relaxed font-normal">
              <p>
                The Skillora platform allows you to invite candidates to a sandboxed environment where they must solve a technical problem relevant to your stack.
              </p>
              <p>
                Instead of reading about what they claim to know, you watch how they approach a problem, structure their code, and debug errors. The environment records their keystrokes, execution history, and final output.
              </p>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="p-10">
            <h2 className="text-3xl font-bold tracking-tight mb-8 text-black">
              How it helps you
            </h2>
            <div className="space-y-8">
              
              <div className="flex gap-4 items-start group">
                <div className="w-10 h-10 rounded-full bg-black text-white flex items-center justify-center text-sm font-bold shrink-0 mt-1 shadow-md group-hover:scale-110 transition-transform">1</div>
                <div>
                  <h4 className="font-bold text-lg mb-2 text-black tracking-tight">Eliminates False Positives</h4>
                  <p className="text-black/60 text-base leading-relaxed">No more interviewing candidates who look great on paper but fail basic coding assessments in person. You only talk to verified developers.</p>
                </div>
              </div>

              <div className="flex gap-4 items-start group">
                <div className="w-10 h-10 rounded-full bg-black text-white flex items-center justify-center text-sm font-bold shrink-0 mt-1 shadow-md group-hover:scale-110 transition-transform">2</div>
                <div>
                  <h4 className="font-bold text-lg mb-2 text-black tracking-tight">Saves Engineering Hours</h4>
                  <p className="text-black/60 text-base leading-relaxed">Your senior engineers no longer need to spend hours grading take-home assignments. The platform automatically verifies constraints and correctness.</p>
                </div>
              </div>

              <div className="flex gap-4 items-start group">
                <div className="w-10 h-10 rounded-full bg-black text-white flex items-center justify-center text-sm font-bold shrink-0 mt-1 shadow-md group-hover:scale-110 transition-transform">3</div>
                <div>
                  <h4 className="font-bold text-lg mb-2 text-black tracking-tight">Removes Bias</h4>
                  <p className="text-black/60 text-base leading-relaxed">Evaluate candidates strictly on their technical output and architectural decisions, not their university name or previous employers.</p>
                </div>
              </div>

            </div>
          </motion.div>
          
        </motion.div>
      </section>

      {/* Footer CTA */}
      <section className="py-32 px-6 text-center bg-[#FAF5EF]">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={fadeUp}
        >
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-10 text-black">
            Ready to hire with certainty?
          </h2>
          <button onClick={() => navigate('/auth?mode=signup&intent=employer')} className="px-8 py-4 bg-black text-white rounded-full font-medium text-base hover:bg-black/80 transition-all shadow-xl hover:shadow-2xl hover:-translate-y-1">
            Deploy your first challenge
          </button>
        </motion.div>
      </section>
    </div>
  );
}
