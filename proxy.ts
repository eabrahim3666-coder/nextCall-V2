import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// 1. Define which routes are public (don't require login)
const isPublicRoute = createRouteMatcher([
  "/", 
  "/sign-in",           // Clerk sign-in page (auth.protect() redirect target)
  "/partners", // Public partner program landing page
 "/partners/terms", // Public partner program terms
  "/partners/apply", // Public entry point; M03 enforces sign-in on the page
  "/r/(.*)",            // Public referral redirect; M07 records the click
  "/privacy",           // Public legal page
  "/terms",             // Public legal page
  "/pricing-policy",    // Public pricing policy page (Required for Paddle)
  "/google-user-data",  // Public Google User Data & Limited Use compliance page
  "/api/webhooks/(.*)", // Retell, Meta, and Twilio webhooks must be public!
  "/api/cron/(.*)",     // Cron jobs need to be public so Vercel/curl can trigger them!
  "/api/health",        // Uptime monitors hit this without auth cookies
  "/api/reviews/(.*)",  // n8n & Google hit these routes without auth cookies!
  "/api/pusher/(.*)",   // Pusher channel auth (route validates Clerk session itself)
  "/api/contact",
  // Static dashboard preview (sample data only, no tenant data). The route
  // itself 404s unless DASHBOARD_PREVIEW is set on the deployment.
  "/dashboard/preview",
  "/dashboard/preview/(.*)",
]);

// 2. Use Clerk Middleware (Exported as default for proxy.ts)
export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
  // The dashboard layout cannot read the URL path on the server, so forward
  // it. `headers` below is a mutable copy of the request headers, and this
  // overwrites any client-supplied value, so it cannot be spoofed.
  const headers = new Headers(request.headers);
  headers.set("x-nextcall-pathname", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
});

// 3. Keep the same matcher config
export const config = {
  matcher: ["/((?!.+\\.[\\w]+$|_next).*)", "/", "/(api|trpc)(.*)"],
};
