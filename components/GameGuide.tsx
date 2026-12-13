import Header from './Header';
import Footer from './Footer';

type GuideProps = {
  title: string;
  intro: string;
  sections: [string, string][];
};

export default function GameGuide({ title, intro, sections }: GuideProps) {
  return (
    <div className="min-h-screen bg-[#0b1424] text-slate-50">
      <Header />
      <main className="mx-auto max-w-4xl px-5 py-12 sm:py-16">
        <p className="mb-3 text-sm font-bold uppercase tracking-widest text-[#c1fc55]">Football Squares</p>
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mb-9 mt-4 max-w-2xl text-lg text-slate-300">{intro}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {sections.map(([label, text]) => (
            <section key={label} className="rounded-2xl border border-slate-700 bg-[#121f33] p-6">
              <h2 className="mb-3 text-xl font-bold text-sky-200">{label}</h2>
              <p className="leading-relaxed text-slate-200">{text}</p>
            </section>
          ))}
        </div>
        <a href="/play/index.html" className="mt-8 inline-block rounded-xl bg-[#c1fc55] px-6 py-3 font-bold text-[#0b1424]">
          Play free →
        </a>
      </main>
      <Footer />
    </div>
  );
}
