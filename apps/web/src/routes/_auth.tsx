import { createFileRoute, Outlet } from "@tanstack/react-router";
import { config } from "@/lib/config";

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
});

function AuthLayout() {
  return (
    <div className="auth-page flex min-h-svh flex-col items-center justify-center gap-8 bg-background px-5 py-12">
      <div className="wordmark">
        <img src="/favicon.png" alt="" width="32" height="32" />
        {config.appName}
      </div>
      <div className="relative w-full max-w-[410px]">
        <Outlet />
      </div>
    </div>
  );
}
