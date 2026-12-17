import type { ChatBlockReason, RoleCode } from '../service/job-permission';

export type MessageSenderRole = RoleCode;

export interface JobMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: MessageSenderRole;
  body: string;
  createdAt: string;
  mine: boolean;
}

/** GET /jobs/:id/messages */
export interface JobMessageList {
  items: JobMessageItem[];
  canPost: boolean;
  blockedReason: ChatBlockReason | null;
}
