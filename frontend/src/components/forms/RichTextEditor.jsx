import { Bold, Heading3, Italic, Link2, List, Pilcrow } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sanitizeNewsHtmlClient } from '../../lib/formatters/safeHtml.js';
import { Button } from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';

/**
 * Bilingual visual WYSIWYG rich-text editor built on contentEditable + DOM sanitizer.
 * Users edit formatted text directly without seeing or typing raw HTML tags.
 */
export function RichTextEditor({
  value = '',
  onChange,
  dir = 'rtl',
  placeholder = '',
  syncKey = 'default',
}) {
  const { t } = useTranslation();
  const editorRef = useRef(null);
  const lastExternalSyncRef = useRef({ syncKey: null, value: null });
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const savedRangeRef = useRef(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;

    const clean = sanitizeNewsHtmlClient(value || '');
    const keyChanged = lastExternalSyncRef.current.syncKey !== syncKey;
    const isClearedExternally = !clean && el.innerHTML !== '';

    if (keyChanged || isClearedExternally) {
      el.innerHTML = clean;
      lastExternalSyncRef.current = { syncKey, value: clean };
    }
  }, [syncKey, value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    const textOnly = el.textContent?.trim() || '';
    if (!textOnly && !raw.includes('<a') && !raw.includes('<li')) {
      onChange?.('');
      return;
    }
    const clean = sanitizeNewsHtmlClient(raw);
    lastExternalSyncRef.current = { syncKey, value: clean };
    onChange?.(clean);
  };

  const runCommand = (cmd, arg = null) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(cmd, false, arg);
    emitChange();
  };

  const openLinkPrompt = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
    setLinkUrl('https://');
    setLinkBarOpen((prev) => !prev);
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed || !/^(https?:\/\/|\/)/i.test(trimmed)) {
      setLinkBarOpen(false);
      return;
    }
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
    if (sel && sel.isCollapsed) {
      const anchor = document.createElement('a');
      anchor.href = trimmed;
      anchor.target = trimmed.startsWith('http') ? '_blank' : '';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = trimmed;
      const range = sel.getRangeAt(0);
      range.insertNode(anchor);
      range.setStartAfter(anchor);
      range.collapse(true);
    } else {
      document.execCommand('createLink', false, trimmed);
    }
    setLinkBarOpen(false);
    savedRangeRef.current = null;
    emitChange();
  };

  const toolbarButtons = [
    {
      key: 'bold',
      label: t('admin:news.form.toolbar.bold'),
      Icon: Bold,
      action: () => runCommand('bold'),
    },
    {
      key: 'italic',
      label: t('admin:news.form.toolbar.italic'),
      Icon: Italic,
      action: () => runCommand('italic'),
    },
    {
      key: 'heading',
      label: t('admin:news.form.toolbar.heading'),
      Icon: Heading3,
      action: () => runCommand('formatBlock', 'h3'),
    },
    {
      key: 'paragraph',
      label: t('admin:news.form.toolbar.paragraph'),
      Icon: Pilcrow,
      action: () => runCommand('formatBlock', 'p'),
    },
    {
      key: 'list',
      label: t('admin:news.form.toolbar.list'),
      Icon: List,
      action: () => runCommand('insertUnorderedList'),
    },
    {
      key: 'link',
      label: t('admin:news.form.toolbar.link'),
      Icon: Link2,
      action: openLinkPrompt,
    },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-border-strong bg-surface focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/25">
      <div className="flex flex-wrap items-center gap-1 border-b border-border-subtle bg-surface-subtle px-2.5 py-2">
        {toolbarButtons.map((btn) => {
          const BtnIcon = btn.Icon;
          return (
            <button
              key={btn.key}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                btn.action();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1 text-xs font-medium text-fg-secondary transition-colors hover:border-border-subtle hover:bg-surface hover:text-fg"
              title={btn.label}
            >
              <BtnIcon className="h-3.5 w-3.5" />
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>

      {linkBarOpen ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle bg-surface-subtle/60 px-3 py-2">
          <Input
            dir="ltr"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="h-8 flex-1 text-xs font-mono-code"
          />
          <Button type="button" size="sm" onClick={applyLink}>
            {t('actions.confirm')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setLinkBarOpen(false)}>
            {t('actions.cancel')}
          </Button>
        </div>
      ) : null}

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        dir={dir}
        data-placeholder={placeholder}
        onInput={emitChange}
        onBlur={emitChange}
        className="min-h-[160px] max-h-[320px] overflow-y-auto p-3.5 text-sm leading-relaxed text-fg outline-none [&_a]:text-brand [&_a]:underline [&_h3]:mt-2 [&_h3]:text-base [&_h3]:font-bold [&_ul]:list-disc [&_ul]:ps-5 [&:empty]:before:pointer-events-none [&:empty]:before:text-fg-muted [&:empty]:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
}
