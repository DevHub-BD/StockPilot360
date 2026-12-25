import { Boxes } from 'lucide-react';

const Footer = () => {
    return (
        <footer className="bg-slate-950 px-5 pb-8 pt-16 text-white lg:px-8">
        <div className="mx-auto grid container gap-12 border-b border-slate-800 pb-12 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <div className="inline-flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Boxes size={23} />
              </div>
              <span className="text-xl font-extrabold">
                StockPilot<span className="text-blue-400">360</span>
              </span>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-7 text-slate-400">
              A smarter way to manage inventory, procurement, warehouses, and
              sales. Keep your business connected and moving forward.
            </p>
          </div>

          <div>
            <h4 className="font-bold">Platform</h4>
            <div className="mt-5 flex flex-col gap-3 text-sm text-slate-400">
              <a href="#features" className="hover:text-white">Features</a>
              <a href="#how-it-works" className="hover:text-white">How It Works</a>
              <a href="#benefits" className="hover:text-white">Benefits</a>
              <a href="#faq" className="hover:text-white">FAQs</a>
            </div>
          </div>

          <div>
            <h4 className="font-bold">Account</h4>
            <div className="mt-5 flex flex-col gap-3 text-sm text-slate-400">
              <a href="/login" className="hover:text-white">Log in</a>
              <a href="/register" className="hover:text-white">Create account</a>
            </div>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 pt-7 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} StockPilot 360. All rights reserved.</p>
          <p>Built for smarter business operations.</p>
        </div>
      </footer>
    );
};

export default Footer;