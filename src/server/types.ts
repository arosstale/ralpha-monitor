export interface BaseEvent {
  type: string;
  sessionId: string;
  createdAt: string;
}

export interface RequestEvent extends BaseEvent {
  type: "request";
  messageId: string;
  sessionTitle?: string;
  providerId: string;
  modelId: string;
  agent?: string;
  tokens: {
    input: number;
    output: number;
    reasoning?: number;
    cache?: {
      read: number;
      write: number;
    };
  };
  cost?: number;
  durationMs?: number;
  finishReason?: string;
  workingDir?: string;
  completedAt?: string;
}

export interface PromptEvent extends BaseEvent {
  type: "prompt";
  messageId: string;
  prompt: string;
  agent?: string;
  providerId?: string;
  modelId?: string;
}

export interface ToolBeforeEvent extends BaseEvent {
  type: "tool.before";
  callId: string;
  tool: string;
  args?: Record<string, unknown>;
}

export interface ToolAfterEvent extends BaseEvent {
  type: "tool.after";
  callId: string;
  tool: string;
  title?: string;
  output?: string;
  metadata?: Record<string, unknown>;
  durationMs?: number;
  success?: boolean;
  errorMessage?: string;
}

export interface FileEditEvent extends BaseEvent {
  type: "file.edit";
  toolCallId: string;
  filePath: string;
  fileExtension?: string;
  operation: "edit" | "write" | "read";
  linesAdded: number;
  linesRemoved: number;
}

export interface AssistantTextEvent extends BaseEvent {
  type: "assistant.text";
  messageId: string;
  partId: string;
  text: string;
}

export type TrackerEvent =
  | RequestEvent
  | PromptEvent
  | ToolBeforeEvent
  | ToolAfterEvent
  | FileEditEvent
  | AssistantTextEvent;
