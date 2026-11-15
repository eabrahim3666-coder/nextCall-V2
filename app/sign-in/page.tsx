import { SignIn } from "@clerk/nextjs";

// Clerk's default signInUrl is /sign-in. Before this page existed, every
// sign-in attempt was redirected to a route that did not exist (and proxy.ts
// then treated it as protected), so login was impossible on any fresh domain —
// e.g. after moving the deployment from Vercel to Netlify.
export default function SignInPage() {
    return (
        <div className="min-h-screen bg-[#f8f8f8] grid place-items-center px-4 py-16">
            <SignIn fallbackRedirectUrl="/dashboard" signUpFallbackRedirectUrl="/dashboard" />
        </div>
    );
}
