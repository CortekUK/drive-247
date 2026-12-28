/**
 * feat-024 privacy: how the pages call the booking site's own server (app/api/booking/*).
 * The public tables they used to read directly are closed to visitors.
 */

export interface VerificationStatus {
  status: string;
  review_status: string | null;
  review_result: string | null;
  first_name: string | null;
  last_name: string | null;
  document_number: string | null;
  date_of_birth: string | null;
  ai_face_match_score: number | null;
  verification_step: string | null;
  document_front_url: string | null;
  document_back_url: string | null;
  selfie_image_url: string | null;
  upload_progress: { document_front?: boolean; document_back?: boolean; selfie?: boolean } | null;
}

async function post(path: string, body: unknown, token?: string): Promise<any> {
  const res = await fetch(`/api/booking/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`booking server answered ${res.status}`);
  return res.json();
}

/** Where an ID check has got to, or null when there is none for this session. */
export async function fetchVerification(sessionId: string): Promise<VerificationStatus | null> {
  return (await post("identity", { action: "status", sessionId })).verification;
}

export async function saveVerificationStep(sessionId: string, step: string, uploadProgress?: VerificationStatus["upload_progress"]) {
  await post("identity", { action: "step", sessionId, step, uploadProgress });
}

/**
 * Is this email on this company's or the platform's blocklist? A failed check lets the person
 * through, as before: it is the courtesy message, and the booking itself checks again.
 */
export async function isEmailBlocked(email: string): Promise<boolean> {
  try {
    return (await post("account", { action: "blocked", email })).blocked === true;
  } catch (e) {
    console.error("Block check failed:", e);
    return false;
  }
}

/**
 * Tell the server this session proved the email (a code from the inbox, Google or Apple), so the
 * customer portal stops asking for a code. False when it proves nothing: a password alone.
 */
export async function confirmEmailChecked(accessToken: string): Promise<boolean> {
  try {
    return (await post("account", { action: "email-checked" }, accessToken)).checked === true;
  } catch (e) {
    console.error("Could not confirm the email check:", e);
    return false;
  }
}

/** Connect the signed-in person to their customer record here. False when there is none. */
export async function linkCustomerAccount(accessToken: string, create = false): Promise<boolean> {
  try {
    return (await post("account", { action: "link", create }, accessToken)).linked === true;
  } catch (e) {
    console.error("Could not link the customer account:", e);
    return false;
  }
}
