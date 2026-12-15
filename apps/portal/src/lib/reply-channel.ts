/**
 * Which channel the reply box starts on when a conversation opens.
 *
 * It follows the last message. After a phone call there is nothing to "reply by
 * call" to, so it starts on SMS: the customer is on their phone. It must never
 * fall back to in-app silently, because a customer who only calls and texts
 * would not see the reply.
 */
export type ReplyChannel = "in_app" | "sms" | "email";

export function startingReplyChannel(lastChannel: string | null | undefined, hasPhone: boolean): ReplyChannel {
  if (lastChannel === "sms" || lastChannel === "email" || lastChannel === "in_app") return lastChannel;
  if (lastChannel === "voice" && hasPhone) return "sms";
  return "in_app";
}
