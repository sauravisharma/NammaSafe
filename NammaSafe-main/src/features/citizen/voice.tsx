import { useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, json, useMockApi } from "@/services/api";
import { Waveform } from "./waveform";
import { incidentCategories } from "@/lib/safety-constants";
import type { Priority } from "@/types";
import { ReportForm } from "./reports";
import { ErrorNotice, Field, Screen } from "./shared";

export function Voice() {
  const recorder = useRef<MediaRecorder>(null);
  const stream = useRef<MediaStream>(null);
  const live = useRef(false);
  const [mode, setMode] = useState<"idle" | "requesting" | "recording" | "paused">("idle");
  const [clip, setClip] = useState<Blob | null>(null);
  const [url, setUrl] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState("en");
  const [transcript, setTranscript] = useState("");
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<string, unknown> | null>(null);
  const audioWork = useRef<AbortController>(null);
  const [jobId, setJobId] = useState("");
  const [applySuggestions, setApplySuggestions] = useState(false);
  const [keepRecording, setKeepRecording] = useState(false);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      audioWork.current?.abort();
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!clip) return;
    const objectUrl = URL.createObjectURL(clip);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [clip]);

  useEffect(() => {
    if (mode !== "recording") return;
    const start = Date.now();
    let elapsed = 0;
    const timer = window.setInterval(() => {
      const current = Math.floor((Date.now() - start) / 1000);
      const delta = current - elapsed;
      if (delta > 0) setSeconds((before) => before + delta);
      elapsed = current;
    }, 250);
    return () => window.clearInterval(timer);
  }, [mode]);

  useEffect(() => {
    if (seconds >= 180 && recorder.current?.state === "recording") recorder.current.stop();
  }, [seconds]);

  async function start() {
    setError("");
    if (!(navigator.mediaDevices && typeof MediaRecorder !== "undefined")) {
      setError("Recording is unavailable here. Enter a transcript below.");
      return;
    }
    setMode("requesting");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const audio = new MediaRecorder(media);
      recorder.current = audio;
      const chunks: Blob[] = [];
      audio.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      audio.onstop = () => {
        media.getTracks().forEach((track) => track.stop());
        if (!live.current) return;
        const recording = new Blob(chunks, { type: audio.mimeType });
        if (recording.size) setClip(recording);
        else setError("The recording was empty. Try again or type what happened.");
        setMode("idle");
      };
      audio.onerror = () => {
        media.getTracks().forEach((track) => track.stop());
        if (live.current) {
          setError("Recording was interrupted. You can enter your account as text.");
          setMode("idle");
        }
      };
      setSeconds(0);
      audio.start(250);
      setMode("recording");
    } catch {
      stream.current?.getTracks().forEach((track) => track.stop());
      setMode("idle");
      setError("Microphone access was denied or unavailable. You can still type what happened.");
    }
  }

  async function processAudio() {
    if (!clip || !consent || busy) return;
    setBusy(true);
    setError("");
    setSuggestions(null);
    const controller = new AbortController();
    audioWork.current = controller;
    try {
      const file = new FormData();
      const extension = clip.type.includes("mp4")
        ? ".m4a"
        : clip.type.includes("ogg")
          ? ".ogg"
          : ".webm";
      file.append("audio", clip, "recording" + extension);
      file.append("language", language);
      file.append("consent", "true");
      const result = await apiRequest<{ id: string }>("/voice/transcribe", {
        method: "POST",
        body: file,
        signal: controller.signal,
      });
      setJobId(result.id);
      const done = await waitForJob(result.id, controller.signal);
      if (typeof done["transcript"] !== "string" || !done["transcript"].trim())
        throw new Error("No speech was detected. You can type a transcript.");
      setTranscript(done["transcript"]);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "Transcription failed.");
    } finally {
      if (live.current) {
        setBusy(false);
        setJobId("");
      }
    }
  }

  async function analyze() {
    setBusy(true);
    setError("");
    setSuggestions(null);
    const controller = new AbortController();
    audioWork.current = controller;
    try {
      const { id } = await apiRequest<{ id: string }>("/ai/analyze-report", {
        method: "POST",
        body: JSON.stringify({ transcript, language, consent }),
        signal: controller.signal,
      });
      setJobId(id);
      setSuggestions(await waitForJob(id, controller.signal));
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "Analysis failed.");
    } finally {
      if (live.current) {
        setBusy(false);
        setJobId("");
      }
    }
  }

  const category =
    applySuggestions &&
    incidentCategories.find((value) => value === suggestions?.["suggested_category"]);
  const location =
    applySuggestions && typeof suggestions?.["suggested_location"] === "string"
      ? suggestions["suggested_location"]
      : "";
  const urgency =
    applySuggestions &&
    (["Low", "Medium", "High", "Critical"].find(
      (value) => value === suggestions?.["suggested_urgency"],
    ) as Priority | undefined);
  const recording =
    clip && keepRecording
      ? [
          new File(
            [clip],
            "voice-report" +
              (clip.type.includes("mp4") ? ".m4a" : clip.type.includes("ogg") ? ".ogg" : ".webm"),
            { type: clip.type },
          ),
        ]
      : [];

  return (
    <Screen
      active="report"
      title="Voice report"
      subtitle="Record your account or type it yourself. You review the final report before submitting."
    >
      {!review ? (
        <section className="ns-panel ns-form max-w-2xl">
          <Field label="Recording language">
            <select
              className="ns-select"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="en">English</option>
              <option value="kn">ಕನ್ನಡ</option>
              <option value="hi">हिन्दी</option>
            </select>
          </Field>
          <div className="ns-record-deck">
            {mode === "idle" && !clip ? (
              <Button
                className="ns-mic-button"
                onClick={() => void start()}
                aria-label="Start recording"
              >
                <Mic />
              </Button>
            ) : (
              <AudioLines className="shrink-0 text-primary" />
            )}
            {mode !== "recording" && (
              <span className="text-xs text-muted-foreground">
                {clip ? "Ready to play" : mode === "paused" ? "Paused" : "Microphone"}
              </span>
            )}
            {mode === "recording" && <Waveform stream={stream.current} />}
            <span role="timer" className="font-mono text-xl">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {mode === "requesting" && <p role="status">Waiting for microphone permission…</p>}
            {mode === "recording" && (
              <Button
                onClick={() => {
                  recorder.current?.pause();
                  setMode("paused");
                }}
              >
                <Pause /> Pause
              </Button>
            )}
            {mode === "paused" && (
              <Button
                onClick={() => {
                  recorder.current?.resume();
                  setMode("recording");
                }}
              >
                <Play /> Resume
              </Button>
            )}
            {(mode === "recording" || mode === "paused") && (
              <Button variant="outline" onClick={() => recorder.current?.stop()}>
                <Square /> Stop
              </Button>
            )}
            {clip && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setClip(null);
                  setUrl("");
                  setSeconds(0);
                }}
              >
                Delete recording
              </Button>
            )}
          </div>
          {clip && url && (
            <audio className="w-full" src={url} controls aria-label="Recorded audio" />
          )}
          {useMockApi || import.meta.env["VITE_ENABLE_LOCAL_AI"] !== "true" ? (
            <p className="text-sm text-muted-foreground">
              Transcription and AI analysis are currently unavailable. You can record for playback,
              type what happened, and choose the incident category yourself.
            </p>
          ) : (
            <>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                />{" "}
                I consent to processing my recording or transcript with the configured AI service.
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={!clip || !consent || busy}
                  onClick={() => void processAudio()}
                >
                  Transcribe recording
                </Button>
                <Button
                  variant="outline"
                  disabled={!transcript.trim() || !consent || busy}
                  onClick={() => void analyze()}
                >
                  Analyze transcript
                </Button>
              </div>
            </>
          )}
          {busy && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="status" className="text-sm">
                Processing with the configured model…
              </p>
              {jobId && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await apiRequest("/ai/jobs/" + jobId + "/cancel", json("POST"));
                      audioWork.current?.abort();
                      setError("");
                    } catch (cause) {
                      setError(
                        cause instanceof Error
                          ? cause.message
                          : "The AI job could not be cancelled.",
                      );
                    }
                  }}
                >
                  Cancel processing
                </Button>
              )}
            </div>
          )}
          <Field label="Editable transcript">
            <Textarea
              rows={6}
              maxLength={5000}
              value={transcript}
              onChange={(event) => {
                setTranscript(event.target.value);
                setSuggestions(null);
              }}
            />
          </Field>
          {suggestions && (
            <section className="grid gap-2 rounded-xl bg-secondary p-4">
              <h2 className="font-semibold">AI suggestions · verify each detail</h2>
              {Object.entries(suggestions)
                .filter(([key, value]) => key !== "transcript" && value !== null)
                .map(([key, value]) => (
                  <p className="text-sm" key={key}>
                    <strong>{key.replaceAll("_", " ")}:</strong>{" "}
                    {Array.isArray(value) ? value.join(", ") : String(value)}
                  </p>
                ))}
            </section>
          )}
          {suggestions && (
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={applySuggestions}
                onChange={(event) => setApplySuggestions(event.target.checked)}
              />{" "}
              Use suggested category, location and urgency in the editable form.
            </label>
          )}
          {clip && (
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={keepRecording}
                onChange={(event) => setKeepRecording(event.target.checked)}
              />{" "}
              Attach my original recording to the report.
            </label>
          )}
          <ErrorNotice message={error} />
          <Button
            className="w-fit"
            disabled={!transcript.trim() || mode !== "idle" || busy}
            onClick={() => setReview(true)}
          >
            Continue to report
          </Button>
        </section>
      ) : (
        <>
          <Button className="mb-4" variant="outline" onClick={() => setReview(false)}>
            Back to transcript
          </Button>
          <ReportForm
            kind="safety"
            initial={{
              description: transcript,
              category: category || "",
              location,
              priority: urgency || "Medium",
              files: recording,
            }}
          />
        </>
      )}
    </Screen>
  );
}

async function waitForJob(id: string, signal: AbortSignal) {
  for (let retry = 0; retry < 180; retry++) {
    signal.throwIfAborted();
    const job = await apiRequest<{
      status: string;
      result?: Record<string, unknown>;
      error?: string;
    }>("/ai/jobs/" + encodeURIComponent(id), { signal });
    if (job.status === "completed" && job.result) return job.result;
    if (job.status === "failed" || job.status === "cancelled")
      throw new Error(job.error ?? "Processing stopped.");
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
  }
  throw new Error("The AI job is taking longer than expected. You can continue manually.");
}
