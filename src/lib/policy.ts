import { COUNTER } from "./visitors";

/** The only other places the page may talk to: the visitor counter, and the AI service a user picks to read a payslip */
export const MAY_REACH = [COUNTER, "https://generativelanguage.googleapis.com", "https://api.groq.com", "https://openrouter.ai"];

/** The browser itself blocks anything that is not on this list */
export const POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${MAY_REACH.join(" ")}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");
