import { ac, roles } from "@omnipaper/permissions";
import { adminClient, inferAdditionalFields, organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { env } from "@/lib/env-client";

const API_URL = env.VITE_API_URL ?? window.location.origin;

export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    adminClient(),
    organizationClient({ ac, roles }),
    // Mirrors user.additionalFields in apps/api/src/auth.ts.
    inferAdditionalFields({ user: { dateFormat: { type: "string", required: false } } }),
  ],
});

export const { signIn, signUp, signOut, useSession } = authClient;
