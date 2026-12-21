"use client";

import { useCallback, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import type { ImportPreview } from "@/lib/api/migration/hrTimeLeaveImport";

/**
 * Picks an Excel file, parses it in the browser, checks the rows against saved data and opens the
 * preview. Nothing is saved here. When the check cannot run, the preview does not open.
 */
export function useExcelImportFile<T>(
  parse: (data: ArrayBuffer) => ImportPreview<T>,
  checkAgainstSaved?: (preview: ImportPreview<T>) => Promise<ImportPreview<T>>
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview<T> | null>(null);
  const [fileName, setFileName] = useState("");
  const [open, setOpen] = useState(false);
  const [isReading, setIsReading] = useState(false);

  const pickFile = useCallback(() => inputRef.current?.click(), []);

  const onFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = ""; // the same file can be picked again
      if (!file) return;
      if (!/\.xlsx?$/i.test(file.name)) {
        toast.error("Please upload an Excel file (.xlsx).");
        return;
      }
      setIsReading(true);
      try {
        let result = parse(await file.arrayBuffer());
        if (result.rows.length === 0) {
          toast.error("The file has no rows to import.");
          return;
        }
        if (checkAgainstSaved) {
          try {
            result = await checkAgainstSaved(result);
          } catch (err: any) {
            toast.error(`Could not check the rows against saved data: ${err?.message || "unknown error"}`);
            return;
          }
        }
        setFileName(file.name);
        setPreview(result);
        setOpen(true);
      } catch (err: any) {
        toast.error(err?.message || "The file could not be read.");
      } finally {
        setIsReading(false);
      }
    },
    [parse, checkAgainstSaved]
  );

  return { inputRef, pickFile, onFileChange, preview, fileName, open, setOpen, isReading };
}
