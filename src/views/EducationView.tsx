import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  Search,
  CheckCircle2,
  Info,
  Calendar,
  Clock,
  ChevronRight,
  MessageCircle,
  GraduationCap,
} from 'lucide-react';

export const EducationView: React.FC = () => {
  const { data, setSelectedArticle, setSelectedServiceForEnquiry, setActiveTab } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [onlyOfficial, setOnlyOfficial] = useState<boolean>(false);

  const categories = [
    'All',
    'JAMB Updates',
    'University Admissions',
    'Polytechnic Admissions',
    'Post-UTME and Screening',
    'Admission Requirements',
    'Registration Guidelines',
    'Scholarships and Opportunities',
    'Academic Announcements',
    'Educational News',
  ];

  const filteredArticles = useMemo(() => {
    return data.articles.filter((art) => {
      const matchCat = selectedCategory === 'All' || art.category === selectedCategory;
      const matchOfficial = !onlyOfficial || art.isOfficialAnnouncement;
      const query = searchFilter.toLowerCase().trim();
      const matchQuery =
        !query ||
        art.title.toLowerCase().includes(query) ||
        art.excerpt.toLowerCase().includes(query) ||
        art.content.toLowerCase().includes(query) ||
        art.tags.some((t) => t.toLowerCase().includes(query));
      return matchCat && matchOfficial && matchQuery;
    });
  }, [data.articles, selectedCategory, searchFilter, onlyOfficial]);

  const handleShareWhatsApp = (e: React.MouseEvent, title: string) => {
    e.stopPropagation();
    const text = encodeURIComponent(
      `*${title}*\n\nRead update from MENMEX DIGITAL SOLUTION TEAM Educational Information Centre:\n${window.location.origin}#education`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleRequestAssistance = () => {
    setSelectedServiceForEnquiry('JAMB and Admission Assistance');
    setActiveTab('consultancy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-white py-10 sm:py-14 space-y-10">

      {/* Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-sky-200 text-xs font-semibold text-[#2563EB]">
              <GraduationCap className="w-3.5 h-3.5" />
              Educational Information Centre
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
              Educational Information & Admission Updates
            </h1>
            <p className="text-slate-600 text-sm leading-relaxed">
              Verified statutory admission announcements, Post-UTME screening schedules, O'Level guidelines, and scholarship alerts curated with accurate sourcing.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-medium text-[#2563EB]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified Official Sourcing</span>
              </div>
              <span className="text-slate-300">·</span>
              <div className="flex items-center gap-1.5">
                <Info className="w-4 h-4 text-slate-500" />
                <span>General Academic Guidance Distinguished</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row items-center gap-4">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search publications (e.g., JAMB 2026, UNILAG Post-UTME, O'Level upload, Scholarships)..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full pl-10 pr-16 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-none focus:border-[#2563EB]"
              />
              {searchFilter && (
                <button
                  onClick={() => setSearchFilter('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-[#111827] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto shrink-0">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#111827] select-none">
                <input
                  type="checkbox"
                  checked={onlyOfficial}
                  onChange={(e) => setOnlyOfficial(e.target.checked)}
                  className="rounded text-[#2563EB] focus:ring-[#2563EB] w-4 h-4 border-slate-300"
                />
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Verified Official Only</span>
                </span>
              </label>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E5E7EB]">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2.5">
              Filter by Category
            </span>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-[#EFF6FF]/60 hover:bg-[#EFF6FF] text-slate-700 border border-[#E5E7EB]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Publications Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Showing {filteredArticles.length} publication{filteredArticles.length === 1 ? '' : 's'}
          </span>
          <button
            onClick={handleRequestAssistance}
            className="text-xs font-semibold text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Need personalized admission guidance?</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {filteredArticles.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-12 text-center space-y-4">
            <Info className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-[#111827]">No matching educational publications found</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Try adjusting your search keywords or clearing the category filter.
            </p>
            <button
              onClick={() => {
                setSelectedCategory('All');
                setSearchFilter('');
                setOnlyOfficial(false);
              }}
              className="px-4 py-2 bg-[#EFF6FF] hover:bg-sky-100 text-[#2563EB] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredArticles.map((article) => (
              <article
                key={article.id}
                onClick={() => setSelectedArticle(article)}
                className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden hover:border-[#38BDF8] transition-colors cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  {article.featuredImage && (
                    <div className="h-48 overflow-hidden relative bg-[#EFF6FF]">
                      <img
                        src={article.featuredImage}
                        alt={article.title}
                        className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute top-2.5 left-2.5 bg-white/95 text-[#2563EB] border border-sky-200 text-[10px] font-semibold px-2.5 py-0.5 rounded-lg">
                        {article.category}
                      </div>
                    </div>
                  )}

                  <div className="p-5 sm:p-6 space-y-3">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>{article.publishDate}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{article.readTime}</span>
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-[#111827] group-hover:text-[#2563EB] transition-colors leading-snug line-clamp-2">
                      {article.title}
                    </h2>

                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {article.excerpt}
                    </p>

                    <div className="pt-1 text-[11px]">
                      {article.isOfficialAnnouncement ? (
                        <div className="flex items-start gap-1.5 text-[#111827] bg-[#EFF6FF] p-2.5 rounded-xl border border-sky-200/70">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                          <div className="leading-tight min-w-0">
                            <span className="font-semibold block">Official Announcement</span>
                            <span className="text-[10px] text-slate-600 truncate block mt-0.5">
                              Src: {article.officialSource}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-slate-600 bg-[#F8FAFC] p-2.5 rounded-xl border border-[#E5E7EB]">
                          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-[10px]">Educational Guidance & Advisory</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
                  <button
                    onClick={(e) => handleShareWhatsApp(e, article.title)}
                    className="text-slate-500 hover:text-emerald-700 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                    title="Share to WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Share</span>
                  </button>

                  <span className="text-[#2563EB] font-semibold text-xs inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    <span>Read Full Guide</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Advisory Assistance Callout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-9 border border-sky-200/70 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <span className="text-[#2563EB] text-xs font-semibold uppercase tracking-wider block">
              Direct Application & Verification Support
            </span>
            <h3 className="text-xl font-bold text-[#111827]">
              Require Assistance With Your Admission or Portal Process?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Submit your enquiry to the MENMEX DIGITAL SOLUTION TEAM advisory desk for guidance on O'Level uploads, profile codes, or screening requirements.
            </p>
          </div>

          <button
            onClick={handleRequestAssistance}
            className="px-6 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white font-semibold text-xs sm:text-sm rounded-xl transition-opacity cursor-pointer shrink-0"
          >
            Request Admission Support
          </button>
        </div>
      </section>

    </div>
  );
};
