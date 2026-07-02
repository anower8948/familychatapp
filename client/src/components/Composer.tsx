import { useState, useRef, useEffect, useCallback } from 'react';
import { Message, MessageType } from '../lib/types';
import { uploadFile } from '../lib/api';
import { useChat } from '../context/ChatContext';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { formatDuration, formatFileSize } from '../lib/format';
import EmojiPicker from './EmojiPicker';
import { SendIcon, MicIcon, StopIcon, SmileIcon, PaperclipIcon, CloseIcon, TrashIcon, EditIcon, ReplyIcon } from './Icons';

interface ComposerProps {
  conversationId: string;
  replyTo: Message | null;
  onCancelReply: () => void;
  editing: Message | null;
  onCancelEdit: () => void;
}

interface PendingUpload {
  name: string;
  size: number;
  progress: number;
  previewUrl: string | null;
}

export default function Composer({ conversationId, replyTo, onCancelReply, editing, onCancelEdit }: ComposerProps) {
  const { sendMessage, editMessage, setTyping } = useChat();
  const [text, setText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingRef = useRef(false);
  const recorder = useVoiceRecorder();

  // Load draft text when editing starts
  useEffect(() => {
    if (editing) {
      setText(editing.text);
      inputRef.current?.focus();
    }
  }, [editing]);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  // Reset state when switching conversations
  useEffect(() => {
    setText('');
    setEmojiOpen(false);
    setError(null);
    typingRef.current = false;
  }, [conversationId]);

  // Auto-grow the textarea up to ~5 lines
  const resize = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, []);

  const notifyTyping = useCallback(
    (value: string) => {
      const isTyping = value.trim().length > 0;
      if (isTyping !== typingRef.current) {
        typingRef.current = isTyping;
        setTyping(conversationId, isTyping);
      }
    },
    [conversationId, setTyping]
  );

  const submitText = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setError(null);
    try {
      if (editing) {
        editMessage(editing._id, trimmed);
        onCancelEdit();
      } else {
        await sendMessage({ conversationId, type: 'text', text: trimmed, replyTo: replyTo?._id ?? null });
        onCancelReply();
      }
      setText('');
      typingRef.current = false;
      setTyping(conversationId, false);
      requestAnimationFrame(resize);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send');
    }
  }, [text, editing, replyTo, conversationId, sendMessage, editMessage, onCancelEdit, onCancelReply, setTyping, resize]);

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      setError(null);
      for (const file of Array.from(files)) {
        const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
        const entry: PendingUpload = { name: file.name, size: file.size, progress: 0, previewUrl };
        setUploads((prev) => [...prev, entry]);
        try {
          const { file: meta, category } = await uploadFile(
            '/api/uploads', 'file', file, file.name,
            (p) => setUploads((prev) => prev.map((u) => (u === entry || u.name === entry.name ? { ...u, progress: p } : u)))
          );
          await sendMessage({
            conversationId,
            type: category as MessageType,
            text: '',
            file: meta,
            replyTo: replyTo?._id ?? null,
          });
          onCancelReply();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Upload failed');
        } finally {
          setUploads((prev) => prev.filter((u) => u.name !== entry.name));
          if (previewUrl) URL.revokeObjectURL(previewUrl);
        }
      }
    },
    [conversationId, replyTo, sendMessage, onCancelReply]
  );

  const finishVoice = useCallback(async () => {
    const result = await recorder.stop();
    if (!result) return;
    setError(null);
    const ext = result.mime.includes('mp4') ? 'm4a' : 'webm';
    try {
      const { file: meta } = await uploadFile(
        '/api/uploads', 'file', result.blob, `voice-message.${ext}`
      );
      await sendMessage({
        conversationId,
        type: 'voice',
        file: { ...meta, duration: result.duration },
        replyTo: replyTo?._id ?? null,
      });
      onCancelReply();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send voice message');
    }
  }, [recorder, conversationId, replyTo, sendMessage, onCancelReply]);

  return (
    <div className="border-t border-hairline bg-surface px-3 pb-2 pt-2 dark:border-hairline-dark dark:bg-surface-dark safe-bottom">
      {/* Reply / edit banner */}
      {(replyTo || editing) && (
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-panel px-3 py-2 dark:bg-panel-dark animate-fade-in">
          {editing ? <EditIcon className="h-4 w-4 shrink-0 text-accent" /> : <ReplyIcon className="h-4 w-4 shrink-0 text-accent" />}
          <div className="min-w-0 flex-1 border-l-2 border-accent pl-2">
            <p className="text-xs font-semibold text-accent">
              {editing ? 'Edit message' : `Replying to ${replyTo!.sender.displayName}`}
            </p>
            <p className="truncate text-xs text-gray-500 dark:text-gray-400">
              {(editing ?? replyTo)!.text || 'Attachment'}
            </p>
          </div>
          <button
            onClick={() => { editing ? (onCancelEdit(), setText('')) : onCancelReply(); }}
            className="p-1 text-gray-400"
            aria-label="Cancel"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Upload progress rows */}
      {uploads.map((u) => (
        <div key={u.name} className="mb-2 flex items-center gap-3 rounded-xl bg-panel px-3 py-2 dark:bg-panel-dark">
          {u.previewUrl ? (
            <img src={u.previewUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
          ) : (
            <PaperclipIcon className="h-5 w-5 shrink-0 text-gray-400" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-gray-700 dark:text-gray-200">
              {u.name} <span className="text-gray-400">({formatFileSize(u.size)})</span>
            </p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-white/10">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${u.progress}%` }} />
            </div>
          </div>
          <span className="text-xs text-gray-400">{u.progress}%</span>
        </div>
      ))}

      {error && <p className="mb-2 px-1 text-xs text-red-500">{error}</p>}

      {recorder.recording ? (
        /* Recording bar replaces the whole composer */
        <div className="flex items-center gap-3 rounded-full bg-panel px-4 py-2.5 dark:bg-panel-dark animate-fade-in">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
          <span className="text-sm font-medium tabular-nums text-gray-700 dark:text-gray-200">
            {formatDuration(recorder.elapsed)}
          </span>
          <span className="flex-1 text-sm text-gray-400">Recording voice message…</span>
          <button onClick={recorder.cancel} className="p-1.5 text-gray-400 transition hover:text-red-500" aria-label="Cancel recording">
            <TrashIcon />
          </button>
          <button
            onClick={finishVoice}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white transition active:scale-90"
            aria-label="Send voice message"
          >
            <StopIcon />
          </button>
        </div>
      ) : (
        <div className="relative flex items-end gap-1.5">
          {/* Attach */}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="mb-1 rounded-full p-2 text-gray-500 transition hover:bg-gray-100 active:scale-90 dark:text-gray-400 dark:hover:bg-white/10"
            aria-label="Attach file"
          >
            <PaperclipIcon />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Input pill */}
          <div className="flex min-w-0 flex-1 items-end rounded-3xl border border-hairline bg-panel px-3 py-1.5 dark:border-hairline-dark dark:bg-panel-dark">
            <textarea
              ref={inputRef}
              value={text}
              rows={1}
              placeholder="Message"
              className="max-h-33 w-full resize-none bg-transparent py-1 text-[15px] text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
              onChange={(e) => {
                setText(e.target.value);
                notifyTyping(e.target.value);
                resize();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submitText();
                }
                if (e.key === 'Escape' && editing) {
                  onCancelEdit();
                  setText('');
                }
              }}
            />
            <button
              onClick={() => setEmojiOpen((v) => !v)}
              className="ml-1 rounded-full p-1 text-gray-400 transition hover:text-accent"
              aria-label="Emoji"
            >
              <SmileIcon />
            </button>
          </div>

          {/* Send or mic */}
          {text.trim() ? (
            <button
              onClick={() => void submitText()}
              className="mb-0.5 text-accent transition active:scale-90"
              aria-label={editing ? 'Save edit' : 'Send'}
            >
              <SendIcon className="h-9 w-9" />
            </button>
          ) : (
            <button
              onClick={() => recorder.start().catch(() => setError('Microphone access was denied'))}
              className="mb-1 rounded-full p-2 text-gray-500 transition hover:bg-gray-100 active:scale-90 dark:text-gray-400 dark:hover:bg-white/10"
              aria-label="Record voice message"
            >
              <MicIcon />
            </button>
          )}

          {emojiOpen && (
            <div className="absolute bottom-14 right-0 z-30">
              <EmojiPicker
                onPick={(emoji) => {
                  setText((t) => t + emoji);
                  inputRef.current?.focus();
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
