"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";

import {
  assemblePrompt,
  generatePromptWithAI,
  IndustryOption,
  listPromptIndustries,
  PromptFAQItem,
} from "@/services/prompt-builder-service";

interface PromptBuilderPanelProps {
  agentName: string;
  language: string;
  onApplyPrompt: (systemPrompt: string, openingLine: string) => void;
}

type BuilderMode = "guided" | "ai";

function normalizeLang(lang: string): "en" | "hi" | "ar" {
  if (lang === "hi" || lang === "ar") return lang;
  return "en";
}

export default function PromptBuilderPanel({
  agentName,
  language,
  onApplyPrompt,
}: PromptBuilderPanelProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<BuilderMode>("guided");
  const [industries, setIndustries] = useState<IndustryOption[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [busy, setBusy] = useState(false);

  const [industryId, setIndustryId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [goal, setGoal] = useState("");
  const [tone, setTone] = useState<"warm" | "professional" | "concise">("warm");
  const [voiceGender, setVoiceGender] = useState<"female" | "male">("female");
  const [faqs, setFaqs] = useState<PromptFAQItem[]>([]);
  const [collectInput, setCollectInput] = useState("");
  const [fallbackRule, setFallbackRule] = useState("");
  const [notes, setNotes] = useState("");

  const [lastPreview, setLastPreview] = useState<{ openingLine: string; wordCount: number } | null>(null);

  useEffect(() => {
    if (!open || industries.length > 0) return;
    let cancelled = false;
    setLoadingTemplates(true);
    listPromptIndustries()
      .then((data) => {
        if (cancelled) return;
        setIndustries(data);
        if (data.length > 0) {
          setIndustryId(data[0].id);
          if (data[0].templates.length > 0) {
            setTemplateId(data[0].templates[0].id);
            setCollectInput(data[0].templates[0].default_collect_fields.join(", "));
          }
        }
      })
      .catch(() => {
        if (!cancelled) toast.error("Couldn't load prompt templates.");
      })
      .finally(() => {
        if (!cancelled) setLoadingTemplates(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, industries.length]);

  const selectedIndustry = useMemo(
    () => industries.find((i) => i.id === industryId) ?? null,
    [industries, industryId]
  );

  const selectedTemplate = useMemo(
    () => selectedIndustry?.templates.find((t) => t.id === templateId) ?? null,
    [selectedIndustry, templateId]
  );

  const handleIndustryChange = (nextId: string) => {
    setIndustryId(nextId);
    const nextInd = industries.find((i) => i.id === nextId);
    const firstTpl = nextInd?.templates[0];
    setTemplateId(firstTpl?.id ?? "");
    setCollectInput(firstTpl ? firstTpl.default_collect_fields.join(", ") : "");
  };

  const handleTemplateChange = (nextTplId: string) => {
    setTemplateId(nextTplId);
    const tpl = selectedIndustry?.templates.find((t) => t.id === nextTplId);
    if (tpl) setCollectInput(tpl.default_collect_fields.join(", "));
  };

  const addFaq = () => {
    if (faqs.length >= 10) return;
    setFaqs((prev) => [...prev, { question: "", answer: "" }]);
  };

  const updateFaq = (index: number, field: keyof PromptFAQItem, value: string) => {
    setFaqs((prev) => prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)));
  };

  const removeFaq = (index: number) => {
    setFaqs((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAssemble = async () => {
    if (!industryId || !templateId) {
      toast.error("Select an industry and template first.");
      return;
    }
    setBusy(true);
    try {
      const cleanFaqs = faqs.filter((f) => f.question.trim() && f.answer.trim());
      const collectFields = collectInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await assemblePrompt({
        industry_id: industryId,
        template_id: templateId,
        agent_name: agentName.trim(),
        goal: goal.trim(),
        language: normalizeLang(language),
        voice_gender: voiceGender,
        tone,
        faqs: cleanFaqs,
        collect_fields: collectFields,
        fallback_rule: fallbackRule.trim() || undefined,
      });
      setLastPreview({ openingLine: res.opening_line, wordCount: res.word_count });
      onApplyPrompt(res.system_prompt, res.opening_line);
      toast.success(`Prompt built (${res.word_count} words)`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Couldn't build prompt.");
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAI = async () => {
    if (notes.trim().length < 5) {
      toast.error("Add a few words describing what the agent should do.");
      return;
    }
    setBusy(true);
    try {
      const res = await generatePromptWithAI({
        notes: notes.trim(),
        language: normalizeLang(language),
        voice_gender: voiceGender,
        tone,
      });
      setLastPreview({ openingLine: res.opening_line, wordCount: res.word_count });
      onApplyPrompt(res.system_prompt, res.opening_line);
      toast.success(`AI script generated (${res.word_count} words)`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Couldn't generate prompt.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
            <Wand2 className="w-4 h-4 text-indigo-600" />
            Prompt Builder
          </h4>
          <p className="text-xs text-slate-500">
            Build a clean phone-call prompt inside V3 without copying from external tools.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 transition-colors"
        >
          {open ? "Hide" : "Open Builder"}
        </button>
      </div>

      {open && (
        <div className="space-y-4 pt-2 border-t border-indigo-100/80">
          {/* Mode Tabs */}
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("guided")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                mode === "guided" ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Guided Builder (Free)
            </button>
            <button
              type="button"
              onClick={() => setMode("ai")}
              className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1 transition-colors ${
                mode === "ai" ? "bg-indigo-600 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Generate with AI
            </button>
          </div>

          {/* Shared tone & voice gender */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-medium text-slate-600">
              <span>Tone</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as "warm" | "professional" | "concise")}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
              >
                <option value="warm">Warm & conversational</option>
                <option value="professional">Calm & professional</option>
                <option value="concise">Crisp & direct</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-slate-600">
              <span>Voice Gender (for Hindi grammar)</span>
              <select
                value={voiceGender}
                onChange={(e) => setVoiceGender(e.target.value as "female" | "male")}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </label>
          </div>

          {mode === "guided" ? (
            loadingTemplates ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                <span>Loading industry templates…</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs font-medium text-slate-600">
                    <span>Industry</span>
                    <select
                      value={industryId}
                      onChange={(e) => handleIndustryChange(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
                    >
                      {industries.map((ind) => (
                        <option key={ind.id} value={ind.id}>
                          {ind.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-600">
                    <span>Use Case Template</span>
                    <select
                      value={templateId}
                      onChange={(e) => handleTemplateChange(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
                    >
                      {(selectedIndustry?.templates ?? []).map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {selectedTemplate && (
                  <p className="text-xs text-slate-500">{selectedTemplate.summary}</p>
                )}

                <label className="block space-y-1 text-xs font-medium text-slate-600">
                  <span>Campaign Goal (1–2 lines)</span>
                  <input
                    type="text"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="What should this call achieve?"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
                  />
                </label>

                <label className="block space-y-1 text-xs font-medium text-slate-600">
                  <span>Details to Collect (comma-separated)</span>
                  <input
                    type="text"
                    value={collectInput}
                    onChange={(e) => setCollectInput(e.target.value)}
                    placeholder="e.g. callback time, preferred option"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
                  />
                </label>

                {/* FAQs */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600">
                      Key Business Facts / FAQs (optional)
                    </span>
                    <button
                      type="button"
                      onClick={addFaq}
                      disabled={faqs.length >= 10}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add fact
                    </button>
                  </div>
                  {faqs.map((faq, idx) => (
                    <div key={idx} className="flex gap-2 items-start">
                      <input
                        type="text"
                        value={faq.question}
                        onChange={(e) => updateFaq(idx, "question", e.target.value)}
                        placeholder="Question (e.g. Working hours?)"
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                      />
                      <input
                        type="text"
                        value={faq.answer}
                        onChange={(e) => updateFaq(idx, "answer", e.target.value)}
                        placeholder="Verified answer"
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => removeFaq(idx)}
                        aria-label="Remove FAQ"
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <label className="block space-y-1 text-xs font-medium text-slate-600">
                  <span>Fallback Rule (optional)</span>
                  <input
                    type="text"
                    value={fallbackRule}
                    onChange={(e) => setFallbackRule(e.target.value)}
                    placeholder={selectedTemplate?.default_fallback || "Offer a callback if unsure"}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleAssemble}
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  Build Prompt
                </button>
              </div>
            )
          ) : (
            <div className="space-y-3">
              <label className="block space-y-1 text-xs font-medium text-slate-600">
                <span>Describe your call in rough bullets or plain words</span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Example: Calling leads who filled our ad form, ask if interested, budget range, and preferred callback time."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800"
                />
              </label>
              <button
                type="button"
                onClick={handleGenerateAI}
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Generate Script
              </button>
            </div>
          )}

          {lastPreview && (
            <div className="rounded-lg bg-white border border-indigo-100 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500">
                <span className="font-semibold text-slate-700">Opening line preview</span>
                <span className="tabular-nums">{lastPreview.wordCount} words</span>
              </div>
              <p className="text-slate-700 leading-relaxed">{lastPreview.openingLine}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
