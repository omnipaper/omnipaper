import { DATE_FORMATS, dateFormatLabel, isDateFormat } from "@omnipaper/shared/date-formats";
import { Card, CardContent } from "@omnipaper/ui/components/card";
import { Label } from "@omnipaper/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@omnipaper/ui/components/select";
import { useQuery } from "@tanstack/react-query";
import { sessionQueryOptions } from "@/features/auth/queries/session";
import { useSaveDateFormat } from "@/features/auth/queries/user-preferences";
import { AUTOMATIC_DATE_FORMAT } from "@/lib/format";

// Select items need a string value; "auto" stands for no saved format (follow the browser).
const AUTO = "auto";

export function DateFormatForm() {
  const { data: session, isLoading } = useQuery(sessionQueryOptions);
  const save = useSaveDateFormat();
  const current = session?.user?.dateFormat;

  return (
    <Card>
      <CardContent>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="date-format">Date format</Label>
            <p className="text-xs/relaxed text-muted-foreground">
              How dates are shown to you. Automatic follows your browser. Other members keep their
              own choice.
            </p>
          </div>
          <Select
            value={isDateFormat(current) ? current : AUTO}
            onValueChange={(value) => save.mutate(isDateFormat(value) ? value : null)}
            disabled={isLoading || save.isPending}
          >
            <SelectTrigger id="date-format" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO}>
                Automatic ({dateFormatLabel(AUTOMATIC_DATE_FORMAT)})
              </SelectItem>
              {DATE_FORMATS.map((format) => (
                <SelectItem key={format} value={format}>
                  {dateFormatLabel(format)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
