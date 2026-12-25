"use client";

import { useCallback, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import type { ImportPreview } from "@/lib/api/migration/hrTimeLeaveImport";

export interface ExcelImportFileOptions {
  /**
   * Open the preview as soon as a file is picked and show the reading / checking steps in it,
   * instead of opening it once the rows are ready. For imports whose checks take a while.
   */
  openWhileReading?: boolean;
  /** Shown while the file is parsed (parse may load masters too); defaults to "Reading the file…" */
  readingText?: string;
}

/**
 * Picks an Excel file, parses it in the browser, checks the rows against saved data and opens the
 * preview. Nothing is saved here. When the check cannot run, the preview does not open (or closes).
 */
export function useExcelImportFile<T>(
  parse: (data: ArrayBuffer) => ImportPreview<T> | Promise<ImportPreview<T>>,
  checkAgainstSaved?: (preview: ImportPreview<T>) => Promise<ImportPreview<T>>,
  options: ExcelImportFileOptions = {}
) {
  const { openWhileReading = false, readingText = "Reading the file…" } = options;
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview<T> | null>(null);
  const [fileName, setFileName] = useState("");
  const [open, setOpenState] = useState(false);
  const [isReading, setIsReading] = useState(false);
  /** What is being done while isReading, shown in the preview when openWhileReading */
  const [readingStep, setReadingStep] = useState("");
  // Each pick gets a number; closing the preview moves it on, so a result that arrives late is dropped
  const runRef = useRef(0);

  const pickFile = useCallback(() => inputRef.current?.click(), []);

  const setOpen = useCallback((value: boolean) => {
    if (!value) {
      // Closed while still reading: stop waiting for that file
      runRef.current++;
      setIsReading(false);
      setReadingStep("");
    }
    setOpenState(value);
  }, []);

  const onFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = ""; // the same file can be picked again
      if (!file) return;
      if (!/\.xlsx?$/i.test(file.name)) {
        toast.error("Please upload an Excel file (.xlsx).");
        return;
      }
      const run = ++runRef.current;
      const current = () => runRef.current === run;
      const fail = (message: string) => {
        if (!current()) return;
        toast.error(message);
        if (openWhileReading) setOpenState(false);
      };

      setIsReading(true);
      setReadingStep(readingText);
      if (openWhileReading) {
        setFileName(file.name);
        setPreview(null);
        setOpenState(true);
      }
      try {
        let result = await parse(await file.arrayBuffer());
        if (!current()) return;
        if (result.rows.length === 0) {
          fail("The file has no rows to import.");
          return;
        }
        if (checkAgainstSaved) {
          setReadingStep("Checking the rows against saved data…");
          try {
            result = await checkAgainstSaved(result);
          } catch (err: any) {
            fail(`Could not check the rows against saved data: ${err?.message || "unknown error"}`);
            return;
          }
          if (!current()) return;
        }
        setFileName(file.name);
        setPreview(result);
        setOpenState(true);
      } catch (err: any) {
        fail(err?.message || "The file could not be read.");
      } finally {
        if (current()) {
          setIsReading(false);
          setReadingStep("");
        }
      }
    },
    [parse, checkAgainstSaved, openWhileReading, readingText]
  );

  return { inputRef, pickFile, onFileChange, preview, fileName, open, setOpen, isReading, readingStep };
}
