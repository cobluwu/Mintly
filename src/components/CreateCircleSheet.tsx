import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Plus, UserPlus, X } from 'lucide-react';
import type { MintlyWorkspaceState } from '../shared/types';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import {
  CIRCLE_ICON_OPTIONS,
  buildSelfCircleMember,
  collectKnownCircleContacts,
  deriveCircleInitials,
  isDuplicateMemberDraft,
  parseCircleMemberInput,
  type CircleMemberDraft,
  type CreateCirclePayload,
} from '../lib/circles';
import { validateUpiVpaInline } from '../lib/offlineQueue';
import { CircleIcon } from './CircleIcon';
import { OrbAvatar } from './ui';

interface CreateCircleSheetProps {
  workspace: MintlyWorkspaceState;
  onClose: () => void;
  onSubmit: (payload: CreateCirclePayload) => void;
}

export const CreateCircleSheet: React.FC<CreateCircleSheetProps> = ({
  workspace,
  onClose,
  onSubmit,
}) => {
  const isHi = workspace.profile.language === 'hinglish';
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<string>('');
  const [members, setMembers] = useState<CircleMemberDraft[]>([]);
  const [memberNameRaw, setMemberNameRaw] = useState('');
  const [memberUpiRaw, setMemberUpiRaw] = useState('');
  const [memberError, setMemberError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const memberInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      nameInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const selfMember = useMemo(
    () => buildSelfCircleMember(workspace.profile, workspace.accounts),
    [workspace.accounts, workspace.profile]
  );

  const knownContacts = useMemo(
    () => collectKnownCircleContacts(workspace.circles),
    [workspace.circles]
  );

  const upiInline = validateUpiVpaInline(memberUpiRaw, {
    required: false,
    isHinglish: isHi,
  });

  const handleToggleKnownContact = (contact: (typeof knownContacts)[number]) => {
    triggerHaptic(6);
    const exists = members.some(
      (m) =>
        m.id === contact.id ||
        (contact.upiId && m.upiId?.toLowerCase() === contact.upiId.toLowerCase()) ||
        m.name.toLowerCase() === contact.name.toLowerCase()
    );
    if (exists) {
      setMembers((prev) =>
        prev.filter(
          (m) =>
            m.id !== contact.id &&
            m.name.toLowerCase() !== contact.name.toLowerCase()
        )
      );
    } else {
      setMembers((prev) => [
        ...prev,
        {
          id: contact.id,
          name: contact.name,
          upiId: contact.upiId,
          phone: contact.phone,
        },
      ]);
    }
    setMemberError(null);
    setFormError(null);
  };

  const handleAddMember = () => {
    const parsed = parseCircleMemberInput({
      nameRaw: memberNameRaw,
      upiRaw: memberUpiRaw,
      isHinglish: isHi,
    });
    if (!parsed.ok || !parsed.member) {
      setMemberError(
        parsed.error ||
          (isHi ? 'Friend ka naam ya UPI ID daalo' : 'Enter a friend name or UPI ID')
      );
      return;
    }

    if (isDuplicateMemberDraft(members, parsed.member)) {
      setMemberError(
        isHi ? 'Yeh friend pehle se added hai' : 'This friend is already in the circle'
      );
      return;
    }

    triggerHaptic(8);
    setMembers((prev) => [...prev, parsed.member!]);
    setMemberNameRaw('');
    setMemberUpiRaw('');
    setMemberError(null);
    setFormError(null);
    memberInputRef.current?.focus();
  };

  const handleRemoveMember = (id: string) => {
    triggerHaptic(6);
    setMembers((prev) => prev.filter((m) => m.id !== id));
    setFormError(null);
  };

  const hasPendingMemberDraft = Boolean(memberNameRaw.trim() || memberUpiRaw.trim());
  const canSubmit =
    name.trim().length > 0 &&
    (members.length > 0 || hasPendingMemberDraft) &&
    upiInline.valid;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError(isHi ? 'Circle ka naam likho' : 'Enter a name for your circle');
      nameInputRef.current?.focus();
      return;
    }

    let finalMembers = [...members];

    // Forgiving submit: include any valid friend typed in the input even if + Add wasn't tapped
    if (hasPendingMemberDraft) {
      const parsed = parseCircleMemberInput({
        nameRaw: memberNameRaw,
        upiRaw: memberUpiRaw,
        isHinglish: isHi,
      });
      if (!parsed.ok || !parsed.member) {
        setMemberError(
          parsed.error ||
            (isHi ? 'Valid naam ya UPI ID daalo' : 'Enter a valid name or UPI ID')
        );
        return;
      }
      if (!isDuplicateMemberDraft(finalMembers, parsed.member)) {
        finalMembers = [...finalMembers, parsed.member];
      }
    }

    if (finalMembers.length === 0) {
      setFormError(
        isHi
          ? 'Split karne ke liye kam se kam 1 friend add karo'
          : 'Add at least 1 friend to create a split circle'
      );
      memberInputRef.current?.focus();
      return;
    }

    triggerHaptic(12);
    onSubmit({
      name: cleanName,
      icon: selectedIcon || undefined,
      members: finalMembers,
    });
    onClose();
  };

  const sheetTitle = isHi ? 'Naya Circle Banao' : 'Create a Circle';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-[#0E2B2B]/35 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={sheetTitle}
        data-testid="create-circle-sheet"
        initial={{ y: '100%', opacity: 0.7 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0.5 }}
        transition={SPRING_BOUNCY}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.45 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 500) {
            triggerHaptic(10);
            onClose();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-[var(--surface-sheet)] border border-[var(--white-border)] shadow-[0_-18px_50px_rgba(14,43,43,0.18)] px-5 pt-3 pb-6 max-h-[88vh] overflow-y-auto text-[var(--ink)]"
      >
        <div className="w-12 h-1.5 bg-[var(--ink)]/15 rounded-full mx-auto mb-3 cursor-grab active:cursor-grabbing" />
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink)]">
              {sheetTitle}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {isHi
                ? 'Chai, cab ya mess bills ke liye shared hisaab'
                : 'Track shared chai, cabs, and mess bills together'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--ink)]/[0.08] hover:bg-[var(--ink)]/[0.14] flex items-center justify-center text-[var(--ink)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Circle Name */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--muted)]">
              {isHi ? 'Circle ka naam' : 'Circle name'}
            </span>
            <input
              ref={nameInputRef}
              type="text"
              data-testid="create-circle-name-input"
              enterKeyHint="next"
              maxLength={40}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFormError(null);
              }}
              placeholder={isHi ? 'Hostel Wing 4, Goa Trip, Flat 302' : 'Hostel Wing 4, Goa Trip, Flat 302'}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--teal-900)]"
            />
          </label>

          {/* Optional Emoji / Icon Picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--muted)]">
                {isHi ? 'Icon (optional)' : 'Icon (optional)'}
              </span>
              {selectedIcon && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(6);
                    setSelectedIcon('');
                  }}
                  className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {isHi ? 'Hatao' : 'Clear'}
                </button>
              )}
            </div>
            <div
              role="group"
              aria-label="Optional circle icon"
              className="grid grid-cols-8 gap-1.5 py-0.5"
            >
              {CIRCLE_ICON_OPTIONS.map((opt) => {
                const active = selectedIcon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-label={opt.label}
                    aria-pressed={active}
                    data-testid={`create-circle-icon-${opt.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    onClick={() => {
                      triggerHaptic(6);
                      setSelectedIcon((curr) => (curr === opt.id ? '' : opt.id));
                    }}
                    className={`w-full aspect-square max-w-[40px] mx-auto rounded-full flex items-center justify-center transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--teal-900)] ${
                      active
                        ? 'bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)] ring-2 ring-[var(--teal-900)] scale-105'
                        : 'bg-[var(--surface-l2)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--ink)]/10 hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <CircleIcon iconKey={opt.id} className="w-[18px] h-[18px]" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Members Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--muted)]">
                {isHi ? 'Members' : 'Members'} ({members.length + 1})
              </span>
              <span className="text-[11px] text-[var(--muted)]">
                {isHi ? 'Naam ya UPI ID se add karo' : 'Add by name or UPI ID'}
              </span>
            </div>

            {/* Active Member Orb Chips (You + added friends) */}
            <div className="flex flex-wrap gap-1.5" data-testid="create-circle-members-list">
              <span className="inline-flex items-center gap-1.5 min-h-[34px] pl-1.5 pr-3 rounded-full bg-[var(--teal-900)] text-white text-xs font-medium">
                <OrbAvatar member={selfMember} size={22} surface="dark" />
                <span>{selfMember.name}</span>
              </span>

              {members.map((m) => (
                <span
                  key={m.id}
                  data-testid={`create-circle-member-chip-${m.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  className="inline-flex items-center gap-1.5 min-h-[34px] pl-1.5 pr-2 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-xs font-medium text-[var(--ink)]"
                >
                  <OrbAvatar
                    member={{
                      id: m.id,
                      name: m.name,
                      initials: deriveCircleInitials(m.name),
                    }}
                    size={22}
                  />
                  <span className="max-w-[120px] truncate">{m.name}</span>
                  {m.upiId && (
                    <span className="font-mono text-[10px] text-[var(--muted)] max-w-[96px] truncate hidden sm:inline">
                      {m.upiId}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    onClick={() => handleRemoveMember(m.id)}
                    className="w-5 h-5 rounded-full hover:bg-[var(--ink)]/10 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>

            {/* Existing Contacts Quick Picker (reuses SplitSheet member-chip selection pattern) */}
            {knownContacts.length > 0 && (
              <div className="space-y-1.5 pt-0.5">
                <span className="text-[11px] font-medium text-[var(--muted)]">
                  {isHi ? 'Aapke circles ke dost' : 'From your circles'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {knownContacts.map((contact) => {
                    const selected = members.some(
                      (m) =>
                        m.id === contact.id ||
                        (contact.upiId &&
                          m.upiId?.toLowerCase() === contact.upiId.toLowerCase()) ||
                        m.name.toLowerCase() === contact.name.toLowerCase()
                    );
                    return (
                      <button
                        key={contact.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleToggleKnownContact(contact)}
                        className={`min-h-[34px] pl-1.5 pr-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--sage-100)] text-[var(--ink)] border border-[var(--teal-900)]/30'
                            : 'bg-[var(--surface-l2)] border border-[var(--ink)]/10 text-[var(--muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <OrbAvatar member={contact} size={22} />
                        <span>{contact.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add Friend by Name or UPI ID */}
            <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <label className="flex-1 min-w-0">
                  <span className="sr-only">
                    {isHi ? 'Friend ka naam ya UPI ID' : 'Friend name or UPI ID'}
                  </span>
                  <input
                    ref={memberInputRef}
                    type="text"
                    data-testid="create-circle-member-name"
                    enterKeyHint="done"
                    value={memberNameRaw}
                    onChange={(e) => {
                      setMemberNameRaw(e.target.value);
                      setMemberError(null);
                      setFormError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMember();
                      }
                    }}
                    placeholder={isHi ? 'Naam ya UPI ID (jaise Aarav)' : 'Name or UPI ID (e.g. Aarav)'}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--surface-sheet)] border border-[var(--ink)]/10 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--teal-900)]"
                  />
                </label>

                <button
                  type="button"
                  data-testid="create-circle-add-member-btn"
                  onClick={handleAddMember}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[var(--sage-100)] hover:bg-[#CEE6D6] dark:hover:bg-[#93CA9F]/25 text-[var(--sage-ink)] text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--teal-900)]"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isHi ? 'Add' : 'Add'}</span>
                </button>
              </div>

              <label className="block">
                <span className="sr-only">
                  {isHi ? 'Friend UPI ID (optional)' : 'Friend UPI ID (optional)'}
                </span>
                <input
                  type="text"
                  data-testid="create-circle-member-upi"
                  enterKeyHint="done"
                  value={memberUpiRaw}
                  onChange={(e) => {
                    setMemberUpiRaw(e.target.value);
                    setMemberError(null);
                    setFormError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddMember();
                    }
                  }}
                  placeholder={isHi ? 'UPI ID optional (jaise aarav@okicici)' : 'UPI ID optional (e.g. aarav@okicici)'}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--surface-sheet)] border border-[var(--ink)]/10 font-mono text-xs text-[var(--ink)] placeholder:font-sans placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--teal-900)]"
                />
              </label>

              {(memberError || upiInline.message) && (
                <p className="text-[11px] text-[var(--coral-ink)]" role="alert">
                  {memberError || upiInline.message}
                </p>
              )}
            </div>
          </div>

          {formError && (
            <p className="text-xs text-[var(--coral-ink)]" role="alert">
              {formError}
            </p>
          )}

          <div className="space-y-1.5 pt-1">
            <button
              type="submit"
              data-testid="create-circle-submit-btn"
              disabled={!canSubmit}
              className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-45 disabled:cursor-not-allowed text-white font-medium text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_8px_20px_-8px_rgba(11,59,58,0.4)] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{isHi ? 'Circle Banao' : 'Create Circle'}</span>
            </button>
            {name.trim().length > 0 && members.length === 0 && !hasPendingMemberDraft && (
              <p className="text-[11px] text-center text-[var(--muted)]">
                {isHi
                  ? 'Continue karne ke liye kam se kam 1 friend add karo'
                  : 'Add at least 1 friend by name or UPI ID to continue'}
              </p>
            )}
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};
