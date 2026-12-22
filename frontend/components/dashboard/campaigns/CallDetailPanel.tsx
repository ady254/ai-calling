"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, Loader2, Pause, Play, X } from "lucide-react";
import { CampaignCallRecord } from "@/types/campaign-calls";
import { CallFormatter } from "@/services/call-formatters";
import { campaignCallsClient } from "@/services/campaign-calls-service";
import StatusBadge from "./StatusBadge";

interface CallDetailPanelProps {
  campaignName: string;
  call: CampaignCallRecord;
  onClose: () => void;
}

const SPEEDS = [1, 1.5, 2];

export default function CallDetailPanel({ campaignName, call, onClose }: CallDetailPanelProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(call.duration || 0);
  const [speedIdx, setSpeedIdx] = useState(0);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setAudioDuration(call.duration || 0);
    setAudioUrl(null);
    setAudioBlob(null);

    if (!call.has_recording || !call.recording_endpoint) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setAudioLoading(true);

    campaignCallsClient
      .fetchRecordingBlob(call.recording_endpoint)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setAudioUrl(null);
      })
      .finally(() => {
        if (!cancelled) setAudioLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [call.id, call.has_recording, call.recording_endpoint, call.duration]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const cycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setCurrentTime(val);
    if (audioRef.current) audioRef.current.currentTime = val;
  };

  const turns = CallFormatter.parseTranscript(call.transcript);

  const handleCopy = async () => {
    const text = CallFormatter.toTranscriptTxt(campaignName, call);
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Transcript copied");
    } catch {
      toast.error("Could not copy transcript");
    }
  };

  const handleDownloadTranscript = () => {
    const text = CallFormatter.toTranscriptTxt(campaignName, call);
    const slug = (call.contact_name || call.id).toLowerCase().replace(/[^a-z0-9]+/g, "-");
    CallFormatter.triggerDownload(text, `transcript-${slug}.txt`, "text/plain;charset=utf-8");
  };

  const handleDownloadAudio = () => {
    if (!audioBlob) return;
    const slug = (call.contact_name || call.id).toLowerCase().replace(/[^a-z0-9]+/g, "-");
    CallFormatter.triggerDownload(audioBlob, `recording-${slug}.mp3`, "audio/mpeg");
  };

  const effectiveDuration = audioDuration > 0 ? audioDuration : call.duration || 0;

  return (
    <aside className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4 h-fit sticky top-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 truncate">
            {call.contact_name || "Unknown Contact"}
            {call.contact_phone ? ` · ${call.contact_phone}` : ""}
          </h3>
          <div className="flex items-center flex-wrap gap-2 mt-2 text-xs text-slate-500">
            <StatusBadge value={call.status} />
            {call.duration > 0 && <span className="tabular-nums">{CallFormatter.formatDuration(call.duration)}</span>}
            {call.created_at && <span>· {CallFormatter.formatDateTime(call.created_at)}</span>}
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close call details"
          className="p-1 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Audio player */}
      {call.has_recording ? (
        <div className="bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2.5">
          {audioLoading ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              <span>Loading recording…</span>
            </div>
          ) : audioUrl ? (
            <div className="flex items-center gap-2.5">
              <audio
                ref={audioRef}
                src={audioUrl}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => {
                  if (Number.isFinite(e.currentTarget.duration)) {
                    setAudioDuration(e.currentTarget.duration);
                  }
                }}
                onEnded={() => setPlaying(false)}
              />
              <button
                onClick={togglePlay}
                aria-label={playing ? "Pause recording" : "Play recording"}
                className="text-indigo-600 hover:text-indigo-700 shrink-0"
              >
                {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              </button>
              <input
                type="range"
                min={0}
                max={effectiveDuration || 1}
                step={0.5}
                value={Math.min(currentTime, effectiveDuration || 1)}
                onChange={handleSeek}
                className="flex-1 accent-indigo-600 h-1.5 cursor-pointer"
              />
              <span className="text-[11px] text-slate-600 tabular-nums shrink-0">
                {CallFormatter.formatDuration(currentTime)} / {CallFormatter.formatDuration(effectiveDuration)}
              </span>
              <button
                onClick={cycleSpeed}
                className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 px-1.5 py-0.5 rounded bg-white border border-slate-200 shrink-0"
              >
                {SPEEDS[speedIdx]}x
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Recording could not be loaded.</p>
          )}
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2 text-xs text-slate-400">
          No recording available for this call.
        </div>
      )}

      {/* Outcome / Summary / Follow-up */}
      {(call.outcome || call.summary || call.follow_up) && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          {call.outcome && (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-800">Outcome:</span>
              <span className="text-slate-700">{CallFormatter.formatLabel(call.outcome)}</span>
            </div>
          )}
          {call.summary && <p className="text-xs text-slate-600 leading-relaxed">{call.summary}</p>}
          {call.follow_up && (
            <p className="text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Next step:</span> {call.follow_up}
            </p>
          )}
        </div>
      )}

      {/* Conversation */}
      <div className="border-t border-slate-100 pt-3 space-y-2">
        <h4 className="text-xs font-semibold text-slate-800">Conversation</h4>
        {turns.length === 0 ? (
          <p className="text-xs text-slate-400">No transcript available for this call.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs leading-relaxed text-slate-700">
            {turns.map((turn, idx) => (
              <p key={idx}>
                <span className="font-semibold text-slate-900">{turn.speaker}:</span> {turn.text}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy
        </button>
        <button
          onClick={handleDownloadTranscript}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Download transcript
        </button>
        {audioBlob && (
          <button
            onClick={handleDownloadAudio}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download audio
          </button>
        )}
      </div>
    </aside>
  );
}
