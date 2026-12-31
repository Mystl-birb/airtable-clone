'use client';

import { useCallback, useRef, useState } from 'react';
import { ATTACHMENT_MAX_BYTES } from '@airtable/contract';
import { FileWindow } from '@/components/csv-import/CsvFileWindow';
import { useUploadAttachment } from '@/lib/records/useRecords';

// Lesson 44b: an Attachment cell's 📎 (measured, scratchpad base24/: the same "Add attachment" window as the CSV
// import, lesson 33c, opened 30 times in the capture). Pick or drop a file → "Upload 1 file" → the progress bar →
// the file goes into the cell and the window closes (ours: the capture never uploaded, so what airtable.com does
// after the upload wasn't seen). × in the status bar stops the upload; closing the window stops it too.
export function AttachmentDialog({
  tableId,
  recordId,
  fieldId,
  onClose,
}: {
  tableId: string;
  recordId: string;
  fieldId: string;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const upload = useUploadAttachment(tableId);

  const close = useCallback(() => {
    abortRef.current?.abort();
    onClose();
  }, [onClose]);

  function choose(picked: File) {
    if (picked.size > ATTACHMENT_MAX_BYTES) {
      setError(`This file is bigger than ${ATTACHMENT_MAX_BYTES / 1024 / 1024} MB.`); // ours
      return;
    }
    setError(null);
    setFile(picked);
  }

  function startUpload() {
    if (!file) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPercent(0);
    setError(null);
    upload.mutate(
      { recordId, fieldId, file, signal: controller.signal, onProgress: setPercent },
      { onSuccess: onClose, onError: (e) => e.name !== 'AbortError' && setError(e.message) },
    );
  }

  return (
    <FileWindow
      accept=""
      file={file}
      percent={upload.isPending ? percent : null}
      error={error}
      onChoose={choose}
      onClear={() => {
        setFile(null);
        setError(null);
      }}
      onUpload={startUpload}
      onCancelUpload={() => {
        abortRef.current?.abort();
        upload.reset();
      }}
      onClose={close}
    />
  );
}
