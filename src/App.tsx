/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Building2, 
  FileText, 
  Search, 
  Send, 
  UserCircle2, 
  CheckCircle2, 
  ChevronRight, 
  Loader2, 
  LogOut,
  Linkedin,
  MessageSquare,
  Sparkles,
  RefreshCw,
  Plus
} from 'lucide-react';
import { auth, signInWithGoogle, logout, db, handleFirestoreError, OperationType } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, addDoc, query, where, getDocs, serverTimestamp, doc, updateDoc } from 'firebase/firestore';
import { analyzeJobMatches, identifyTargetProfiles, generateOutreachMessage, JobMatch, OutreachProfile } from './services/geminiService';
import { cn } from './lib/utils';
import ReactMarkdown from 'react-markdown';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  
  // Form State
  const [cvText, setCvText] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [jobListings, setJobListings] = useState('');
  
  // Results State
  const [matches, setMatches] = useState<JobMatch[]>([]);
  const [profiles, setProfiles] = useState<(OutreachProfile & { message?: string; id?: string })[]>([]);
  const [activeStep, setActiveStep] = useState(1);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleStartAnalysis = async () => {
    if (!cvText || !companyName || !jobListings) return;
    
    setAnalyzing(true);
    try {
      // 1. Save CV
      await addDoc(collection(db, 'cvs'), {
        text: cvText,
        userId: user?.uid,
        createdAt: serverTimestamp()
      });

      // 2. Perform AI Analysis for Job Matches
      const jobMatches = await analyzeJobMatches(cvText, companyName, jobListings);
      setMatches(jobMatches);

      // 3. Save Job Search
      const searchRef = await addDoc(collection(db, 'jobSearches'), {
        companyName,
        rawJobText: jobListings,
        matchingJobs: jobMatches,
        userId: user?.uid,
        createdAt: serverTimestamp()
      });

      // 4. Identify Target Profiles if matches found
      if (jobMatches.length > 0) {
        const targetProfiles = await identifyTargetProfiles(companyName, jobMatches);
        
        // 5. Save Target Profiles & Generate Initial Messages
        const profilesWithId = await Promise.all(targetProfiles.map(async (p) => {
          const docRef = await addDoc(collection(db, 'targetProfiles'), {
            searchId: searchRef.id,
            role: p.role,
            description: p.description,
            status: 'draft',
            userId: user?.uid,
            createdAt: serverTimestamp()
          });
          
          return { ...p, id: docRef.id };
        }));
        
        setProfiles(profilesWithId);
        setActiveStep(2);
      } else {
        setActiveStep(2); // Still move to step 2 to show "no matches"
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'analysis_flow');
    } finally {
      setAnalyzing(false);
    }
  };

  const generateMessageForProfile = async (profileId: string, role: string) => {
    const profileIndex = profiles.findIndex(p => p.id === profileId);
    if (profileIndex === -1) return;

    // Use the first matched job for context
    const bestFitJob = matches[0]?.title || "Open Positions";
    
    try {
      const message = await generateOutreachMessage(cvText, bestFitJob, role, companyName);
      
      const newProfiles = [...profiles];
      newProfiles[profileIndex].message = message;
      setProfiles(newProfiles);

      // Update in Firestore
      await updateDoc(doc(db, 'targetProfiles', profileId), {
        suggestedMessage: message
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `targetProfiles/${profileId}`);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#F8F9FA]">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 overflow-hidden relative">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-indigo-500 via-transparent to-transparent animate-pulse" />
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-3xl text-center space-y-12 relative z-10"
        >
          <div className="flex justify-center">
            <div className="w-20 h-20 bg-indigo-600 rounded-2xl flex items-center justify-center rotate-6 shadow-2xl shadow-indigo-500/20">
              <Sparkles className="w-10 h-10 text-white" />
            </div>
          </div>
          <div className="space-y-4">
            <h1 className="text-7xl md:text-9xl font-black tracking-tighter leading-none uppercase">
              Connect<span className="text-indigo-500">Scope</span> <br/> <span className="opacity-50">Strategist</span>
            </h1>
            <p className="text-xl text-slate-400 font-medium max-w-xl mx-auto uppercase tracking-widest">
              Strategic Outreach Optimizer • AI Powered
            </p>
          </div>
          <button 
            onClick={signInWithGoogle}
            className="group relative inline-flex items-center gap-4 bg-white text-slate-900 px-10 py-5 rounded-xl font-black text-xs uppercase tracking-[0.2em] hover:bg-indigo-600 hover:text-white transition-all duration-500 hover:scale-105 active:scale-95 shadow-xl shadow-white/5"
          >
            <Linkedin className="w-5 h-5 grayscale group-hover:grayscale-0 transition-all" />
            Establish AI Connection
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden">
      {/* Header Section */}
      <header className="flex items-center justify-between px-8 py-4 bg-white border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">ConnectScope <span className="text-indigo-600">AI</span></h1>
            <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest leading-none mt-1">Strategic Outreach Optimizer</p>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden md:flex items-center gap-3 px-4 py-2 bg-slate-100 rounded-full border border-slate-200 shadow-inner">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse shadow-sm shadow-green-500/50"></div>
            <span className="text-xs font-bold text-slate-600 tracking-tight italic">{user.email}</span>
          </div>
          <button 
            onClick={logout}
            className="p-2.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-xl transition-all hover:rotate-90"
            title="Disconnect"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden p-6 gap-6 relative">
        <AnimatePresence mode="wait">
          {activeStep === 1 ? (
            <motion.div 
              key="input-screen"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              className="flex-1 flex gap-8 max-w-5xl mx-auto items-center"
            >
              <div className="w-1/2 space-y-6">
                <div className="space-y-2">
                  <h2 className="text-xs font-black uppercase tracking-[0.3em] text-indigo-600">Configuration</h2>
                  <h3 className="text-5xl font-black tracking-tighter leading-tight">Define Your <br/> Mission Target</h3>
                  <p className="text-slate-500 text-lg leading-relaxed">Provide your professional background and the company you wish to infiltrate. Our AI will map the influence hierarchy.</p>
                </div>
                
                <div className="flex gap-4">
                   <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Step 1</p>
                      <p className="text-sm font-bold">Paste CV</p>
                   </div>
                   <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Step 2</p>
                      <p className="text-sm font-bold">Target Org</p>
                   </div>
                   <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Step 3</p>
                      <p className="text-sm font-bold">Outreach</p>
                   </div>
                </div>
              </div>

              <div className="flex-1 space-y-4 bg-white p-8 rounded-[40px] border border-slate-200 shadow-2xl shadow-slate-200/50">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 ml-1">Curriculum Vitae</label>
                    <textarea 
                      value={cvText}
                      onChange={(e) => setCvText(e.target.value)}
                      placeholder="Input resume text..."
                      className="w-full min-h-[120px] p-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none text-sm font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5 col-span-2">
                       <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 ml-1">Target Company</label>
                       <div className="relative">
                          <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                          <input 
                            type="text"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder="e.g. Acme Corp"
                            className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all text-sm font-bold"
                          />
                       </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 ml-1">Open Positions / Job Listings</label>
                    <textarea 
                      value={jobListings}
                      onChange={(e) => setJobListings(e.target.value)}
                      placeholder="Paste job descriptions..."
                      className="w-full min-h-[120px] p-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none text-sm font-medium"
                    />
                  </div>

                  <button 
                    onClick={handleStartAnalysis}
                    disabled={analyzing || !cvText || !companyName || !jobListings}
                    className={cn(
                      "w-full py-5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 transition-all duration-300 transform active:scale-95",
                      analyzing 
                        ? "bg-slate-100 text-slate-300 cursor-not-allowed" 
                        : "bg-indigo-600 text-white hover:bg-slate-900 shadow-xl shadow-indigo-900/10"
                    )}
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Synchronizing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-5 h-5" />
                        Initialize Analysis
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="results-screen"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex-1 flex gap-6 overflow-hidden"
            >
              {/* Left Column: Matches */}
              <section className="flex flex-col w-1/4 gap-4">
                <div className="flex items-center justify-between px-2">
                  <h2 className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em]">Target Intel</h2>
                  <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">{companyName}</span>
                </div>
                <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                  <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                    <h3 className="text-sm font-bold tracking-tight">Identified Roles</h3>
                    <span className="w-6 h-6 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center text-[10px] font-black">{matches.length}</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {matches.length > 0 ? matches.map((match, i) => (
                      <div key={i} className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl group hover:bg-indigo-50 transition-colors">
                        <div className="flex items-start gap-2 mb-2">
                           <div className="w-1.5 h-1.5 bg-indigo-600 rounded-full mt-1.5"></div>
                           <p className="text-sm font-bold text-slate-900 leading-snug">{match.title}</p>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed font-medium italic">"{match.relevanceReason.substring(0, 80)}..."</p>
                      </div>
                    )) : (
                      <div className="text-center py-8 text-slate-400 italic text-xs">No direct matches identified.</div>
                    )}
                  </div>
                </div>
              </section>

              {/* Center Column: Profiles */}
              <section className="flex flex-col flex-1 gap-4 overflow-hidden">
                <h2 className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em] px-2">High-Influence Profiles</h2>
                <div className="flex-1 overflow-y-auto space-y-4 pr-2">
                  {profiles.map((profile, i) => (
                    <motion.div 
                      key={profile.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.1 }}
                      className={cn(
                        "bg-white rounded-2xl border-l-4 p-6 shadow-sm border border-slate-200 transition-all",
                        profile.message ? "border-l-indigo-500 shadow-md" : "border-l-slate-200 opacity-90"
                      )}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex gap-4">
                          <div className="w-16 h-16 bg-slate-100 rounded-full flex-shrink-0 flex items-center justify-center border-2 border-white shadow-inner">
                            <UserCircle2 className="w-8 h-8 text-slate-300" />
                          </div>
                          <div className="space-y-1">
                            <h4 className="text-xl font-black tracking-tighter text-slate-900 leading-none">{profile.role}</h4>
                            <p className="text-sm text-indigo-600 font-bold tracking-tight uppercase">{companyName} Ecosystem</p>
                            <div className="pt-1 flex gap-2">
                               <span className="text-[9px] px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full font-black uppercase tracking-wider">Influencer</span>
                               <span className="text-[9px] px-2 py-0.5 bg-slate-100 text-slate-500 rounded-full font-black uppercase tracking-wider">AI Target</span>
                            </div>
                          </div>
                        </div>
                        {!profile.message && (
                          <button 
                            onClick={() => generateMessageForProfile(profile.id!, profile.role)}
                            className="px-5 py-2.5 bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-slate-900 transition-all shadow-lg shadow-indigo-600/20 active:scale-95"
                          >
                            Forge Message
                          </button>
                        )}
                      </div>
                      <div className="mt-4 pt-4 border-t border-slate-100">
                        <p className="text-xs text-slate-500 italic leading-relaxed font-medium">"{profile.description}"</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </section>

              {/* Right Column: Message Forge */}
              <section className="flex flex-col w-1/3 gap-4">
                <h2 className="text-[10px] font-black uppercase text-slate-500 tracking-[0.2em] px-2">AI Message Forge</h2>
                <div className="flex-1 bg-slate-900 rounded-[32px] p-8 flex flex-col shadow-2xl shadow-indigo-900/20 relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-8 opacity-5">
                    <Sparkles className="w-40 h-40 text-white" />
                  </div>
                  
                  <div className="flex items-center gap-3 mb-8 relative z-10">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/50 flex items-center justify-center">
                       <MessageSquare className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                        <span className="text-[10px] font-black text-indigo-300 uppercase tracking-[0.2em] block">Status: READY</span>
                        <span className="text-xs font-bold text-white tracking-tight">Active Strategic Draft</span>
                    </div>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto pr-2 space-y-6 relative z-10 scrollbar-hide">
                    {profiles.some(p => p.message) ? (
                      <AnimatePresence mode="wait">
                        {profiles.filter(p => p.message).slice(-1).map(activeProfile => (
                          <motion.div 
                            key={activeProfile.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-6"
                          >
                            <div className="space-y-4 font-medium text-slate-300 leading-relaxed text-sm">
                               <ReactMarkdown>{activeProfile.message}</ReactMarkdown>
                            </div>
                            <div className="pt-8 border-t border-slate-800 grid grid-cols-2 gap-4">
                               <button 
                                 onClick={() => navigator.clipboard.writeText(activeProfile.message || '')}
                                 className="py-4 bg-white text-slate-900 text-[10px] font-black uppercase tracking-[0.2em] rounded-xl hover:bg-indigo-100 transition-all active:scale-95 shadow-lg shadow-black/20"
                               >
                                 Copy Vector
                               </button>
                               <button 
                                 onClick={() => window.open(`https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(activeProfile.role + " " + companyName)}`, '_blank')}
                                 className="py-4 bg-indigo-600 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded-xl hover:bg-white hover:text-slate-900 transition-all active:scale-95 shadow-lg shadow-indigo-600/20"
                               >
                                 Open LinkedIn
                               </button>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-40">
                         <div className="w-16 h-16 rounded-full border-2 border-dashed border-slate-700 flex items-center justify-center">
                            <Loader2 className="w-8 h-8 text-slate-700" />
                         </div>
                         <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Awaiting vector selection...</p>
                      </div>
                    )}
                  </div>
                  
                  <div className="mt-8 pt-6 border-t border-slate-800 flex items-center justify-between relative z-10">
                     <button 
                       onClick={() => {
                          setMatches([]);
                          setProfiles([]);
                          setJobListings('');
                          setCompanyName('');
                          setActiveStep(1);
                       }}
                       className="text-[10px] font-black text-slate-500 hover:text-indigo-400 uppercase tracking-widest transition-colors flex items-center gap-2"
                     >
                       <RefreshCw className="w-3 h-3" />
                       Reset Mission
                     </button>
                     <div className="flex gap-1">
                        {[...Array(3)].map((_, i) => <div key={i} className="w-1 h-3 bg-slate-800 rounded-full" />)}
                     </div>
                  </div>
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Status Bar */}
      <footer className="px-8 py-3 bg-slate-100 border-t border-slate-200 shrink-0 flex items-center justify-between">
        <div className="flex gap-8 text-[9px] font-black text-slate-400 uppercase tracking-widest">
          <span className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-green-500 rounded-full shadow-sm shadow-green-500/50"></span> 
            Logic Core: ONLINE
          </span>
          <span className="flex items-center gap-2">
             <div className="w-4 h-0.5 bg-slate-300"></div>
             Model: GEMINI-3-FLASH
          </span>
          <span className="hidden md:inline">Mission Context: LinkedIn Strategy</span>
        </div>
        <div className="text-[9px] font-black text-slate-300 uppercase tracking-[0.2em] italic">
          Sys_Ver_2.4.0_Stable
        </div>
      </footer>
    </div>
  );
}
