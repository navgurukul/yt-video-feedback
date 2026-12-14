import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";

export interface VideoEvaluationOutcome {
  status: "passed" | "needs_work" | "failed";
  score?: number;
  feedback?: string;
  message?: string;
}

interface VideoRecorderProps {
  title: string;
  description: string;
  disabled?: boolean;
  onUploaded: (
    videoUrl: string,
    videoId: string,
    onEvaluationStatus: (status: string) => void,
  ) => Promise<VideoEvaluationOutcome>;
}

const YOUTUBE_UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.upload";
const YOUTUBE_AUTH_RETURN_KEY = "youtube_upload_return_to";

function supportedMimeType() {
  const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function VideoRecorder({ title, description, disabled = false, onUploaded }: VideoRecorderProps) {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const previewUrlRef = useRef("");
  const [status, setStatus] = useState<"idle" | "recording" | "preview" | "uploading" | "waiting" | "uploaded" | "passed" | "needs_work" | "failed">("idle");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingUrl, setRecordingUrl] = useState("");
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [uploadedVideo, setUploadedVideo] = useState<{ videoUrl: string; videoId: string } | null>(null);
  const [error, setError] = useState("");
  const [errorLink, setErrorLink] = useState("");
  const [evaluationStatus, setEvaluationStatus] = useState("");
  const [evaluationFeedback, setEvaluationFeedback] = useState("");

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const startRecording = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Video recording is not supported by this browser. Use a current Chrome, Edge, Firefox, or Safari browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = supportedMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
        if (!blob.size) {
          setError("The recording is empty. Please record the video again.");
          setStatus("idle");
          stopTracks();
          return;
        }
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;
        setRecordingBlob(blob);
        setRecordingUrl(url);
        setStatus("preview");
        stopTracks();
      };
      recorder.start(1000);
      setRecordingSeconds(0);
      setStatus("recording");
      const startedAt = Date.now();
      const timer = window.setInterval(() => setRecordingSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
      recorder.addEventListener("stop", () => window.clearInterval(timer), { once: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Camera or microphone permission was not granted.");
      stopTracks();
      setStatus("idle");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
  };

  const retake = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = "";
    setRecordingUrl("");
    setRecordingBlob(null);
    setUploadedVideo(null);
    setRecordingSeconds(0);
    setError("");
    setEvaluationFeedback("");
    setEvaluationStatus("");
    setStatus("idle");
  };

  const evaluateUploadedVideo = async (videoUrl: string, videoId: string) => {
    setStatus("uploaded");
    setEvaluationStatus("Starting Gemini evaluation...");
    setEvaluationFeedback("");
    try {
      const outcome = await onUploaded(videoUrl, videoId, setEvaluationStatus);
      if (outcome.status === "failed") {
        setEvaluationStatus(outcome.message || "The video evaluation failed. Please try again.");
        setStatus("failed");
        return;
      }
      setEvaluationFeedback(outcome.feedback || "");
      setEvaluationStatus(`${outcome.status === "passed" ? "Passed" : "Needs work"}${outcome.score === undefined ? "" : ` · ${outcome.score}/100`}`);
      setStatus(outcome.status);
    } catch (cause) {
      setEvaluationStatus(cause instanceof Error ? cause.message : "The video evaluation failed. Please try again.");
      setStatus("failed");
    }
  };

  const retryEvaluation = async () => {
    if (!uploadedVideo) return;
    await evaluateUploadedVideo(uploadedVideo.videoUrl, uploadedVideo.videoId);
  };

  const authorizeYouTube = async () => {
    try {
      sessionStorage.setItem(YOUTUBE_AUTH_RETURN_KEY, "/roadmap");
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin, scopes: YOUTUBE_UPLOAD_SCOPE },
      });
    } catch (cause) {
      sessionStorage.removeItem(YOUTUBE_AUTH_RETURN_KEY);
      throw cause;
    }
  };

  const uploadAndEvaluate = async () => {
    if (!recordingBlob || recordingBlob.size === 0) {
      setError("The recording is empty. Please record the video again.");
      return;
    }
    setStatus("uploading");
    setError("");
    setErrorLink("");
    setEvaluationStatus("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const providerToken = session?.provider_token;
      if (!providerToken) {
        await authorizeYouTube();
        return;
      }
      const recordingBytes = await recordingBlob.arrayBuffer();
      const contentType = (recordingBlob.type || "video/webm").split(";")[0];
      const response = await apiFetch("/api/roadmaps/youtube-upload", {
        method: "POST",
        headers: {
          "Content-Type": contentType,
          "X-Google-Provider-Token": providerToken,
          "X-Video-Title": encodeURIComponent(title.slice(0, 100)),
          "X-Video-Description": encodeURIComponent(description.slice(0, 5000)),
        },
        body: recordingBytes,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        if (payload?.details?.code === "YOUTUBE_AUTH_REQUIRED") {
          await authorizeYouTube();
          return;
        }
        if (payload?.details?.code === "YOUTUBE_API_DISABLED") {
          setError(payload?.error || "YouTube Data API v3 is disabled for the app's Google Cloud project");
          setErrorLink(payload?.details?.enableUrl || "");
          setStatus("preview");
          return;
        }
        if (payload?.details?.code === "YOUTUBE_UPLOAD_LIMIT_REACHED") {
          setError(payload?.error || "This YouTube channel has reached its upload limit. Use an existing public YouTube URL or try again later.");
          setStatus("preview");
          return;
        }
        throw new Error(payload?.error || "The video could not be uploaded");
      }
      const video = { videoUrl: payload.videoUrl as string, videoId: payload.videoId as string };
      setUploadedVideo(video);
      setStatus("waiting");
      await new Promise((resolve) => window.setTimeout(resolve, 30_000));
      await evaluateUploadedVideo(video.videoUrl, video.videoId);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The video evaluation failed. Please try again.";
      setError(message);
      setStatus("preview");
    }
  };

  return (
    <div className="space-y-3 rounded border-2 border-foreground p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-black">Record your practice video</h4>
          <p className="text-xs text-muted-foreground">Preview it first. If you approve it, it is uploaded publicly and evaluated immediately.</p>
        </div>
        {status === "recording" && <span className="font-black text-red-700">Recording {recordingSeconds}s</span>}
      </div>
      {status === "idle" && <Button type="button" size="sm" disabled={disabled} onClick={startRecording}>Start camera recording</Button>}
      {status === "recording" && <Button type="button" size="sm" variant="outline" onClick={stopRecording}>Stop recording</Button>}
      {status === "preview" && <div className="space-y-3">
        <video
          className="w-full max-h-80 bg-black"
          src={recordingUrl}
          controls
          playsInline
          preload="metadata"
          onError={() => setError("This browser cannot preview the recorded format. Please record again or use a current Chrome or Edge browser.")}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={disabled} onClick={uploadAndEvaluate}>Use this video and evaluate</Button>
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={retake}>Record again</Button>
        </div>
      </div>}
      {status === "uploading" && <p className="font-bold">Uploading your public YouTube video…</p>}
      {status === "waiting" && <p className="font-bold">Video uploaded. Waiting 30 seconds for YouTube processing before evaluation…</p>}
      {status === "uploaded" && <p className="font-bold text-green-700">Video uploaded. AI evaluation is running…</p>}
      {status === "passed" && <p className="font-bold text-green-700" role="status">Video evaluation passed{evaluationStatus ? ` · ${evaluationStatus}` : ""}</p>}
      {status === "needs_work" && <p className="font-bold text-amber-700" role="status">Video evaluation needs work{evaluationStatus ? ` · ${evaluationStatus}` : ""}</p>}
      {status === "failed" && <p className="text-sm font-bold text-red-700" role="alert">Video evaluation failed: {evaluationStatus}</p>}
      {status === "needs_work" && evaluationFeedback && <div className="border-l-4 border-amber-600 bg-muted p-3 text-sm whitespace-pre-wrap" role="status">{evaluationFeedback}</div>}
      {status === "uploaded" && evaluationStatus && <p className="text-sm text-muted-foreground" aria-live="polite">{evaluationStatus}</p>}
      {(status === "failed" || status === "needs_work") && uploadedVideo && <div className="space-y-2">
        <iframe
          className="aspect-video w-full border-2 border-foreground"
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(uploadedVideo.videoId)}`}
          title="Uploaded Goal Achiever practice video"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
        {status === "failed" && <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={disabled} onClick={() => void retryEvaluation()}>Evaluate uploaded video again</Button>
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={retake}>Record a new video</Button>
        </div>}
        {status === "needs_work" && <Button type="button" size="sm" disabled={disabled} onClick={retake}>Record another attempt</Button>}
      </div>}
      {error && <p className="text-sm font-bold text-red-700" role="alert">
        {error}
        {errorLink && <> <a className="underline" href={errorLink} target="_blank" rel="noreferrer">Enable the required Google API</a></>}
      </p>}
    </div>
  );
}
