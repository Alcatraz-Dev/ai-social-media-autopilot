import { auth } from "@/lib/auth";

/**
 * Same-origin proxy to the branch's Managed Neon Auth API, including the
 * social-login callback. The handler sets the session cookies for the app.
 */
export const { GET, POST, PUT, DELETE, PATCH } = auth.handler();
