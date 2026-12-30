import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  ExternalLink,
  Code,
  TrendingUp,
} from 'lucide-react';

export const ProjectsView: React.FC = () => {
  const { data, setActiveTab, setSelectedServiceForEnquiry } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = [
    'All',
    'Educational Technology & Software',
    'School Management Solutions',
    'Real Estate & Housing Platforms',
    'Commercial Business Applications',
  ];

  const filteredProjects = useMemo(() => {
    if (selectedCategory === 'All') return data.projects;
    return data.projects.filter((p) => p.category === selectedCategory);
  }, [data.projects, selectedCategory]);

  const handleCommissionProject = () => {
    setSelectedServiceForEnquiry('Website Development');
    setActiveTab('consultancy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-white py-10 sm:py-14 space-y-10">

      {/* Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-sky-200 text-xs font-bold text-[#2563EB]">
              Projects &amp; Portfolio
            </span>
            <h1 className="text-2xl sm:text-4xl font-bold text-[#111827] tracking-tight">
              Projects &amp; Portfolio
            </h1>
            <p className="text-slate-600 text-sm leading-relaxed">
              Selected web platforms, examination portals, school management tools, and business applications developed or managed by MENMEX DIGITAL SOLUTION TEAM.
            </p>
          </div>
        </div>
      </section>

      {/* Filter Tabs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                  : 'bg-[#EFF6FF]/60 hover:bg-[#EFF6FF] text-slate-700 border border-[#E5E7EB]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {/* Projects Showcase Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              className="bg-white rounded-3xl border border-[#E5E7EB] overflow-hidden hover:border-[#38BDF8] transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="h-56 sm:h-60 overflow-hidden relative bg-[#EFF6FF] border-b border-[#E5E7EB] flex items-center justify-center">
                  {project.image ? (
                    <img
                      src={project.image}
                      alt={project.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#EFF6FF] to-sky-100 p-6 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#2563EB] bg-white px-3 py-1 rounded-lg border border-sky-200">
                          {project.category}
                        </span>
                        <Code className="w-5 h-5 text-[#2563EB]" />
                      </div>
                      <div className="space-y-2">
                        <span className="text-lg font-bold text-[#111827] block">
                          {project.title}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {project.technologies.slice(0, 4).map((tech, i) => (
                            <span key={i} className="text-[11px] font-mono text-[#2563EB] bg-white px-2.5 py-0.5 rounded-lg border border-sky-200">
                              {tech}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="absolute top-3 right-3 bg-white/95 text-xs font-semibold text-emerald-700 px-2.5 py-1 rounded-lg border border-emerald-200">
                    {project.status}
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <div>
                    <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider block">
                      {project.category}
                    </span>
                    <h2 className="text-xl font-bold text-[#111827] mt-1">
                      {project.title}
                    </h2>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {project.description}
                  </p>

                  {project.impactMetric && (
                    <div className="p-3.5 rounded-2xl bg-[#EFF6FF] border border-sky-200/70 text-xs text-[#111827] flex items-start gap-2.5">
                      <TrendingUp className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold block">Verified Impact:</span>
                        <span className="text-slate-600">{project.impactMetric}</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                      Technologies & Frameworks
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {project.technologies.map((tech, idx) => (
                        <span key={idx} className="text-xs font-mono text-slate-700 bg-[#F8FAFC] px-2.5 py-0.5 rounded-lg border border-[#E5E7EB]">
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#E5E7EB] flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Managed by MENMEX DIGITAL SOLUTION TEAM
                </span>

                {project.externalUrl ? (
                  <a
                    href={project.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white text-xs font-semibold rounded-xl transition-opacity inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Visit Live Platform</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-400 italic">Internal Deployment</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Commission Callout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-9 border border-sky-200/70 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <span className="text-[#2563EB] text-xs font-bold uppercase tracking-wider block">
              Web Development Services
            </span>
            <h3 className="text-xl font-bold text-[#111827]">
              Require a Website or Institutional Portal?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              We build business websites, school portals, examination systems, and custom web applications based on your project scope.
            </p>
          </div>

          <button
            onClick={handleCommissionProject}
            className="px-6 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white font-bold text-xs sm:text-sm rounded-xl transition-opacity cursor-pointer shrink-0"
          >
            Request a Project Quote
          </button>
        </div>
      </section>

    </div>
  );
};
