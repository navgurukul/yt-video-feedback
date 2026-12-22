import { useState, useEffect, useContext, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Youtube, Zap, FileJson, Sheet, Film, Code, Layout } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { AnimatedHeading } from "@/components/AnimatedHeading";
import { MotionWrapper } from "@/components/MotionWrapper";
import { AnimatedIntroText } from "@/components/AnimatedIntroText";
import { CelebrationEffect } from "@/components/CelebrationEffect";
import { ErrorPanel } from "@/components/ErrorPanel";
import { RubricGuidanceButton, RubricGuidanceModal } from "@/components/rubric-guidance";
import { motion } from "framer-motion";
import { useInstitutionConfig, useRubric } from "@/hooks/useInstitutionConfig";
import { projectOnlyPhaseNames } from "@/data/phasevideodata";
import { abilityToExplainRubric, Phase1Rubric, Phase2Rubric, Phase3Rubric, Phase4Rubric, Phase5Rubric, Phase6Rubric, Phase7Rubric, Phase8Rubric, Phase9Rubric, Phase10Rubric } from "@/data/RubricData";
import {AccuracyPrompt,AccuracyConfig, AbilityToExplainPrompt,AbilityToExplainConfig, ProjectPrompt, projectconfig, CustomPrompt, CustomConfig} from '@/data/prompt'
import { ApiKeyContext } from "@/App";
import { formatErrorInfo, ErrorInfo, isGeminiRetryLaterError } from "@/lib/errorMessages";
import { apiFetch } from "@/lib/api";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.7-flash",
  "gemini-3.8-flash",
] as const;

const API_BASE_URL = import.meta.env.VITE_EVAL_API_URL || import.meta.env.VITE_API_URL || 'http://localhost:3001';
const DUPLICATE_VIDEO_ERROR: ErrorInfo = {
  code: 'DUPLICATE_VIDEO',
  title: 'Video already evaluated',
  message: 'This YouTube video has already been submitted for this phase and cannot be evaluated again.',
  severity: 'error',
  suggestions: ['Choose a different video or select another phase.'],
  retryable: false,
  nextSteps: 'Use another YouTube video or select a different phase.',
};

// Mandatory submission checks (server/lib/video-visibility.js, server/lib/language-check.js):
// for programs in scope, a video that is not Public on YouTube, or whose main spoken
// explanation is not in English, is not evaluated; the server returns a REJECTED result.
type SubmissionRejection = {
  submission_status: 'REJECTED';
  evaluation_performed: false;
  rejection_type?: string;
  reason?: string;
  validation_error?: string;
  resubmission_message?: string;
};
const isSubmissionRejection = (result: unknown): result is SubmissionRejection => {
  if (!result || typeof result !== 'object') return false;
  const r = result as Record<string, unknown>;
  return r.submission_status === 'REJECTED' && r.evaluation_performed === false;
};
const REJECTION_HELP: Record<string, Pick<ErrorInfo, 'suggestions' | 'nextSteps'>> = {
  VIDEO_NOT_PUBLIC: {
    suggestions: [
      'On YouTube, open the video, choose Edit, and set Visibility to Public (not Unlisted or Private).',
      'Submit the same link again once the video is Public.',
    ],
    nextSteps: 'Set the video to Public on YouTube, then submit it again.',
  },
  NON_ENGLISH_VIDEO: {
    suggestions: [
      'Record your explanation again, speaking in English. Simple English is fine.',
      'Technical terms or names in another language are fine; the explanation itself should be in English.',
    ],
    nextSteps: 'Upload the new video to YouTube as Public and submit its link.',
  },
};
const rejectionErrorInfo = (r: SubmissionRejection): ErrorInfo => {
  const code = r.rejection_type || 'VIDEO_REJECTED';
  return {
    code,
    title: r.reason || 'The video was not evaluated.',
    message: [r.validation_error, r.resubmission_message].filter(Boolean).join(' '),
    severity: 'warning',
    suggestions: REJECTION_HELP[code]?.suggestions ?? [],
    retryable: false,
    nextSteps: REJECTION_HELP[code]?.nextSteps ?? 'Fix the video and submit it again.',
  };
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_MODEL_PASSES = 3;
const PASS_BACKOFF_MS = [2000, 4000];

const isProjectOnlyPhase = (phase: string) =>
  projectOnlyPhaseNames.includes(phase as (typeof projectOnlyPhaseNames)[number]);

const evaluateWithModelFallback = async (
  payload: Record<string, unknown>,
  onStatus: (status: string) => void,
) => {
  const failedModels: string[] = [];
  let lastResponse: Response | null = null;
  let lastData: any = null;

  for (let passIndex = 0; passIndex < MAX_MODEL_PASSES; passIndex += 1) {
    const passNumber = passIndex + 1;
    const passFailedModels: string[] = [];

    for (const [modelIndex, model] of GEMINI_MODELS.entries()) {
      onStatus(`Pass ${passNumber}/${MAX_MODEL_PASSES}: trying ${model}...`);
      let response: Response;
      let data: any;

      try {
        response = await apiFetch(`${API_BASE_URL}/evaluate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, model }),
        });
        data = await response.json();
        lastResponse = response;
        lastData = data;
        const evaluationType = payload.evaluationType || payload.evaluationKind || "unknown";
        if (response.ok) {
          console.info("[VideoAnalyzer] Gemini evaluation succeeded", {
            evaluationType,
            model,
            keySource: data?.gemini_key_source || "unknown",
          });
        } else {
          console.error("[VideoAnalyzer] Gemini evaluation failed", {
            evaluationType,
            model,
            status: response.status,
            code: data?.error?.error_code || data?.error?.type || "unknown",
            keySource: data?.error?.key_source || "unknown",
          });
        }
      } catch (requestError) {
        lastResponse = new Response(null, { status: 503, statusText: 'Service Unavailable' });
        lastData = {
          error: {
            type: 'network_error',
            message: requestError instanceof Error ? requestError.message : 'Evaluation request failed',
            details: String(requestError),
          },
        };

        failedModels.push(model);
        passFailedModels.push(model);
        const nextModel = GEMINI_MODELS[modelIndex + 1];
        if (nextModel) {
          onStatus(`${model} failed. Trying ${nextModel}...`);
        }
        continue;
      }

      const errorType = data?.error?.type;
      const errorCode = data?.error?.error_code;
      const errorDetails = `${data?.error?.message || ""} ${data?.error?.details || ""}`;
      const isQuotaError =
        response.status === 429 ||
        errorType === "quota_exceeded" ||
        errorCode === "QUOTA_EXCEEDED" ||
        /RESOURCE_EXHAUSTED|quota exceeded|daily quota|rate limit/i.test(errorDetails);
      const isModelAvailabilityError =
        isGeminiRetryLaterError(data?.error, errorDetails) ||
        /model.*(not found|unavailable|unsupported|retired|deprecated)|(?:not found|unavailable|unsupported).*model/i.test(errorDetails);
      const isTransientError =
        errorType === "network_error" ||
        errorCode === "NETWORK_ERROR" ||
        response.status === 408 ||
        response.status >= 500 ||
        /service unavailable|high demand|overloaded|temporarily unavailable|capacity|quota exceeded/i.test(errorDetails);
      const isFallbackEligible = !isQuotaError && (isModelAvailabilityError || isTransientError);

      if (response.ok || !isFallbackEligible) {
        if (response.ok) onStatus(`Using ${model} on pass ${passNumber}`);
        return { response, data, actualModelUsed: response.ok ? model : null };
      }

      failedModels.push(model);
      passFailedModels.push(model);
      const nextModel = GEMINI_MODELS[modelIndex + 1];
      if (nextModel) {
        onStatus(`${model} failed. Trying ${nextModel}...`);
      }
    }

    if (passIndex < MAX_MODEL_PASSES - 1) {
      const backoffMs = PASS_BACKOFF_MS[passIndex];
      onStatus(`Pass ${passNumber} failed (${passFailedModels.join(', ')}). Retrying all models in ${backoffMs / 1000}s...`);
      await delay(backoffMs);
    }
  }

  onStatus(`${failedModels.join(', ')} failed across ${MAX_MODEL_PASSES} passes. Try again shortly so Gemini can complete the evaluation.`);
  return { response: lastResponse, data: lastData, actualModelUsed: null };
};

const VideoAnalyzer = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationMessage, setCelebrationMessage] = useState("Mission Started 🚀");
  const { apiKey } = useContext(ApiKeyContext);
  
  const [videoUrl, setVideoUrl] = useState("");
  // const [videoUrl, setVideoUrl] = useState("https://youtu.be/XLvrN6ZcGQ4?si=cfy2QnblXCd4UEsa&t=1"); // Test URL for local testing
  const [videoType, setVideoType] = useState<"concept" | "project" | "other">("concept");
  const [selectedPhase, setSelectedPhase] = useState<string>("");
  const [selectedVideoTitle, setSelectedVideoTitle] = useState<string>("");
  const [videoDetailsText, setVideoDetailsText] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [customContext, setCustomContext] = useState("");
  const [error, setError] = useState("");
  const [errorInfo, setErrorInfo] = useState<ErrorInfo | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState("");
  const [isRubricGuideOpen, setIsRubricGuideOpen] = useState(false);
  const evaluationAttemptIdRef = useRef<string | null>(null);
  
  // Syllabus for the signed-in user's institution (falls back to the built-in data if unavailable)
  const { config: syllabus, source: configSource, isLoading: configLoading } = useInstitutionConfig();
  const useServerPrompts = configSource === "db";
  const [selectedProgramId, setSelectedProgramId] = useState<string>("");
  const programs = syllabus?.programs ?? [];
  const activeProgram = programs.find((p) => p.id === selectedProgramId) ?? programs[0];
  const phasesForProgram = activeProgram?.phases ?? [];
  const phaseNames = phasesForProgram.map((p) => p.name);
  const selectedPhaseIsProjectOnly = isProjectOnlyPhase(selectedPhase);
  const currentPhase = phasesForProgram.find((p) => p.name === selectedPhase);
  const availableVideoTitles = currentPhase
    ? currentPhase.videos.filter((v) => v.videoType === "concept").map((v) => v.title)
    : [];
  const selectedConceptVideo = currentPhase?.videos.find((v) => v.videoType === "concept" && v.title === selectedVideoTitle);
  const selectedProjectVideo = currentPhase?.videos.find((v) => v.videoType === "project");

  // Rubric guide ("What makes a good video?") uses the institution's own rubric when available
  const guideRubricId = videoType === "project"
    ? selectedProjectVideo?.rubricId
    : (selectedConceptVideo ?? currentPhase?.videos.find((v) => v.videoType === "concept"))?.abilityRubricId;
  const { data: guideRubric } = useRubric(useServerPrompts ? guideRubricId : null);
  const guideOverride = useServerPrompts && guideRubric && videoType !== "other"
    ? {
        kind: (videoType === "project" ? "project" : "concept") as "project" | "concept",
        title: videoType === "project" ? `${selectedPhase}: Project Rubric` : "Concept Explanation: Rubric Guide",
        description: videoType === "project"
          ? "Study the levels for each parameter to understand what is expected before you record or submit your project video."
          : "Study the rubric levels to understand what is expected before you record or submit your concept explanation video.",
        rubric: guideRubric.criteria as any[], // eslint-disable-line @typescript-eslint/no-explicit-any
        levels: guideRubric.levels,
        selectedPhaseLabel: selectedPhase || undefined,
      }
    : null;

  // Video details mapping
  const getVideoDetails = () => {
    let details = "";
    
    if (videoType === "concept") {
      details += `Video Title: ${selectedVideoTitle}\n\n`;
      const videoData = selectedConceptVideo
        ? { whatToCover: selectedConceptVideo.whatToCover ?? "", questionsToAnswer: selectedConceptVideo.questionsToAnswer ?? [] }
        : null;
      if (videoData) {
        details += `What to cover:\n${videoData.whatToCover}\n\n`;
        details += `Ensure these are answered:\n`;
        videoData.questionsToAnswer.forEach((question, idx) => {
          details += `${idx + 1}. ${question}\n`;
        });
      }
    } else if (videoType === "project") {
      // For project videos, get details from phasevideodata
      const projectVideo = selectedProjectVideo
        ? {
            title: selectedProjectVideo.title,
            description: selectedProjectVideo.description ?? "",
            whatToCover: selectedProjectVideo.whatToCover ?? "",
            keyTopics: selectedProjectVideo.keyTopics ?? [],
          }
        : null;
      if (projectVideo) {
        details += `Project Video Title: ${projectVideo.title}\n\n`;
        details += `Description: ${projectVideo.description}\n\n`;
        details += `What to cover:\n${projectVideo.whatToCover}\n\n`;
        details += `Key Topics to explain:\n`;
        projectVideo.keyTopics.forEach((topic, idx) => {
          details += `${idx + 1}. ${topic}\n`;
        });
      }
    } else if (videoType === "other") {
      // For other type, use the custom prompt and context as video details
      details = `Custom Evaluation Criteria:\n${customPrompt}`;
      if (customContext && customContext.trim()) {
        details += `\n\nAdditional Context:\n${customContext}`;
      }
    }
    return details;
  };



  // Reset video title and clear error when switching phase or video type
  useEffect(() => {
    setSelectedVideoTitle("");
    setError("");
    setErrorInfo(null);
  }, [selectedPhase, videoType]);

  useEffect(() => {
    if (selectedPhaseIsProjectOnly && videoType !== "project") {
      setVideoType("project");
    }
  }, [selectedPhaseIsProjectOnly, videoType]);

  // Update video details when selections change
  useEffect(() => {
    if (videoType === "concept" && selectedPhase && selectedVideoTitle) {
      setVideoDetailsText(getVideoDetails());
    } else if (videoType === "project" && selectedPhase) {
      setVideoDetailsText(getVideoDetails());
    } else if (videoType === "other" && customPrompt) {
      setVideoDetailsText(getVideoDetails());
    }
  }, [videoType, selectedPhase, selectedVideoTitle, customPrompt, customContext, syllabus]);

  useEffect(() => {
    setIsRubricGuideOpen(false);
  }, [videoType, selectedPhase]);

  // Helper function to create validation error objects
  const createValidationError = (
    title: string,
    message: string,
    suggestions: string[],
    context: string
  ): ErrorInfo => {
    return {
      code: `VALIDATION_${context}`,
      title,
      message,
      severity: "warning",
      suggestions,
      retryable: false,
      nextSteps: "Fill in the required field(s) and try again",
    };
  };

  const saveFailedRequest = async (
    failedPayload: Record<string, unknown>,
    errorType: string,
    errorMessage: string,
  ) => {
    try {
      const { supabase } = await import('@/integrations/supabase/client');

      let activeUser: any = null;
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!sessionError && sessionData?.session?.user) {
        activeUser = sessionData.session.user;
      }

      if (!activeUser) {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (!userError) activeUser = userData?.user ?? null;
      }

      if (!activeUser || !activeUser.email) {
        console.warn('Failed request not saved because no active authenticated user was found.');
        return false;
      }

      // With the institution syllabus, a retry is replayed through the server-side prompt path:
      // store the video id + evaluation kind instead of the client-built prompt.
      const retryPayload: Record<string, unknown> = {
        ...(useServerPrompts
          ? {
            ...failedPayload,
            promptbegining: null,
            rubric: null,
            structuredreturnedconfig: null,
            videoAssignmentId:
              videoType === "concept" ? selectedConceptVideo?.id ?? null
              : videoType === "project" ? selectedProjectVideo?.id ?? null
              : null,
            evaluationKind:
              videoType === "concept"
                ? (failedPayload.promptbegining === AbilityToExplainPrompt ? "ability_to_explain" : "accuracy")
                : videoType === "project" ? "project" : "custom",
          }
          : failedPayload),
        evaluationAttemptId: failedPayload.evaluationAttemptId ?? evaluationAttemptIdRef.current,
      };
      failedPayload = retryPayload;

      const requestBody = {
        userId: activeUser.id,
        userEmail: activeUser.email,
        ...failedPayload,
        errorType,
        errorMessage,
        request_payload: {
          ...failedPayload,
          userId: activeUser.id,
          userEmail: activeUser.email,
        }
      };

      const response = await apiFetch(`${API_BASE_URL}/failed-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error('Failed request save API rejected the payload:', result);
        return false;
      }

      console.log('Failed request saved for retry:', result);
      return true;
    } catch (saveError) {
      console.warn('Failed to save evaluation request for retry:', saveError);
      return false;
    }
  };

  const handleAnalyze = () => {
    setError("");
    setErrorInfo(null);
    setAnalysisStatus("Preparing Gemini evaluation...");
    setIsAnalyzing(true);
    
    // Validate video URL
    if (!videoUrl || !videoUrl.includes("youtube.com") && !videoUrl.includes("youtu.be")) {
          const validationError = createValidationError(
        "Invalid YouTube URL",
        "The video URL must be a valid YouTube link. Please check the URL and make sure it points to a YouTube video.",
        [
          "Ensure the URL contains 'youtube.com' or 'youtu.be'",
          "Copy the full URL from the YouTube video page",
          "Check for typos in the URL",
          "Try using a different format (full URL vs shortened URL)"
        ],
        "URL"
      );
      setErrorInfo(validationError);
      setError(validationError.message);
      setIsAnalyzing(false);
      return;
    }

    // Validate that a phase is selected (not required for other type)
    if (videoType !== "other" && (!selectedPhase || selectedPhase === "")) {
      const validationError = createValidationError(
        "Phase Not Selected",
        "You must select a Phase to proceed with the evaluation. Each phase has different evaluation criteria and requirements.",
        [
          "Select a phase from the dropdown menu",
          "Each phase has its own videos and evaluation criteria",
          "Switch between phases if your project covers different curriculum stages"
        ],
        "PHASE"
      );
      setErrorInfo(validationError);
      setError(validationError.message);
      setIsAnalyzing(false);
      return;
    }

    // Validate that a video title is selected when in concept explanation mode
    if (videoType === "concept" && (!selectedVideoTitle || selectedVideoTitle === "")) {
      const validationError = createValidationError(
        "Video Title Not Selected",
        "For concept explanation evaluation, you must select which specific topic or page your video covers. This helps us evaluate the accuracy and clarity of your explanation.",
        [
          "Select a topic from the 'Video Title' dropdown menu",
          "Choose the specific concept your video explains",
          "Make sure your video matches the selected concept",
            "Ensure you selected a Phase first"
        ],
        "VIDEO_TITLE"
      );
      setErrorInfo(validationError);
      setError(validationError.message);
      setIsAnalyzing(false);
      return;
    }

    // With the institution's syllabus, the selected video must exist in it
    if (useServerPrompts && ((videoType === "concept" && !selectedConceptVideo?.id) || (videoType === "project" && !selectedProjectVideo?.id))) {
      const validationError = createValidationError(
        videoType === "project" ? "No Project Video For This Phase" : "Video Not Found",
        videoType === "project"
          ? "This phase doesn't have a project video set up yet. Please contact your admin."
          : "The selected video isn't available any more. Please pick it again.",
        ["Select the phase again", "Ask your admin to check the syllabus setup"],
        "VIDEO_ASSIGNMENT"
      );
      setErrorInfo(validationError);
      setError(validationError.message);
      setIsAnalyzing(false);
      return;
    }

    // Validate that a custom prompt is provided when in other mode
    if (videoType === "other" && (!customPrompt || customPrompt.trim() === "")) {
      const validationError = createValidationError(
        "Custom Evaluation Prompt Missing",
        "For custom evaluation type, you must provide evaluation criteria or a prompt that describes what you want the AI to evaluate in your video.",
        [
          "Enter specific evaluation criteria (e.g., 'Evaluate code quality and best practices')",
          "Be clear about what aspects of the video to evaluate",
          "Include any specific standards or rubrics to apply",
          "Add context or additional instructions if needed"
        ],
        "CUSTOM_PROMPT"
      );
      setErrorInfo(validationError);
      setError(validationError.message);
      setIsAnalyzing(false);
      return;
    }

    evaluationAttemptIdRef.current = crypto.randomUUID();

    // Start evaluation (call backend evaluate endpoint)
    setCelebrationMessage("Mission Started 🚀");
    setShowCelebration(true);

    // Show persistent toast that will stay until dismissed
    const { dismiss } = toast({ 
      title: "Analysis Started! 🎮", 
      description: "Processing your video with AI...",
      duration: Infinity // Keep toast visible until manually dismissed
    });

    
    (async () => {
      let projectRubric: any = null;
      let storedEvaluationRef: { type: "concept" | "project" | "custom"; id: number } | null = null;
      const trustedEvaluationReceiptIds: string[] = [];
      try {
        let evaluationPayload = {};
        // let projectRubric: any = null;
        
        // Create payload with common fields
        const submissionMetadata = {
          videoUrl,
          evaluationAttemptId: evaluationAttemptIdRef.current,
          selectedPhase,
          videoAssignmentId: videoType === "concept" ? selectedConceptVideo?.id
            : videoType === "project" ? selectedProjectVideo?.id
            : null,
        };
        const payload = {
          ...submissionMetadata,
          videoDetails: videoDetailsText,
        };
        
        // Determine which rubric to use based on video type
        if (videoType === "concept") {
          // For Concept Explanation, we'll do two evaluations:
          // 1. Accuracy evaluation based on getVideoDetails
          // 2. Ability to explain evaluation based on abilityToExplainRubric
          
          // Arrays to store API call metrics and issues
          const apiCalls = [];
          const issues = [];
          
          // First, get the accuracy evaluation
          const accuracyPayload = useServerPrompts
            ? { ...submissionMetadata, evaluationKind: "accuracy", evaluationType: "accuracy", apiKey }
            : {  
          ...payload, 
          promptbegining: AccuracyPrompt,
          structuredreturnedconfig: AccuracyConfig,
          evaluationType: "accuracy",
          apiKey: apiKey // Include user's API key
             };

          let accuracyError = null;
          let accuracyResp;
          let accuracyData;
          let accuracyModel = null;
          
          try {
            const accuracyResult = await evaluateWithModelFallback(accuracyPayload, setAnalysisStatus);
            accuracyResp = accuracyResult.response;
            accuracyData = accuracyResult.data;
            accuracyModel = accuracyResult.actualModelUsed;
            if (typeof accuracyData.trusted_evaluation_receipt_id === "string") trustedEvaluationReceiptIds.push(accuracyData.trusted_evaluation_receipt_id);
            
            // Capture API call metrics - 1st call
            if (accuracyData.metrics) {
              apiCalls.push({
                call_number: 1,
                evaluation_type: "accuracy",
                metrics: accuracyData.metrics,
                error: accuracyData.error || null
              });
            }
            
            // If API returned an error, capture it as an issue
            if (accuracyData.error) {
              issues.push({
                issue_type: accuracyData.error.type || 'api_error',
                issue_description: accuracyData.error.message || 'Accuracy evaluation failed',
                error_code: accuracyData.error.error_code || String(accuracyData.error.status_code),
                stacktrace: accuracyData.error.stacktrace || ''
              });
            }
          } catch (err) {
            accuracyError = err;
            apiCalls.push({
              call_number: 1,
              evaluation_type: "accuracy",
              metrics: null,
              error: {
                type: "network_error",
                message: String(err)
              }
            });
            issues.push({
              issue_type: 'network_error',
              issue_description: 'Network error during accuracy evaluation: ' + String(err),
              error_code: 'NETWORK_ERROR',
              stacktrace: err instanceof Error ? err.stack : ''
            });
          }

          const accuracyEvaluation = accuracyData?.parsed ?? accuracyData;
          if (isSubmissionRejection(accuracyEvaluation)) {
            // Not evaluated: nothing is stored and no second evaluation is requested.
            setShowCelebration(false);
            dismiss();
            const rejectionInfo = rejectionErrorInfo(accuracyEvaluation);
            setErrorInfo(rejectionInfo);
            setError(`${rejectionInfo.title} ${rejectionInfo.message}`);
            setIsAnalyzing(false);
            return;
          }
          console.log('Evaluation Response:', JSON.stringify({ accuracy: accuracyEvaluation }, null, 2));

          // Check if accuracy evaluation failed
          if (accuracyError || !accuracyResp?.ok || accuracyEvaluation?.error) {
            console.error('Accuracy Evaluation API error', accuracyData);
            setShowCelebration(false);
            dismiss();

            if (accuracyData?.error?.error_code === 'DUPLICATE_VIDEO') {
              setErrorInfo(DUPLICATE_VIDEO_ERROR);
              setError(DUPLICATE_VIDEO_ERROR.message);
              setIsAnalyzing(false);
              return;
            }
            
            const httpStatus = accuracyResp?.status || 500;
            const formattedError = formatErrorInfo(
              accuracyData?.error || {},
              !accuracyResp?.ok ? httpStatus : undefined,
              "accuracy"
            );

            await saveFailedRequest({
              videoUrl,
              videoType,
              selectedPhase,
              selectedVideoTitle,
              videoDetails: videoDetailsText,
              promptbegining: AccuracyPrompt,
              rubric: {},
              structuredreturnedconfig: AccuracyConfig,
              customPrompt: null,
              customContext: null,
            }, accuracyData?.error?.type || 'GEMINI_ERROR', formattedError.message);
            
            setErrorInfo(formattedError);
            setError(formattedError.message);
            setIsAnalyzing(false);
            return;
          }

          // Second, get the ability to explain evaluation
          const abilityPayload = useServerPrompts
            ? { ...submissionMetadata, evaluationKind: "ability_to_explain", evaluationType: "ability", apiKey }
            : {
            ...payload,
            rubric: abilityToExplainRubric,
            promptbegining: AbilityToExplainPrompt,
            structuredreturnedconfig: AbilityToExplainConfig,
            evaluationType: "ability",
            apiKey: apiKey // Include user's API key
                };

          let abilityError = null;
          let abilityResp;
          let abilityData;
          let abilityModel = null;

          try {
            const abilityResult = await evaluateWithModelFallback(abilityPayload, setAnalysisStatus);
            abilityResp = abilityResult.response;
            abilityData = abilityResult.data;
            abilityModel = abilityResult.actualModelUsed;
            if (typeof abilityData.trusted_evaluation_receipt_id === "string") trustedEvaluationReceiptIds.push(abilityData.trusted_evaluation_receipt_id);
            
            // Capture API call metrics - 2nd call
            if (abilityData.metrics) {
              apiCalls.push({
                call_number: 2,
                evaluation_type: "ability",
                metrics: abilityData.metrics,
                error: abilityData.error || null
              });
            }
          } catch (err) {
            abilityError = err;
            apiCalls.push({
              call_number: 2,
              evaluation_type: "ability",
              metrics: null,
              error: {
                message: String(err),
                type: "network_error"
              }
            });
          }

          const abilityEvaluation = abilityData?.parsed ?? abilityData;
          if (isSubmissionRejection(abilityEvaluation)) {
            // Not evaluated: nothing is stored and no second evaluation is requested.
            setShowCelebration(false);
            dismiss();
            const rejectionInfo = rejectionErrorInfo(abilityEvaluation);
            setErrorInfo(rejectionInfo);
            setError(`${rejectionInfo.title} ${rejectionInfo.message}`);
            setIsAnalyzing(false);
            return;
          }

          if (abilityError || !abilityResp?.ok) {
            console.error('Ability Evaluation API error', abilityData);
            setShowCelebration(false);
            dismiss(); // Dismiss the processing toast

            if (abilityData?.error?.error_code === 'DUPLICATE_VIDEO') {
              setErrorInfo(DUPLICATE_VIDEO_ERROR);
              setError(DUPLICATE_VIDEO_ERROR.message);
              setIsAnalyzing(false);
              return;
            }
            
            // Extract error info - this is a PARTIAL error since accuracy succeeded
            // Prioritize HTTP status code from response
            const httpStatus = abilityResp?.status || 500;
            const formattedError = formatErrorInfo(
              abilityData?.error || {},
              !abilityResp?.ok ? httpStatus : undefined,
              "ability"
            );
            
            // Store the error but continue with partial results (accuracy succeeded)
            // We'll pass both accuracy results and the ability error to AnalysisResults
            // This will be handled in AnalysisResults to show accuracy + error banner
            
            // For now, treat as critical error on ability alone but preserve accuracy
            await saveFailedRequest({
              videoUrl,
              videoType,
              selectedPhase,
              selectedVideoTitle,
              videoDetails: videoDetailsText,
              promptbegining: AbilityToExplainPrompt,
              rubric: abilityToExplainRubric,
              structuredreturnedconfig: AbilityToExplainConfig,
              customPrompt: null,
              customContext: null,
            }, abilityData?.error?.type || 'GEMINI_ERROR', formattedError.message);

            setErrorInfo(formattedError);
            setError(formattedError.message);
            setIsAnalyzing(false);
            return;
          }

          // Combine both evaluations with API metrics
          evaluationPayload = {
            evaluation_result: {
              accuracy: accuracyEvaluation,
              abilityToExplain: abilityEvaluation
            },
            api_calls: apiCalls,
            issues: issues,
            actual_model_used: `accuracy: ${accuracyModel}; ability: ${abilityModel}`
          };
        } else if (videoType === "other") {
          // For Other type, use custom prompt evaluation
          const apiCalls = [];
          const issues = [];
          
          const customPayload = useServerPrompts
            ? { ...submissionMetadata, evaluationKind: "custom", customPrompt, customContext, evaluationType: "custom", apiKey }
            : {
            ...payload,
            promptbegining: CustomPrompt,
            structuredreturnedconfig: CustomConfig,
            customPrompt: customPrompt, // Include the user's custom prompt
            customContext: customContext, // Include the user's custom context
            evaluationType: "custom",
            apiKey: apiKey // Include user's API key
          };

          let customError = null;
          let resp;
          let data;
          let actualModelUsed = null;

          try {
            const customResult = await evaluateWithModelFallback(customPayload, setAnalysisStatus);
            resp = customResult.response;
            data = customResult.data;
            actualModelUsed = customResult.actualModelUsed;
            if (typeof data.trusted_evaluation_receipt_id === "string") trustedEvaluationReceiptIds.push(data.trusted_evaluation_receipt_id);
            
            // Capture API call metrics
            if (data.metrics) {
              apiCalls.push({
                call_number: 1,
                evaluation_type: "custom",
                metrics: data.metrics,
                error: data.error || null
              });
            }
            
            // If API returned an error, capture it as an issue
            if (data.error) {
              issues.push({
                issue_type: data.error.type || 'api_error',
                issue_description: data.error.message || 'Custom evaluation failed',
                error_code: data.error.error_code || String(data.error.status_code),
                stacktrace: data.error.stacktrace || ''
              });
            }
          } catch (err) {
            customError = err;
            apiCalls.push({
              call_number: 1,
              evaluation_type: "custom",
              metrics: null,
              error: {
                message: String(err),
                type: "network_error"
              }
            });
            issues.push({
              issue_type: 'network_error',
              issue_description: 'Network error during custom evaluation: ' + String(err),
              error_code: 'NETWORK_ERROR',
              stacktrace: err instanceof Error ? err.stack : ''
            });
          }

          if (customError || !resp?.ok) {
            console.error('Custom Evaluation API error', data);
            setShowCelebration(false);
            dismiss(); // Dismiss the processing toast
            
            // Extract and format error info - prioritize HTTP status
            const httpStatus = resp?.status || 500;
            const formattedError = formatErrorInfo(
              data?.error || {},
              !resp?.ok ? httpStatus : undefined,
              "custom"
            );
            
            await saveFailedRequest({
              videoUrl,
              videoType,
              selectedPhase: null,
              selectedVideoTitle: null,
              videoDetails: videoDetailsText,
              promptbegining: CustomPrompt,
              rubric: {},
              structuredreturnedconfig: CustomConfig,
              customPrompt,
              customContext,
            }, data?.error?.type || 'GEMINI_ERROR', formattedError.message);

            setErrorInfo(formattedError);
            setError(formattedError.message);
            setIsAnalyzing(false);
            return;
          }

          const customEvaluation = data?.parsed ?? data;
          evaluationPayload = {
            evaluation_result: customEvaluation,
            api_calls: apiCalls,
            issues: issues,
            actual_model_used: actualModelUsed
          };
        } else {
          // For Project Explanation, use the appropriate project rubric
          const apiCalls = [];
          const issues = [];

          // Legacy mode only: with the institution syllabus the server picks the rubric.
          if (!useServerPrompts) switch (selectedPhase) {
            case "Phase 1: Student Profile & Course Portal (HTML Only)":
              projectRubric = Phase1Rubric;
              break;
            case "Phase 2: Dressing Up Your Websites with CSS":
              projectRubric = Phase2Rubric;
              break;
            case "Phase 3: Bringing Your Websites to Life with JavaScript!":
              projectRubric = Phase3Rubric;
              break;
            case "Phase 4: Building an AI-Powered Content Generator with Modern JavaScript & Gemini API":
              projectRubric = Phase4Rubric;
              break;
            case "Phase 5: Your First Backend with Node.js, Express & Gemini AI":
              projectRubric = Phase5Rubric;
              break;
            case "Phase 6: Your First Database with MongoDB & Mongoose":
              projectRubric = Phase6Rubric;
              break;
            case "Phase 7: Final Full-Stack Project with AI Integration":
              projectRubric = Phase7Rubric;
              break;
            case "Phase 8: Python Basics":
              projectRubric = Phase8Rubric;
              break;
            case "Phase 9: Foundations of AI AND Machine Learning":
              projectRubric = Phase9Rubric;
              break;
            case "Phase 10: Prod-level AI Full stack with STS integration":
              projectRubric = Phase10Rubric;
              break;
            default:
              projectRubric = Phase1Rubric; // Default to Phase1 rubric
          }

          const projectPayload = useServerPrompts
            ? { ...submissionMetadata, evaluationKind: "project", evaluationType: "project", apiKey }
            : {
            ...payload,
            rubric: projectRubric,
            promptbegining: ProjectPrompt,
            structuredreturnedconfig: projectconfig,
            evaluationType: "project",
            apiKey: apiKey // Include user's API key
          };

          let projectError = null;
          let resp;
          let data;
          let actualModelUsed = null;

          try {
            const projectResult = await evaluateWithModelFallback(projectPayload, setAnalysisStatus);
            resp = projectResult.response;
            data = projectResult.data;
            actualModelUsed = projectResult.actualModelUsed;
            if (typeof data.trusted_evaluation_receipt_id === "string") trustedEvaluationReceiptIds.push(data.trusted_evaluation_receipt_id);
            
            // Capture API call metrics
            if (data.metrics) {
              apiCalls.push({
                call_number: 1,
                evaluation_type: "project",
                metrics: data.metrics,
                error: data.error || null
              });
            }
            
            // If API returned an error, capture it as an issue
            if (data.error) {
              issues.push({
                issue_type: data.error.type || 'api_error',
                issue_description: data.error.message || 'Project evaluation failed',
                error_code: data.error.error_code || String(data.error.status_code),
                stacktrace: data.error.stacktrace || ''
              });
            }
          } catch (err) {
            projectError = err;
            apiCalls.push({
              call_number: 1,
              evaluation_type: "project",
              metrics: null,
              error: {
                message: String(err),
                type: "network_error"
              }
            });
            issues.push({
              issue_type: 'network_error',
              issue_description: 'Network error during project evaluation: ' + String(err),
              error_code: 'NETWORK_ERROR',
              stacktrace: err instanceof Error ? err.stack : ''
            });
          }

          if (projectError || !resp?.ok) {
            console.error('Evaluation API error', data);
            setShowCelebration(false);
            dismiss(); // Dismiss the processing toast

            if (data?.error?.error_code === 'DUPLICATE_VIDEO') {
              setErrorInfo(DUPLICATE_VIDEO_ERROR);
              setError(DUPLICATE_VIDEO_ERROR.message);
              setIsAnalyzing(false);
              return;
            }
            
            // Extract and format error info - prioritize HTTP status
            const httpStatus = resp?.status || 500;
            const formattedError = formatErrorInfo(
              data?.error || {},
              !resp?.ok ? httpStatus : undefined,
              "project"
            );
            
            await saveFailedRequest({
              videoUrl,
              videoType,
              selectedPhase,
              selectedVideoTitle: null,
              videoDetails: videoDetailsText,
              promptbegining: ProjectPrompt,
              rubric: projectRubric || {},
              structuredreturnedconfig: projectconfig,
              customPrompt: null,
              customContext: null,
            }, data?.error?.type || 'GEMINI_ERROR', formattedError.message);

            setErrorInfo(formattedError);
            setError(formattedError.message);
            setIsAnalyzing(false);
            return;
          }

          const projectEvaluation = data?.parsed ?? data;
          if (isSubmissionRejection(projectEvaluation)) {
            // Not evaluated: nothing is stored and no second evaluation is requested.
            setShowCelebration(false);
            dismiss();
            const rejectionInfo = rejectionErrorInfo(projectEvaluation);
            setErrorInfo(rejectionInfo);
            setError(`${rejectionInfo.title} ${rejectionInfo.message}`);
            setIsAnalyzing(false);
            return;
          }
          evaluationPayload = {
            evaluation_result: projectEvaluation,
            api_calls: apiCalls,
            issues: issues,
            actual_model_used: actualModelUsed
          };
        }

        // Save evaluation to PostgreSQL database
        try {
          // Get current user from Supabase (for user ID only)
          const { supabase } = await import('@/integrations/supabase/client');
          const { data: { user } } = await supabase.auth.getUser();
          
          if (user) {
            // Ensure evaluationPayload is properly structured
            
            // Send data to PostgreSQL via our backend API
            const requestData = {
              userId: user.id,
              userEmail: user.email,
              videoUrl,
              evaluationData: evaluationPayload,
              trustedEvaluationReceiptIds,
              videoType,
              evaluationAttemptId: evaluationAttemptIdRef.current,
              selectedPhase: videoType !== "other" ? selectedPhase : null,
              selectedVideoTitle: videoType === "concept" ? selectedVideoTitle : null,
              customPrompt: videoType === "other" ? customPrompt : null,
              customContext: videoType === "other" ? customContext : null,
              videoAssignmentId: submissionMetadata.videoAssignmentId ?? null,
            };
            
            const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3001') + '/store-evaluation';
            
            const response = await apiFetch(apiUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(requestData)
            });

            if (!response.ok) {
              const errorData = await response.json();
              if (errorData?.error?.error_code === 'DUPLICATE_VIDEO') {
                setShowCelebration(false);
                dismiss();
                setErrorInfo(DUPLICATE_VIDEO_ERROR);
                setError(DUPLICATE_VIDEO_ERROR.message);
                setIsAnalyzing(false);
                return;
              }
              throw new Error(typeof errorData?.error === 'string'
                ? errorData.error
                : errorData?.error?.message || 'Failed to store evaluation');
            }

            const result = await response.json();
            const savedId = Number(result?.id);
            if (result?.success && Number.isInteger(savedId) && savedId > 0) {
              storedEvaluationRef = {
                type: videoType === "concept" ? "concept" : videoType === "project" ? "project" : "custom",
                id: savedId,
              };
            }
          }
        } catch (dbErr) {
          console.warn('Failed to save evaluation to PostgreSQL:', dbErr);
          setShowCelebration(false);
          dismiss();
          setError('We could not save this evaluation. Please try again.');
          setIsAnalyzing(false);
          return;
        }

        setTimeout(() => {
          setCelebrationMessage("Mission Completed 🚀");
          setShowCelebration(false);
          setIsAnalyzing(false);
          dismiss(); // Dismiss the processing toast before navigation
          navigate('/analysis-results', { 
            state: { 
              videoUrl, 
              evaluation: evaluationPayload, 
              videoDetails: payload?.videoDetails,
              videoType,
              projectRubric,
              selectedPhase,
              selectedVideoTitle,
              evaluationRef: storedEvaluationRef,
              trustedEvaluationReceiptIds,
              customPrompt,
              customContext
            } 
          });
        }, 800);
      } catch (err: any) {
        console.error('Evaluation error', err);
        await saveFailedRequest({
          videoUrl,
          videoType,
          selectedPhase: videoType !== 'other' ? selectedPhase : null,
          selectedVideoTitle: videoType === 'concept' ? selectedVideoTitle : null,
          videoDetails: videoDetailsText,
          promptbegining: videoType === 'concept' ? AccuracyPrompt : videoType === 'project' ? ProjectPrompt : CustomPrompt,
          rubric: videoType === 'project' ? projectRubric ?? {} : {},
          structuredreturnedconfig: videoType === 'concept' ? AccuracyConfig : videoType === 'project' ? projectconfig : CustomConfig,
          customPrompt: videoType === 'other' ? customPrompt : null,
          customContext: videoType === 'other' ? customContext : null,
        }, 'GENERIC_EVALUATION_ERROR', err?.message || 'Evaluation failed unexpectedly');

        setShowCelebration(false);
        dismiss(); // Dismiss the processing toast on error
        setError('Evaluation failed. See console for details.');
        setIsAnalyzing(false);
      }
    })();
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Celebration Effect */}
      <CelebrationEffect 
        show={showCelebration} 
        onComplete={() => setShowCelebration(false)}
        message={celebrationMessage}
      />
      
      <Header />
      
      <main className="container mx-auto px-4 py-12 flex-1">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <AnimatedIntroText 
            text="Analyzing brilliance in progress… ⚡" 
            direction="up" 
          />
          <AnimatedHeading className="text-5xl md:text-7xl font-black uppercase mb-4">
            <span className="text-primary">YouTube</span> Video
            <br />
            Feedback 
          </AnimatedHeading>
          <MotionWrapper delay={0.3} direction="zoom">
            <p className="text-xl font-bold max-w-2xl mx-auto">
              Power up your content with AI-driven feedback analysis! 🎮
            </p>
          </MotionWrapper>
        </div>

        {/* Main Form Card */}
        <MotionWrapper delay={0.4} direction="up">
          <Card className="max-w-4xl mx-auto p-8 md:p-12">
          <div className="space-y-8">
            {/* Video Type Selection */}
            <div className="space-y-3">
              <Label className="text-xl font-black uppercase flex items-center gap-2">
                <Film className="w-6 h-6" />
                Video Type
              </Label>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <Button
                  variant={videoType === "concept" ? "default" : "outline"}
                  size="lg"
                  onClick={() => {
                    setVideoType("concept");
                    setError("");
                    setErrorInfo(null);
                  }}
                  disabled={selectedPhaseIsProjectOnly}
                  className="flex-1 w-full sm:w-auto"
                >
                  Concept Explanation
                </Button>
                <Button
                  variant={videoType === "project" ? "default" : "outline"}
                  size="lg"
                  onClick={() => {
                    setVideoType("project");
                    setError("");
                    setErrorInfo(null);
                  }}
                  className="flex-1 w-full sm:w-auto"
                >
                  Project Explanation
                </Button>
                <Button
                  variant={videoType === "other" ? "default" : "outline"}
                  size="lg"
                  onClick={() => {
                    setVideoType("other");
                    setError("");
                    setErrorInfo(null);
                  }}
                  className="flex-1 w-full sm:w-auto"
                >
                  Other
                </Button>
              </div>
            </div>

            {/* Program Selection (only when the institution has more than one) */}
            {videoType !== "other" && programs.length > 1 && (
              <div className="space-y-3">
                <Label className="text-xl font-black uppercase flex items-center gap-2">
                  <Layout className="w-6 h-6" />
                  Select Program
                </Label>
                <Select
                  onValueChange={(id) => { setSelectedProgramId(id); setSelectedPhase(""); setSelectedVideoTitle(""); }}
                  value={activeProgram?.id ?? ""}
                >
                  <SelectTrigger className="w-full text-lg h-12">
                    <SelectValue placeholder="Select a Program" />
                  </SelectTrigger>
                  <SelectContent>
                    {programs.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Phase Selection Dropdown (hidden for other type) */}
            {videoType !== "other" && (
              <div className="space-y-3">
                <Label className="text-xl font-black uppercase flex items-center gap-2">
                  <Code className="w-6 h-6" />
                  Select Phase
                </Label>
                <Select
                  onValueChange={(phase) => {
                    setSelectedPhase(phase);
                    if (isProjectOnlyPhase(phase)) {
                      setVideoType("project");
                    }
                  }}
                  value={selectedPhase}
                >
                  <SelectTrigger className="w-full text-lg h-12">
                    <SelectValue placeholder={configLoading ? "Loading your syllabus…" : phaseNames.length ? "Select a Phase" : "No phases set up yet"} />
                  </SelectTrigger>
                  <SelectContent>
                    {phaseNames.map((phase) => (
                      <SelectItem key={phase} value={phase}>
                        {phase}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {videoType !== "other" && selectedPhase && (!useServerPrompts || guideOverride) && (
              <div className="space-y-2">
                <RubricGuidanceButton
                  onClick={() => setIsRubricGuideOpen(true)}
                  label="What Makes a Good Project/Concept Explanation video ?"
                />
              </div>
            )}

            {/* Video Title Selection (only for concept explanation) */}
            {videoType === "concept" && selectedPhase && (
              <div className="space-y-3">
                <Label className="text-xl font-black uppercase flex items-center gap-2">
                  <Layout className="w-6 h-6" />
                  Select Video Title
                </Label>
                <Select 
                  onValueChange={setSelectedVideoTitle} 
                  value={selectedVideoTitle}
                  disabled={!selectedPhase}
                >
                  <SelectTrigger className="w-full text-lg h-12">
                    <SelectValue placeholder="Select a Video Title" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableVideoTitles.map((title) => (
                      <SelectItem key={title} value={title}>
                        {title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Custom Prompt Input (only for other type) */}
            {videoType === "other" && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <Label className="text-xl font-black uppercase flex items-center gap-2">
                    <FileJson className="w-6 h-6" />
                    Custom Evaluation Prompt
                  </Label>
                  <textarea
                    placeholder="Enter your custom evaluation criteria or specific aspects you want the AI to focus on when analyzing this video..."
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    className="w-full min-h-[120px] p-4 border-4 border-foreground bg-background font-mono text-lg resize-vertical"
                    rows={5}
                  />
                  <p className="text-sm text-muted-foreground">
                    Describe what you want the AI to evaluate in your video. Be specific about the criteria, topics, or skills you want feedback on.
                  </p>
                </div>

                <div className="space-y-3">
                  <Label className="text-xl font-black uppercase flex items-center gap-2">
                    <Sheet className="w-6 h-6" />
                    Additional Context (Optional)
                  </Label>
                  <textarea
                    placeholder="Add any additional context, rules, or details about the video that might help with evaluation. For example: target audience, specific requirements, background information, etc."
                    value={customContext}
                    onChange={(e) => setCustomContext(e.target.value)}
                    className="w-full min-h-[100px] p-4 border-4 border-foreground bg-background font-mono text-lg resize-vertical"
                    rows={4}
                  />
                  <p className="text-sm text-muted-foreground">
                    Optional: Provide additional context, rules, or background information that might be relevant for the evaluation.
                  </p>
                </div>
              </div>
            )}

            {/* Video URL Input */}
            <div className="space-y-3">
              <Label className="text-xl font-black uppercase flex items-center gap-2">
                <Youtube className="w-6 h-6" />
                YouTube Video URL (≤ 10 min video)
              </Label>
              <Input
                type="url"
                placeholder="https://youtube.com/watch?v=..."
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="font-mono text-lg placeholder:font-mono"
              />
            </div>
            
            {/* Error Display with Detailed ErrorPanel */}
            {errorInfo && (
              <ErrorPanel
                error={errorInfo}
                evaluationType={
                  videoType === "concept" ? "concept-accuracy" :
                  videoType === "project" ? "project" :
                  "custom"
                }
                onRetry={() => {
                  setError("");
                  setErrorInfo(null);
                  handleAnalyze();
                }}
                onDismiss={() => {
                  setError("");
                  setErrorInfo(null);
                }}
              />
            )}

            {/* Analyze Button */}
            <motion.div
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <Button
                onClick={handleAnalyze}
                size="lg"
                variant="default"
                className="w-full text-2xl h-16"
                disabled={isAnalyzing}
              >
                {isAnalyzing ? "🔄 ANALYZING..." : "🎯 ANALYZE VIDEO"}
              </Button>
            </motion.div>
            {analysisStatus && (
              <p className="text-center text-sm font-medium text-muted-foreground" role="status">
                {analysisStatus}
              </p>
            )}
          </div>
        </Card>
        </MotionWrapper>
      </main>

      <RubricGuidanceModal
        open={isRubricGuideOpen}
        onOpenChange={setIsRubricGuideOpen}
        videoType={videoType}
        selectedPhase={selectedPhase}
        override={useServerPrompts ? guideOverride : undefined}
      />

      <Footer />
    </div>
  );
};

export default VideoAnalyzer;
