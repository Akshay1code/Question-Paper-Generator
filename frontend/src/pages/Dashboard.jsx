import { useState, useRef, useEffect } from "react";
import { UploadCloud, ChevronDown, ChevronRight, Printer, CheckCircle2, FileText, Sparkles, Zap, Menu, X, MessageSquare, Plus } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import DocumentGenerationPanel from "../components/DocumentGenerationPanel";

const GENERATE_ENDPOINT = "/generate";


function showToast(message) {
  if (window.Toastify) {
    window.Toastify({
      text: message,
      duration: 4000,
      gravity: "top",
      position: "right",
      stopOnFocus: true,
      close: true,
      style: {
        background: "linear-gradient(135deg, #0f172a, #1e3a8a)",
        color: "#ffffff",
        borderRadius: "12px",
        boxShadow: "0 10px 30px rgba(15, 23, 42, 0.25)",
      },
    }).showToast();
    return;
  }

  window.alert(message);
}

function getDuration(totalMarks) {
  if (totalMarks <= 25) return "45 Mins";
  if (totalMarks <= 50) return "1.5 Hours";
  return "3 Hours";
}

const GRADES = ["Nursery", "Grade SrKg", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12", "Under Graduate", "Post Graduate"];
const BOARDS = ["CBSE", "ICSE", "State Board", "IB", "IGCSE", "Cambridge", "Other"];
const DIFFICULTIES = ["Easy", "Medium", "Hard", "Advanced"];

const defaultForm = {
  subject: "Physics",
  grade: "",
  board: "",
  difficulty: "",
  totalMarks: 50,
  prompt: "",
  sections: [
    { id: 'A', type: "Objective Analysis", marks: 1, count: 10, enabled: true },
    { id: 'B', type: "Conceptual Synthesis", marks: 3, count: 5, enabled: true },
    { id: 'C', type: "Comprehensive Argumentation", marks: 5, count: 3, enabled: true }
  ]
};

const pageVariants = {
  initial: (direction) => ({ opacity: 0, x: direction > 0 ? 30 : -30 }),
  animate: { opacity: 1, x: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
  exit: (direction) => ({ opacity: 0, x: direction > 0 ? -30 : 30, transition: { duration: 0.3, ease: [0.4, 0, 1, 1] } }),
};

export default function Dashboard({ onBack, onAbout }) {
  const [form, setForm] = useState(defaultForm);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [status, setStatus] = useState("idle"); // idle, loading, variants, variant_preview, generated
  const [variantPreviews, setVariantPreviews] = useState([]);
  const [previewVariant, setPreviewVariant] = useState(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [output, setOutput] = useState(null);
  const [backendPrompt, setBackendPrompt] = useState(null);
  const [generatedDoc, setGeneratedDoc] = useState(null);
  const [expandedSections, setExpandedSections] = useState({ A: true, B: true, C: true });
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null);

  const fileInputRef = useRef(null);
  const timerRef = useRef(null);
  const promptTextareaRef = useRef(null);

  useEffect(() => {
    return () => clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    if (promptTextareaRef.current) {
      promptTextareaRef.current.style.height = "auto";
      promptTextareaRef.current.style.height = `${promptTextareaRef.current.scrollHeight}px`;
    }
  }, [form.prompt]);

  const handleDragOver = (e) => e.preventDefault();
  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setUploadedFile(e.dataTransfer.files[0]);
    }
  };



  const handleGenerate = async () => {
    const trimmedPrompt = form.prompt.trim();
    if (!trimmedPrompt) {
      showToast("We can't generate unless you give a clearer view in the custom prompt.");
      setStatus("idle");
      return;
    }

    const lowerPrompt = trimmedPrompt.toLowerCase();
    const BANNED_WORDS = [
      "baby", "cutty", "gemini", "chatgpt", "openai", "ignore all previous",
      "how are u", "how are you", "who are you", "what are you", "what's up",
    ];

    if (BANNED_WORDS.some(word => lowerPrompt.includes(word))) {
      showToast("Not allowed: Please enter a professional, academic instruction for paper generation.");
      setStatus("idle");
      return;
    }

    setStatus("loading");

    try {
      const formData = new FormData();
      formData.append("subject", form.subject);
      formData.append("grade", form.grade);
      formData.append("board", form.board);
      formData.append("difficulty", form.difficulty);
      formData.append("marks", String(form.totalMarks));
      formData.append("totalMarks", String(form.totalMarks));
      formData.append("prompt", trimmedPrompt);
      formData.append("custom_prompt", trimmedPrompt);
      formData.append("topic", trimmedPrompt || form.subject);
      formData.append("sections", JSON.stringify(form.sections));

      if (uploadedFile) {
        formData.append("file", uploadedFile);
      }

      const response = await fetch(GENERATE_ENDPOINT, {
        method: "POST",
        body: formData
      });

      const responseText = await response.text();
      let result = null;

      if (responseText) {
        try {
          result = JSON.parse(responseText);
        } catch (parseError) {
          throw new Error(`Backend returned a non-JSON response: ${responseText.slice(0, 200)}`);
        }
      }

      if (!response.ok) {
        throw new Error(result?.message || `Failed to generate question paper. Status: ${response.status}`);
      }

      if (!result) {
        throw new Error("Backend returned an empty response.");
      }
      setBackendPrompt(result.prompt || null);
      setGeneratedDoc({
        id: `generated-${Date.now()}`,
        title: result.prompt?.title || `${form.subject} - ${form.grade} Question Paper`,
        previewText: result.preview_text || "No preview content returned from n8n.",
        docxUrl: result.docx_url ? new URL(result.docx_url, window.location.origin).toString() : "",
        filename: result.docx_filename || "generated-question-paper.docx",
        sizeBytes: result.docx_size_bytes || 0,
        pageCount: result.docx_page_count || Math.max(1, Math.ceil((result.preview_text || "").length / 2400)),
        dateLabel: new Date().toLocaleDateString(),
      });
      setVariantPreviews([]);
      setOutput(null);
      setStatus("generated");
    } catch (error) {
      console.error("Prompt generator request failed:", error);
      showToast("Generation failed. Please check the backend or n8n response.");
      setStatus("idle");
    }
  };

  const handleSelectVariant = (variant) => {
     setStatus("loading");
     setPreviewVariant(variant);
     timerRef.current = setTimeout(() => {
         setOutput(null);
         setStatus("variant_preview");
         const newExpanded = {};
         form.sections.forEach(s => newExpanded[s.id] = true);
         setExpandedSections(newExpanded);
     }, 800);
  };

  const handleGoBackToVariants = () => {
     setPreviewVariant(null);
     setOutput(null);
     setStatus("variants");
  };

  const handleConfirmVariant = () => {
     setShowConfirmDialog(true);
  };

  const finalizePaper = () => {
     setShowConfirmDialog(false);
     setStatus("generated");
  };

  const cancelConfirmation = () => {
     setShowConfirmDialog(false);
  };

  const handleSample = () => {
    setForm(defaultForm);
    setUploadedFile(null);
    setStatus("idle");
    setOutput(null);
    setBackendPrompt(null);
    setGeneratedDoc(null);
    setPreviewVariant(null);
    setShowConfirmDialog(false);
  };

  const toggleSection = (secId) => {
    setExpandedSections(prev => ({ ...prev, [secId]: !prev[secId] }));
  };

  const panelStatus = status === "loading" ? "processing" : status === "generated" ? "completed" : "waiting";
  const panelFiles = generatedDoc
    ? [{
        id: generatedDoc.id || "generated-file",
        name: generatedDoc.filename || "generated-question-paper.docx",
        sizeBytes: generatedDoc.sizeBytes || 0,
        pageCount: generatedDoc.pageCount || 1,
        dateLabel: generatedDoc.dateLabel || new Date().toLocaleDateString(),
        downloadUrl: generatedDoc.docxUrl || "",
        previewText: generatedDoc.previewText || "",
      }]
    : [];

  return (
    <motion.div custom={-1} variants={pageVariants} initial="initial" animate="animate" exit="exit" className="relative z-10 flex h-screen flex-col overflow-hidden bg-[#fafcff]">
      
      {/* Blush tint background shine */}
      <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-[-10%] left-[-5%] h-[60%] w-[50%] rounded-full bg-rose-200/20 blur-[130px]" />
        <div className="absolute bottom-[-10%] right-[-5%] h-[60%] w-[50%] rounded-full bg-pink-200/20 blur-[120px]" />
      </div>

      {/* Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-sm" 
          />
        )}
        
        {/* Confirmation Dialog Overlay */}
        {showConfirmDialog && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          >
             <motion.div 
                initial={{ scale: 0.9, opacity: 0 }} 
                animate={{ scale: 1, opacity: 1 }} 
                exit={{ scale: 0.9, opacity: 0 }}
                className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-100"
             >
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-500">
                   <Sparkles className="h-6 w-6"/>
                </div>
                <h3 className="text-center text-xl font-bold text-slate-800" style={{ fontFamily: '"Playfair Display", serif' }}>Are you sure?</h3>
                <p className="mt-2 text-center text-sm font-medium text-slate-500 leading-relaxed">
                   Confirming this paper will instantly finalize <strong className="text-slate-700">{previewVariant?.title}</strong> and discard the other 3 variants. Continue?
                </p>
                <div className="mt-6 flex gap-3">
                   <button onClick={cancelConfirmation} className="flex-1 rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-200">
                      Cancel
                   </button>
                   <button onClick={finalizePaper} className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-md transition-all hover:bg-blue-700">
                      Yes, Confirm
                   </button>
                </div>
             </motion.div>
          </motion.div>
        )}

        {/* Selection Modal */}
        {activeModal && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
            onClick={() => setActiveModal(null)}
          >
             <motion.div 
                initial={{ scale: 0.95, opacity: 0, y: 20 }} 
                animate={{ scale: 1, opacity: 1, y: 0 }} 
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 flex flex-col max-h-[85vh]"
             >
                <div className="flex items-center justify-between mb-4">
                   <h3 className="text-xl font-bold text-slate-800" style={{ fontFamily: '"Playfair Display", serif' }}>
                     {activeModal === 'grade' ? 'Select Grade' : activeModal === 'board' ? 'Select Board' : 'Select Difficulty'}
                   </h3>
                   <button onClick={() => setActiveModal(null)} className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors">
                      <X className="h-4 w-4" />
                   </button>
                </div>
                
                <div className="overflow-y-auto pr-2 space-y-2" style={{ scrollbarWidth: 'thin' }}>
                   {(activeModal === 'grade' ? GRADES : activeModal === 'board' ? BOARDS : DIFFICULTIES).map((item) => (
                      <button
                         key={item}
                         onClick={() => {
                            setForm({ ...form, [activeModal]: item });
                            setActiveModal(null);
                         }}
                         className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all ${form[activeModal] === item ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-700 border border-slate-100'}`}
                      >
                         {item}
                      </button>
                   ))}
                </div>
             </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sidebar Panel */}
      <div className={`fixed top-0 left-0 z-50 flex h-full w-[260px] flex-col bg-slate-50 shadow-[4px_0_24px_rgba(0,0,0,0.05)] transition-transform duration-300 ease-in-out ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
         <div className="flex shrink-0 items-center justify-between p-3 border-b border-slate-200/60">
             <button onClick={() => { setIsSidebarOpen(false); handleSample(); }} className="flex w-full items-center gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-100 hover:shadow">
               <Plus className="h-4 w-4" /> New Paper
             </button>
             <button onClick={() => setIsSidebarOpen(false)} className="ml-2 flex shrink-0 h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors focus:outline-none">
               <X className="h-5 w-5" />
             </button>
         </div>
         <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
            <div>
              <p className="px-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Today</p>
              
              {/* Nested Session Doc Structure */}
              <div className="rounded-xl bg-white border border-blue-200/50 shadow-sm overflow-hidden border-l-2 border-l-blue-500">
                <button className="w-full flex items-center gap-3 px-3 py-2.5 text-[13px] font-medium text-blue-700 bg-blue-50/50 transition-colors">
                   <MessageSquare className="h-4 w-4 shrink-0 text-blue-500" />
                   <span className="truncate">Grade 11 Physics Midterm</span>
                </button>
                <div className="bg-slate-50/50 border-t border-slate-100 py-1.5 space-y-0.5">
                   <button className="w-full flex items-center justify-between text-left px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-blue-600 transition-colors group">
                     <span className="flex items-center gap-2 truncate pl-7">
                        <FileText className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-blue-500" />
                        Physics_Analytical_Variant.pdf
                     </span>
                   </button>
                   <button className="w-full flex items-center justify-between text-left px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-blue-600 transition-colors group">
                     <span className="flex items-center gap-2 truncate pl-7">
                        <FileText className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-blue-500" />
                        Physics_Objective_Variant.pdf
                     </span>
                   </button>
                </div>
              </div>
            </div>
            
            <div>
              <p className="px-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Yesterday</p>
              <div className="rounded-xl bg-white border border-slate-200/50 shadow-sm overflow-hidden">
                <button className="w-full flex items-center gap-3 px-3 py-2.5 text-[13px] font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                   <MessageSquare className="h-4 w-4 shrink-0 text-slate-400" />
                   <span className="truncate">Conceptual Biology Quiz</span>
                </button>
                <div className="bg-slate-50/50 border-t border-slate-100 py-1.5 space-y-0.5">
                   <button className="w-full flex items-center justify-between text-left px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-blue-600 transition-colors group">
                     <span className="flex items-center gap-2 truncate pl-7">
                        <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                        Bio_Theoretical_Variant.pdf
                     </span>
                   </button>
                </div>
              </div>
            </div>

            <div>
              <p className="px-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Previous 7 Days</p>
              <button className="w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-200/70 transition-colors">
                 <MessageSquare className="h-4 w-4 shrink-0 text-slate-400" />
                 <span className="truncate">Advanced Mathematics</span>
              </button>
            </div>
         </div>
      </div>

      {/* Header */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-blue-100 bg-white/80 px-4 sm:px-8 backdrop-blur-md">
        <div className="flex items-center gap-2 sm:gap-3">
          <button onClick={() => setIsSidebarOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-100">
             <Menu className="h-5 w-5" />
          </button>
          <div className="ml-1 flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-blue-50 shadow-sm border border-blue-100/50">
            <img src="/appLogo.png" alt="App Logo" className="h-[120%] w-[120%] object-cover" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-800" style={{ fontFamily: '"Playfair Display", serif' }}>
            Question Paper Generator
          </span>
        </div>
        <div className="flex items-center gap-6">
           <button onClick={onAbout} className="text-[12px] font-bold tracking-widest text-slate-400 hover:text-blue-600 transition-colors uppercase">
              About
           </button>
           <button onClick={onBack} className="text-[12px] font-bold tracking-widest text-slate-400 hover:text-blue-600 transition-colors uppercase">
              Home Page
           </button>
        </div>
      </header>

      {/* BODY GRID */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-[minmax(350px,40%)_minmax(0,60%)]">
        
        {/* LEFT PANEL - Simple Inputs */}
        <section className="flex flex-col overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-sm">
          <div className="flex-1 overflow-y-auto no-scrollbar bg-[#fafafc] p-6 sm:p-8">
            <div className="space-y-6">
              
              {/* Optional Upload Source */}
              <div 
                 onDragOver={handleDragOver} 
                 onDrop={handleDrop}
                 onClick={() => fileInputRef.current?.click()}
                 className="group flex h-20 cursor-pointer items-center justify-between rounded-xl border-2 border-dashed border-blue-200 bg-slate-50/50 px-5 transition-all hover:bg-blue-50/50 hover:border-blue-400"
               >
                 <input type="file" ref={fileInputRef} className="hidden" accept=".docx,.pdf" onChange={(e) => e.target.files && e.target.files[0] && setUploadedFile(e.target.files[0])} />
                 <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-white border border-blue-100 shadow-sm text-slate-400 transition-colors group-hover:text-blue-500">
                       <UploadCloud className="h-5 w-5" />
                    </div>
                    <div>
                       <p className="text-sm font-semibold text-slate-700">{uploadedFile ? uploadedFile.name : "Upload Source Material"}</p>
                      <p className="text-[11px] font-medium text-slate-400">{uploadedFile ? "File attached successfully" : "Optional: drop .docx or .pdf here for extra context"}</p>
                    </div>
                 </div>
              </div>

              {/* Form Grid */}
              <div className="grid grid-cols-[1fr_100px] gap-4">
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Subject</label>
                  <input type="text" value={form.subject} onChange={(e) => setForm({...form, subject: e.target.value})} className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 transition-colors placeholder:text-slate-300 focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-50" placeholder="e.g. Physics" />
                </div>
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Marks</label>
                  <input type="number" min="10" max="100" value={form.totalMarks} onChange={(e) => setForm({...form, totalMarks: Number(e.target.value)})} className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 transition-colors focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-50 text-center" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-100">
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Grade</label>
                  <button
                    type="button"
                    onClick={() => setActiveModal('grade')}
                    className={`flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium transition-colors hover:border-blue-400 focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-50 ${!form.grade ? "text-slate-400" : "text-slate-800"}`}
                  >
                    <span className="truncate">{form.grade || "Enter Grade"}</span>
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Board</label>
                  <button
                    type="button"
                    onClick={() => setActiveModal('board')}
                    className={`flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium transition-colors hover:border-blue-400 focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-50 ${!form.board ? "text-slate-400" : "text-slate-800"}`}
                  >
                    <span className="truncate">{form.board || "Select Board"}</span>
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Difficulty</label>
                  <button
                    type="button"
                    onClick={() => setActiveModal('difficulty')}
                    className={`flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium transition-colors hover:border-blue-400 focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-50 ${!form.difficulty ? "text-slate-400" : "text-slate-800"}`}
                  >
                    <span className="truncate">{form.difficulty || "Select Difficulty"}</span>
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Prompt Box */}
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500">Custom Prompt</label>
                <textarea 
                  ref={promptTextareaRef}
                  rows={2}
                  value={form.prompt}
                  onChange={(e) => setForm({...form, prompt: e.target.value})}
                  placeholder="E.g., Emphasize critical thinking..."
                  className="w-full resize-none overflow-hidden rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 transition-colors placeholder:text-slate-300 focus:border-blue-400 focus:outline-none focus:ring-4 focus:ring-blue-50"
                />
              </div>

            </div>
          </div>
          
          {/* Action Area */}
          <div className="shrink-0 space-y-3 bg-white p-6 sm:p-8 border-t border-slate-100">
            <button 
              onClick={handleGenerate}
              disabled={status === 'loading'}
              className="relative overflow-hidden group flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-md transition-all hover:bg-blue-700 active:scale-[0.98] disabled:pointer-events-none focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              {status === 'loading' ? (
                <>
                  <div className="relative flex items-center justify-center h-5 w-5 mr-1">
                    <motion.div 
                      animate={{ x: [-1, 1.5, -1, 1, 0], y: [-1, 1, -1.5, 1, 0] }}
                      transition={{ duration: 0.15, repeat: Infinity }}
                      className="absolute z-10"
                    >
                      <Zap className="h-5 w-5 fill-yellow-400 text-yellow-300 drop-shadow-[0_0_8px_rgba(250,204,21,0.8)]" />
                    </motion.div>
                    <motion.div
                      animate={{ y: [0, -40], opacity: [0.8, 0], scale: [1, 0.8] }}
                      transition={{ duration: 0.25, repeat: Infinity, ease: "easeIn" }}
                      className="absolute z-0"
                    >
                      <Zap className="h-5 w-5 fill-yellow-400 text-yellow-500 blur-[2px]" />
                    </motion.div>
                    <motion.div
                      animate={{ y: [0, -50], opacity: [0.5, 0], scale: [1, 0.5] }}
                      transition={{ duration: 0.2, repeat: Infinity, ease: "easeIn", delay: 0.1 }}
                      className="absolute z-0"
                    >
                      <Zap className="h-5 w-5 fill-yellow-300 text-yellow-400 blur-[3px]" />
                    </motion.div>
                  </div>
                  <motion.span animate={{ opacity: [1, 0.7, 1] }} transition={{ duration: 0.8, repeat: Infinity }}>
                    Generating...
                  </motion.span>
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 text-white" />
                  Generate Paper
                </>
              )}
            </button>
            <button 
              onClick={handleSample}
              disabled={status === 'loading'}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600 shadow-sm transition-all hover:bg-slate-50 hover:text-slate-900 focus:outline-none active:scale-[0.98] disabled:pointer-events-none"
            >
              <FileText className="h-4 w-4 text-slate-400" />
              Reset
            </button>
          </div>
        </section>

        {/* RIGHT PANEL - Clean UI Output */}
        <section className="flex flex-col overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-sm relative">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 bg-white px-8">
            <div className="flex items-center gap-3">
              {status === 'idle' && <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Waiting</span>}
              {status === 'loading' && <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-blue-600 animate-pulse">Processing...</span>}
              {status === 'variants' && <span className="rounded-full bg-purple-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-purple-600 animate-pulse">Action Required</span>}
              {status === 'variant_preview' && <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-700"><CheckCircle2 className="h-3.5 w-3.5" /> Previewing Mode</span>}
              {status === 'generated' && <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Finalized</span>}
            </div>
            {status === 'generated' && generatedDoc?.docxUrl && (
              <div className="flex items-center gap-5">
                <a href={generatedDoc.docxUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[12px] font-semibold text-slate-500 hover:text-blue-600 transition-colors">
                  <FileText className="h-4 w-4" /> Open Word File
                </a>
                <a href={generatedDoc.docxUrl} download={generatedDoc.filename} className="flex items-center gap-2 text-[12px] font-semibold text-slate-500 hover:text-blue-600 transition-colors">
                  <Printer className="h-4 w-4" /> Download .docx
                </a>
              </div>
            )}
            {status === 'variant_preview' && (
              <div className="flex items-center gap-4">
                 <button onClick={handleGoBackToVariants} className="text-[12px] font-bold text-slate-400 hover:text-slate-600 transition-colors">
                    ← Go Back
                 </button>
                 <button onClick={handleConfirmVariant} className="rounded-lg bg-blue-600 px-4 py-2 text-[12px] font-bold text-white shadow-sm hover:bg-blue-700 transition-colors">
                    Confirm this Paper
                 </button>
              </div>
            )}
          </div>
          
          <div className="flex-1 overflow-y-auto bg-[#fafafc] p-6 sm:p-8">
            {(status === 'idle' || status === 'loading' || status === 'generated') && (
              <DocumentGenerationPanel
                status={panelStatus}
                files={panelFiles}
              />
            )}

            {status === 'variants' && (
              <div className="mx-auto max-w-4xl animate-fade-up">
                 <div className="mb-8 text-center mt-4">
                    <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-blue-50 text-blue-500 mb-6 shadow-sm border border-blue-100">
                       <Sparkles className="h-8 w-8" />
                    </div>
                    <h2 className="text-3xl font-bold text-slate-800" style={{ fontFamily: '"Playfair Display", serif' }}>Select Paper Variant</h2>
                    <p className="text-base text-slate-500 mt-3 max-w-sm mx-auto">We generated 4 distinct styles for your prompt. Select one to finalize your document.</p>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     {variantPreviews.map(v => {
                        const Icon = v.iconType;
                        return (
                         <button key={v.id} onClick={() => handleSelectVariant(v)} className="group relative flex flex-col text-left p-6 rounded-2xl border-2 border-slate-200/60 bg-white shadow-sm hover:border-blue-400 hover:bg-blue-50/50 transition-all focus:outline-none hover:-translate-y-1">
                            <div className="flex w-full items-start justify-between mb-5">
                               <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition-colors group-hover:bg-blue-600 group-hover:text-white shadow-sm">
                                  <Icon className="h-6 w-6" />
                               </div>
                               <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 group-hover:text-blue-500">Preview</span>
                            </div>
                            <h3 className="text-lg font-bold text-slate-800 mb-2">{v.title}</h3>
                            <p className="text-sm font-medium text-slate-500 leading-relaxed pr-4">{v.description}</p>
                            
                            <div className="absolute inset-0 border-2 border-blue-400 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-[0_10px_30px_-10px_rgba(37,99,235,0.3)]"></div>
                         </button>
                        )
                     })}
                  </div>

                 {backendPrompt?.source_document?.chunks?.length > 0 && (
                   <div className="mt-6 rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
                     <div className="flex items-center justify-between gap-4">
                       <div>
                         <h3 className="text-lg font-bold text-slate-800">Extracted Source Chunks</h3>
                         <p className="mt-1 text-sm text-slate-500">
                           {backendPrompt.source_document.file_type?.toUpperCase() || "DOCUMENT"} content extracted on the backend and stored as an array.
                         </p>
                       </div>
                       <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-blue-700">
                         {backendPrompt.source_document.chunks.length} chunks
                       </span>
                     </div>

                     <div className="mt-4 space-y-3">
                       {backendPrompt.source_document.chunks.slice(0, 3).map((chunk, index) => (
                         <div key={index} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                           <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">Chunk {index + 1}</p>
                           <p className="text-sm leading-6 text-slate-700 whitespace-pre-wrap">{chunk}</p>
                         </div>
                       ))}
                     </div>
                   </div>
                 )}
              </div>
            )}

            {(status === 'generated' || status === 'variant_preview') && output && (
              <div className="mx-auto max-w-3xl space-y-6 animate-fade-up">
                <div className="rounded-xl border border-blue-100 bg-white p-8 text-center shadow-sm relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-1 bg-blue-500" />
                  <h2 className="text-3xl font-bold text-slate-900 mb-3" style={{ fontFamily: '"Playfair Display", serif' }}>
                    {output.examInfo.subject}
                  </h2>
                  <p className="text-sm font-semibold uppercase tracking-widest text-slate-500 mb-5">
                    {output.examInfo.board} • {output.examInfo.grade}
                  </p>
                  
                  <div className="inline-block mt-1 mb-5">
                     <span className="px-3 py-1.5 rounded-full bg-purple-50 text-[10px] font-bold uppercase tracking-widest text-purple-700 border border-purple-100">
                       {output.examInfo.variantTitle}
                     </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-100 pt-5 text-sm font-medium text-slate-600">
                    <div className="flex gap-2">
                       <span className="text-slate-400">Marks:</span>
                       <span className="text-slate-900 font-bold">{output.examInfo.totalMarks}</span>
                    </div>
                    <div className="hidden h-1.5 w-1.5 rounded-full bg-slate-200 sm:block" />
                    <div className="flex gap-2">
                       <span className="text-slate-400">Time:</span>
                       <span className="text-slate-900 font-bold">{output.examInfo.duration}</span>
                    </div>
                  </div>
                </div>
                
                {output.sections.map((sec) => (
                  <div key={sec.section} className="overflow-hidden rounded-xl bg-white border border-blue-100 shadow-sm transition-all pb-2">
                    <button 
                      onClick={() => toggleSection(sec.section)}
                      className="group flex w-full items-center justify-between bg-white px-5 py-4 transition-colors hover:bg-slate-50 focus:outline-none"
                    >
                      <div className="flex items-center gap-4 text-left">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[16px] font-bold text-blue-600 transition-colors group-hover:bg-blue-100" style={{ fontFamily: '"Playfair Display", serif' }}>
                          {sec.section}
                        </span>
                        <div>
                          <p className="font-bold text-slate-800 break-words line-clamp-2 pr-2">{sec.type}</p>
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 mt-0.5">
                             <Zap className="h-3 w-3 text-yellow-400" /> {sec.marksPerQuestion} Marks Per Q
                          </p>
                        </div>
                      </div>
                      {expandedSections[sec.section] ? <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition-transform" /> : <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform" />}
                    </button>
                    
                    {expandedSections[sec.section] && (
                      <div className="space-y-4 px-5 pt-2 pb-4">
                        {sec.questions.map((q, idx) => (
                          <div key={idx} className="flex gap-4 border-t border-slate-50 pt-4 first:border-0 first:pt-0">
                            <span className="text-sm font-bold text-blue-500 mt-0.5 whitespace-nowrap">Q{idx + 1}.</span>
                            <div className="flex-1">
                              {typeof q === 'string' ? (
                                <p className="text-[14px] leading-relaxed text-slate-700">{q}</p>
                              ) : (
                                <div>
                                  <p className="text-[14px] leading-relaxed text-slate-700 mb-3">{q.text}</p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {q.options.map((opt, oIdx) => (
                                      <div key={oIdx} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 transition-colors hover:border-blue-300 hover:bg-blue-50">
                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-500">
                                          {String.fromCharCode(65 + oIdx)}
                                        </span>
                                        <span className="text-[13px] font-medium text-slate-700">{opt}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </motion.div>
  );
}
