
import Hero from "@/components/home/Hero";
import Features from "@/components/home/Features";
import Workflow from "@/components/home/Workflow";
import Benefits from "@/components/home/Benefits";
import CallToAction from "@/components/home/CallToAction";
import FAQ from "@/components/home/FAQ";
import Footer from "@/components/home/Footer";
import Navbar from "@/components/layout/HomeNavbar";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-white text-slate-900">
      <Navbar />
      <Hero />

      <div className="border-y border-slate-100 bg-slate-50 px-5 py-8 text-center text-sm font-semibold text-slate-500">
        INVENTORY • WAREHOUSE • PROCUREMENT • ANALYTICS
      </div>

      <Features />
      <Workflow />
      <Benefits />
      <CallToAction />
      <FAQ />
      <Footer />
    </main>
  );
}
