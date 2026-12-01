import { UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';

export function FileDropzone({
  accept = 'image/jpeg,image/png,image/webp,application/pdf',
  hint,
  onFileSelected,
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files) => {
    if (disabled || !files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      onClick={() => !disabled && inputRef.current?.click()}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
        dragging
          ? 'border-brand bg-status-info-bg'
          : 'border-border-strong bg-surface-subtle/50 hover:border-brand hover:bg-surface-subtle'
      } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <UploadCloud className="h-7 w-7 text-brand" />
      <p className="mt-2 text-xs font-medium text-fg-secondary">{hint}</p>
    </div>
  );
}
