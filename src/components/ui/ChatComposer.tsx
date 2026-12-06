import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AudioLines, Image as ImageIcon, Paperclip, Send } from 'lucide-react';
import { SPRING_BOUNCY, triggerHaptic } from '../../shared/motion';
import { Mochi, type MochiMood } from '../brand/Mochi';

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  credits?: number;
  showCreditsBar?: boolean;
  metaText?: string;
  mochiMood?: MochiMood;
  placeholder?: string;
  onUpgradeClick?: () => void;
  onAttachClick?: () => void;
  onVoiceClick?: () => void;
  onInputFocus?: () => void;
  showAuxActions?: boolean;
  disabled?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  value,
  onChange,
  onSubmit,
  credits = 76,
  showCreditsBar = true,
  metaText,
  mochiMood = 'chill',
  placeholder = 'Ask Mochi about money…',
  onUpgradeClick,
  onAttachClick,
  onVoiceClick,
  onInputFocus,
  showAuxActions = true,
  disabled = false,
  inputRef,
}) => {
  const [sendTick, setSendTick] = useState(0);
  const totalBars = 10;
  const filledBars = Math.max(1, Math.min(totalBars, Math.round((credits / 100) * totalBars)));

  return (
    <div className="rounded-[28px] bg-white/60 dark:bg-[#122120]/75 backdrop-blur-2xl border border-white/75 dark:border-white/12 p-2 shadow-[var(--shadow-glass)] space-y-2">
      {/* Optional Credits / Context Meta Header */}
      {showCreditsBar ? (
        <div className="flex items-center justify-between gap-2 px-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <div className="flex items-center gap-[2.5px]" aria-hidden="true">
              {Array.from({ length: totalBars }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-[2.5px] h-2.5 rounded-full ${
                    idx < filledBars ? 'bg-[var(--ink)]' : 'bg-[var(--ink)]/18'
                  }`}
                />
              ))}
            </div>
            <span className="tabular-nums">
              <strong className="font-semibold text-[var(--ink)]">{credits}</strong> remaining credits
            </span>
          </div>

          {onUpgradeClick ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onUpgradeClick();
              }}
              className="text-xs font-medium text-[var(--ink)] hover:underline cursor-pointer min-h-[28px] px-1"
            >
              Upgrade
            </button>
          ) : null}
        </div>
      ) : metaText ? (
        <div className="flex items-center justify-between gap-2 px-3 pt-1">
          <span className="text-[11px] font-medium text-[var(--muted)] truncate">
            {metaText}
          </span>
        </div>
      ) : null}

      {/* White Rounded Inner Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!value.trim() || disabled) return;
          triggerHaptic(10);
          setSendTick((k) => k + 1);
          onSubmit();
        }}
        className="rounded-[22px] bg-[var(--surface-l2)] border border-white/85 dark:border-white/10 p-3.5 shadow-[var(--shadow-card)] space-y-2.5"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="w-9 h-9 rounded-full bg-white/80 dark:bg-white/10 border border-[var(--border-subtle)] flex items-center justify-center shrink-0 overflow-hidden"
          >
            <Mochi mood={mochiMood} size={32} interactive={false} />
          </span>

          <label className="flex-1 min-w-0">
            <span className="sr-only">Ask Mochi Coach</span>
            <input
              ref={inputRef}
              type="text"
              value={value}
              onFocus={() => onInputFocus?.()}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              className="w-full min-w-0 min-h-[44px] bg-transparent text-[13.5px] sm:text-sm text-[var(--ink)] placeholder:text-[var(--muted)] placeholder:whitespace-nowrap placeholder:overflow-hidden placeholder:text-ellipsis focus:outline-none"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1">
            {(showAuxActions || onAttachClick) && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  onAttachClick?.();
                }}
                aria-label="Import SMS or UPI statement"
                title="Import SMS or UPI statement"
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[var(--sage-100)]/60 text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Paperclip className="w-4 h-4" />
              </button>
            )}
            {showAuxActions && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  onAttachClick?.();
                }}
                aria-label="Attach image"
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[var(--sage-100)]/60 text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {showAuxActions && onVoiceClick && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  onVoiceClick();
                }}
                aria-label="Voice prompt"
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[var(--sage-100)]/60 text-[var(--ink)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <AudioLines className="w-4 h-4" />
              </button>
            )}

            <motion.button
              key={sendTick}
              type="submit"
              initial={sendTick > 0 ? { scale: 0.86 } : false}
              animate={{ scale: 1 }}
              whileTap={{ scale: 0.9 }}
              transition={SPRING_BOUNCY}
              disabled={!value.trim() || disabled}
              aria-label="Send message"
              className="min-w-[44px] min-h-[44px] px-3.5 rounded-[15px] bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <motion.span
                initial={sendTick > 0 ? { x: 2.5, y: -2.5 } : false}
                animate={{ x: 0, y: 0 }}
                transition={SPRING_BOUNCY}
                className="inline-flex"
              >
                <Send className="w-4 h-4" />
              </motion.span>
            </motion.button>
          </div>
        </div>
      </form>
    </div>
  );
};
