import type { DateFormat } from "@omnipaper/shared/date-formats";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { authClient } from "@/features/auth/auth-client";
import { sessionKeys } from "@/features/auth/queries/session";

// Preferences live on the user and reach the app through the session, so saving one refetches it.
export function useSaveDateFormat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dateFormat: DateFormat | null) => {
      const { error } = await authClient.updateUser({ dateFormat });
      if (error) {
        throw new Error(error.message ?? "Failed to save date format");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      toast.success("Date format saved");
    },
    onError: (error) => toast.error(error.message),
  });
}
