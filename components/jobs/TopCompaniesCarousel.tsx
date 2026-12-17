'use client';

import { useRef, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Star, X, Loader2 } from 'lucide-react';
import { TOP_COMPANIES, TopCompany } from '@/lib/jobs/topCompanies';

interface TopCompaniesCarouselProps {
  selectedCompany: string | null;
  loadingCompany: string | null;
  onSelectCompany: (companyName: string) => void;
}

const PASTEL_BOXES = [
  'bg-orange-50/80 dark:bg-orange-950/30',
  'bg-rose-50/80 dark:bg-rose-950/30',
  'bg-amber-50/80 dark:bg-amber-950/30',
];

const AVATAR_COLORS = [
  'bg-blue-600',
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-sky-600',
];

function CompanyLogo({ company, index }: { company: TopCompany; index: number }) {
  const [failed, setFailed] = useState(false);
  const logoUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(company.domain)}&sz=128`;
  const avatarBg = AVATAR_COLORS[index % AVATAR_COLORS.length];

  if (failed) {
    return (
      <div
        className={`w-12 h-12 rounded-xl ${avatarBg} text-white font-black text-sm flex items-center justify-center shadow-sm`}
      >
        {company.name.slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={logoUrl}
      alt={`${company.name} logo`}
      className="h-12 max-h-12 w-auto object-contain rounded-lg"
      onLoad={(e) => {
        // Google returns a 16x16 generic globe when no favicon exists
        if (e.currentTarget.naturalWidth <= 16) setFailed(true);
      }}
      onError={() => setFailed(true)}
    />
  );
}

function CompanyCard({
  company,
  index,
  isSelected,
  isLoading,
  onSelect,
}: {
  company: TopCompany;
  index: number;
  isSelected: boolean;
  isLoading: boolean;
  onSelect: () => void;
}) {
  const pastel = PASTEL_BOXES[index % PASTEL_BOXES.length];

  return (
    <div
      className={`w-[80vw] sm:w-[46%] lg:w-[23.5%] min-w-[250px] max-w-[290px] h-[252px] snap-start shrink-0 bg-white dark:bg-slate-900 rounded-2xl border p-5 flex flex-col items-center text-center justify-between shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all ${
        isSelected
          ? 'ring-2 ring-blue-600 border-blue-500 dark:border-blue-400'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="h-12 flex items-center justify-center">
        <CompanyLogo company={company} index={index} />
      </div>

      <div className={`w-full rounded-xl px-3 py-2 ${pastel}`}>
        <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
          {company.name}
        </div>
        {company.rating != null && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 flex items-center justify-center gap-1">
            <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
            <span>{company.rating}</span>
            {company.reviewCount && <span>· {company.reviewCount} reviews</span>}
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 min-h-[2rem]">
        {company.tagline}
      </p>

      <button
        type="button"
        onClick={onSelect}
        disabled={isLoading}
        className="px-5 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:hover:bg-blue-900/70 dark:text-blue-300 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 inline-flex items-center gap-1.5 disabled:opacity-60"
      >
        {isLoading && <Loader2 className="h-3 w-3 animate-spin" />}
        View jobs
      </button>
    </div>
  );
}

export function TopCompaniesCarousel({
  selectedCompany,
  loadingCompany,
  onSelectCompany,
}: TopCompaniesCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [showAllModal, setShowAllModal] = useState(false);

  const updateScrollButtons = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  };

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, []);

  const scrollByCard = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const offset = direction === 'right' ? 280 : -280;
    el.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <section aria-label="Top companies hiring" className="space-y-4">
      <div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Top companies hiring
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Pick a company to see its live openings
        </p>
      </div>

      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={updateScrollButtons}
          className="flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        >
          {TOP_COMPANIES.map((company, idx) => (
            <CompanyCard
              key={company.id}
              company={company}
              index={idx}
              isSelected={selectedCompany === company.name}
              isLoading={loadingCompany === company.name}
              onSelect={() => onSelectCompany(company.name)}
            />
          ))}
        </div>

        {canScrollLeft && (
          <button
            type="button"
            aria-label="Scroll companies left"
            onClick={() => scrollByCard('left')}
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 absolute left-1 top-1/2 -translate-y-1/2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        {canScrollRight && (
          <button
            type="button"
            aria-label="Scroll companies right"
            onClick={() => scrollByCard('right')}
            className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 absolute right-1 top-1/2 -translate-y-1/2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setShowAllModal(true)}
          className="px-6 py-2 rounded-full border border-blue-500 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          View all companies
        </button>
      </div>

      {showAllModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All top companies hiring"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowAllModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full max-h-[85vh] flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  All Top Companies Hiring ({TOP_COMPANIES.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select a company to search its live openings
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowAllModal(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 justify-items-center">
              {TOP_COMPANIES.map((company, idx) => (
                <CompanyCard
                  key={company.id}
                  company={company}
                  index={idx}
                  isSelected={selectedCompany === company.name}
                  isLoading={loadingCompany === company.name}
                  onSelect={() => {
                    setShowAllModal(false);
                    onSelectCompany(company.name);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
