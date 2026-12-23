/**
 * Centralized error message mapping for all evaluation types
 * Maps API error codes/types to user-friendly messages and actionable suggestions
 */

export interface ErrorInfo {
  code: number | string;
  title: string;
  message: string;
  severity: "error" | "warning";
  suggestions: string[];
  retryable: boolean;
  nextSteps: string;
  icon?: string;
  errorTrackingId?: string;
  evaluationPhase?: "accuracy" | "ability" | "project" | "custom";
  actualError?: string;
  model?: string;
}

// Error definitions with messages and suggestions
const ERROR_DEFINITIONS: Record<string | number, Omit<ErrorInfo, 'code'>> = {
  429: {
    title: "API Quota Exceeded",
    message: "You've reached your Gemini API daily request limit of 20 . Your quota resets every day at 12:30 PM India Standard Time (IST), which is midnight Pacific Time (PT).",
    severity: "error",
    suggestions: [
      "Wait until 12:30 PM IST tomorrow for your daily quota to automatically reset",
      "Upgrade to a paid Gemini API plan for higher rate limits (Gemini Flash offers hundreds of free requests)",
      "Check your API usage and limits at console.cloud.google.com > Gemini API > Quotas & System Limits",
      "Ask your instructor if they have an API key from a different Google Cloud Project with available quota"
    ],
    retryable: false,
    nextSteps: "Come back after your quota resets at 12:30 PM IST, or upgrade your API plan for higher limits",
    icon: "⏰"
  },

  // Submission check (server/lib/video-visibility.js): YouTube could not confirm that the
  // video is Public, so it was not evaluated. Not a rejection: trying again usually works.
  424: {
    title: "Could not confirm the video is Public",
    message: "We could not confirm on YouTube that this video is Public, so it was not evaluated. Please try again in a few minutes.",
    severity: "warning",
    suggestions: [
      "Check that the video is set to Public on YouTube (not Unlisted or Private).",
      "Try again in a few minutes.",
      "If this keeps happening, tell your institution admin."
    ],
    retryable: true,
    nextSteps: "Try the evaluation again in a few minutes.",
    icon: "⚠️"
  },

  401: {
    title: "Invalid or Missing API Key",
    message: "The Gemini API key is invalid, expired, or missing. The system cannot authenticate with the API.",
    severity: "error",
    suggestions: [
      "Go to Settings > API Configuration",
      "Generate a new Gemini API key from ai.google.dev",
      "Ensure you're using the 'API Key' (not OAuth token)",
      "Verify the API key has 'Gemini API' enabled in Google Cloud Console"
    ],
    retryable: true,
    nextSteps: "Update your API key in Settings and try again",
    icon: "🔑"
  },

  400: {
    title: "Invalid Video",
    message: "The video could not be processed. This usually means the video URL is invalid, the video is private, or the content cannot be analyzed.",
    severity: "error",
    suggestions: [
      "Verify the URL is a valid YouTube link (should start with https://youtube.com or https://youtu.be)",
      "Check that the video is PUBLIC (not Private or Unlisted)",
      "Ensure the video has audio and visible content",
      "Try with a different video to verify the system works"
    ],
    retryable: true,
    nextSteps: "Provide a valid, public YouTube video URL and try again",
    icon: "📹"
  },

  403: {
    title: "Permission Denied",
    message: "Access to the Gemini API or video is denied. This may be due to API restrictions or video privacy settings.",
    severity: "error",
    suggestions: [
      "Ensure the video is public (not private or age-restricted)",
      "Check your Gemini API plan allows video analysis",
      "Verify your API key hasn't been revoked",
      "Check if there are any API access restrictions in place"
    ],
    retryable: true,
    nextSteps: "Update privacy settings and API configuration, then try again",
    icon: "🚫"
  },

  500: {
    title: "Server Error",
    message: "The Gemini API service encountered an unexpected error. This is a temporary service issue.",
    severity: "warning",
    suggestions: [
      "Wait a few minutes and try again",
      "Check the Gemini API status at status.cloud.google.com",
      "Try with a different video to isolate the issue",
      "If problem persists, report to Gemini API support"
    ],
    retryable: true,
    nextSteps: "Wait a few moments and try again. The service should recover shortly.",
    icon: "⚠️"
  },

  502: {
    title: "Bad Gateway / Backend Error",
    message: "The backend server encountered an error while processing your request. This may indicate an issue with the evaluation service or API gateway.",
    severity: "warning",
    suggestions: [
      "Wait a moment and try again - the service may be recovering",
      "The backend service may be under high load or temporarily restarting",
      "Check your internet connection is stable",
      "If the problem persists, the underlying API service may be unavailable"
    ],
    retryable: true,
    nextSteps: "Try again in a moment. If you continue getting this error, the backend service may be temporarily unavailable.",
    icon: "🌉"
  },

  503: {
    title: "Service Unavailable",
    message: "The Gemini API service is temporarily unavailable or under maintenance.",
    severity: "warning",
    suggestions: [
      "Wait 5-10 minutes for the service to recover",
      "Check Gemini API status: status.cloud.google.com",
      "Your request will be automatically retried",
      "No action needed on your part"
    ],
    retryable: true,
    nextSteps: "The service is temporarily down. Please try again in a few minutes.",
    icon: "🔧"
  },

  NETWORK_ERROR: {
    title: "Network Connection Error",
    message: "Connection to the Gemini API failed. This may be a network issue on your device or the API server.",
    severity: "error",
    suggestions: [
      "Check your internet connection",
      "Try connecting to a different WiFi network or mobile data",
      "Disable any VPN if you're using one",
      "Try again in a few moments"
    ],
    retryable: true,
    nextSteps: "Verify your internet connection and try again",
    icon: "🌐"
  },

  TIMEOUT: {
    title: "Request Timeout",
    message: "The evaluation took too long to complete and the request timed out. The video may be very long or the API is slow.",
    severity: "warning",
    suggestions: [
      "Try with a shorter video (under 10 minutes recommended)",
      "Try a video with clearer audio and content",
      "Wait a few minutes and try again",
      "Check if Gemini API is experiencing high load"
    ],
    retryable: true,
    nextSteps: "Try with a shorter or simpler video",
    icon: "⏱️"
  },

  UNKNOWN_ERROR: {
    title: "Unexpected Error",
    message: "An unexpected error occurred. This shouldn't happen - please check the console for details.",
    severity: "error",
    suggestions: [
      "Check the browser console for error details (F12 > Console)",
      "Refresh the page and try again",
      "Try with a different video",
      "Report this issue with the console error message"
    ],
    retryable: true,
    nextSteps: "Refresh the page and try again. If the issue persists, report the error.",
    icon: "❌"
  }
};

/**
 * Get error information from API error response
 * @param status HTTP status code or custom error code
 * @param originalError Optional original error object for additional context
 * @returns ErrorInfo object with user-friendly messages
 */
export function getErrorInfo(
  status: number | string,
  originalError?: any
): ErrorInfo {
  // Check if it's a known error type
  if (status in ERROR_DEFINITIONS) {
    return {
      code: status,
      ...ERROR_DEFINITIONS[status as keyof typeof ERROR_DEFINITIONS]
    };
  }

  // Default to unknown error
  return {
    code: status,
    ...ERROR_DEFINITIONS.UNKNOWN_ERROR
  };
}

/**
 * Determine if error is critical (stops evaluation)
 * vs partial (allows showing some results)
 */
export function isCriticalError(status: number | string): boolean {
  // All errors are critical by default
  // Only 429 might allow partial results (if prior evaluation succeeded)
  return status !== 429;
}

/**
 * Determine if user can retry this error
 */
export function isRetryable(status: number | string): boolean {
  const errorInfo = getErrorInfo(status);
  return errorInfo.retryable;
}

/**
 * Extract error code/status from various error response formats
 * Prioritizes HTTP status codes from response object
 */
export function extractErrorStatus(error: any, httpStatus?: number): number | string {
  // If HTTP status is provided (from response object), use it first
  if (httpStatus && httpStatus >= 400) {
    return httpStatus;
  }

  // Check common error response formats
  if (error?.status) return error.status;
  if (error?.code) return error.code;
  if (error?.status_code) return error.status_code;
  if (error?.error?.code) return error.error.code;
  if (error?.error?.status) return error.error.status;
  if (error?.error?.status_code) return error.error.status_code;
  
  // Check for text/message patterns
  if (typeof error?.message === 'string') {
    if (error.message.includes("429") || error.message.includes("quota")) return 429;
    if (error.message.includes("401") || error.message.includes("Unauthorized")) return 401;
    if (error.message.includes("400") || error.message.includes("Invalid")) return 400;
    if (error.message.includes("403") || error.message.includes("Forbidden")) return 403;
    if (error.message.includes("502") || error.message.includes("Bad Gateway")) return 502;
    if (error.message.includes("500")) return 500;
    if (error.message.includes("503") || error.message.includes("Unavailable")) return 503;
  }

  return "UNKNOWN_ERROR";
}

const GEMINI_RETRY_LATER_PATTERN =
  /not available to new users|going obsolete|no longer available|has been (retired|deprecated)|model[s]?\/[^\s]+ is not found|unsupported model|MODEL_RETRYABLE_ERROR|model_unavailable/i;

export function isGeminiRetryLaterError(error: any, actualError = ""): boolean {
  const type = error?.type || error?.error?.type;
  const code = error?.error_code || error?.error?.error_code;
  const haystack = `${actualError} ${error?.message || ""} ${error?.details || ""}`;

  return (
    type === "model_unavailable" ||
    code === "MODEL_RETRYABLE_ERROR" ||
    GEMINI_RETRY_LATER_PATTERN.test(haystack)
  );
}

/**
 * Prefer the raw Gemini API error (usually in `details`) over generic mapped copy.
 */
export function extractActualGeminiError(error: any): string {
  if (typeof error?.details === "string" && error.details.trim()) {
    return error.details.trim();
  }
  return extractErrorMessage(error);
}

/**
 * Extract a meaningful message from nested error responses
 * Handles deeply nested Gemini API error structures
 */
export function extractErrorMessage(error: any): string {
  // Direct message field
  if (typeof error?.message === 'string' && error.message.length > 0) {
    return error.message;
  }

  // Traverse nested error structures (Gemini API can have multiple levels)
  let current = error;
  for (let i = 0; i < 5; i++) {
    if (current?.error) {
      current = current.error;
      if (typeof current?.message === 'string' && current.message.length > 0) {
        return current.message;
      }
    } else {
      break;
    }
  }

  // Error details
  if (error?.details) {
    return error.details;
  }

  // Status message
  if (error?.status_message) {
    return error.status_message;
  }

  return "An unexpected error occurred";
}

/**
 * Generate a unique error tracking ID for debugging
 */
export function generateErrorTrackingId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `ERR_${timestamp}_${random}`.toUpperCase();
}

/**
 * Format error info for display with proper messaging
 * This handles quota-specific messages with time remaining
 * @param error - The error object from API response
 * @param httpStatus - HTTP status code from response object (prioritized)
 * @param evaluationPhase - Which phase of evaluation failed
 */
export function formatErrorInfo(
  error: any,
  httpStatus?: number,
  evaluationPhase?: "accuracy" | "ability" | "project" | "custom"
): ErrorInfo {
  const status = extractErrorStatus(error, httpStatus);
  const actualError = extractActualGeminiError(error);
  const model = error?.model || error?.error?.model;
  const isQuotaError =
    status === 429 ||
    error?.type === "quota_exceeded" ||
    error?.error_code === "QUOTA_EXCEEDED" ||
    /quota|RESOURCE_EXHAUSTED/i.test(actualError);

  if (isGeminiRetryLaterError(error, actualError) && !isQuotaError) {
    const involvesObsoleteFlash =
      model === "gemini-2.5-flash" || /gemini-2\.5-flash|not available to new users|going obsolete/i.test(actualError);

    const suggestions = [
      "Try evaluating this YouTube video again in a few minutes.",
      "The next attempt should complete with Gemini 3.5 Flash, Gemini 3.6 Flash, or Gemini 3.7 Flash.",
    ];
    if (involvesObsoleteFlash) {
      suggestions.push(
        "Gemini 2.5 Flash is being retired in October 2026 and is not available to new users, so that last fallback can fail even when a newer model would succeed after a short wait.",
      );
    }

    const errorInfo: ErrorInfo = {
      code: status,
      title: "Gemini evaluation failed",
      message: actualError,
      severity: "warning",
      suggestions,
      retryable: true,
      nextSteps:
        "Please try again shortly so the evaluation can complete successfully with Gemini 3.5, 3.6, or 3.7 Flash.",
      icon: "⚠️",
      actualError,
      model,
    };

    errorInfo.errorTrackingId = generateErrorTrackingId();
    if (evaluationPhase) {
      errorInfo.evaluationPhase = evaluationPhase;
    }
    return errorInfo;
  }

  const errorInfo = getErrorInfo(status, error);

  // Show the actual Gemini/API error instead of only a generic mapped title.
  if (actualError && actualError !== "An unexpected error occurred") {
    errorInfo.message = actualError;
  }
  errorInfo.actualError = actualError;
  errorInfo.model = model;

  if (errorInfo.retryable) {
    const retryHint = "Try the evaluation again. A retry often completes successfully.";
    if (!errorInfo.suggestions.some((item) => /try (the evaluation )?again/i.test(item))) {
      errorInfo.suggestions = [retryHint, ...errorInfo.suggestions];
    }
  }

  // Add error tracking ID for debugging
  errorInfo.errorTrackingId = generateErrorTrackingId();

  // Add evaluation phase context
  if (evaluationPhase) {
    errorInfo.evaluationPhase = evaluationPhase;
  }

  // For quota errors, try to extract retry timing
  if (status === 429) {
    const match = `${actualError} ${error?.message || ""}`.match(/Retry in (\d+\.\d+)ms/);
    if (match) {
      const ms = parseFloat(match[1]);
      const seconds = Math.ceil(ms / 1000);
      errorInfo.nextSteps = `Please wait ${seconds} seconds and try again for a successful evaluation.`;
    }
  }

  return errorInfo;
}
